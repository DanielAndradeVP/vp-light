/**
 * firstRun.js — Prepara a pasta de dados do usuário na instalação e nas atualizações.
 *
 * Regra: nada que o usuário criou ou editou é perdido.
 *   - show, scripts e fichas: copiados uma única vez;
 *   - skills e CLAUDE.md do produto: acompanham a versão nova; se o usuário os
 *     editou, a versão dele vai antes para backups/.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { readJson, writeJson } = require('./jsonFile');

const hashOf = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function listFiles(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.join(prefix, entry.name);
    return entry.isDirectory() ? listFiles(dir, rel) : [rel];
  });
}

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  // readFile/writeFile: a origem pode estar dentro de app.asar.
  fs.writeFileSync(to, fs.readFileSync(from));
}

/** Atalho da CLI na pasta de trabalho, apontando para o executável instalado. */
function writeCliWrapper(dataDir, { execPath, cliScript, platform }) {
  const windows = platform === 'win32';
  const file = path.join(dataDir, windows ? 'vpl.cmd' : 'vpl');
  // %~dp0 (a própria pasta) e UTF-8: nome de usuário com acento não quebra o atalho.
  const text = windows
    ? `@echo off\r\nchcp 65001 >nul\r\nset "ELECTRON_RUN_AS_NODE=1"\r\nset "VPLIGHT_DATA_DIR=%~dp0."\r\n"${execPath}" "${cliScript}" %*\r\n`
    : `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 VPLIGHT_DATA_DIR='${dataDir}' exec '${execPath}' '${cliScript}' "$@"\n`;
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf-8') !== text) {
    fs.writeFileSync(file, text, { mode: 0o755 });
  }
  return file;
}

function prepareUserData(paths, { execPath, cliScript, platform = process.platform, now = new Date() } = {}) {
  if (!paths.installedLayout) return { created: [], backedUp: [] };

  for (const dir of [paths.showDir, paths.scriptsDir, paths.knowledgeDir, paths.backupDir, paths.migrationDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manifestFile = path.join(paths.userData, 'workspace-manifest.json');
  const manifest = readJson(manifestFile) || { once: [], product: {} };
  const once = new Set(manifest.once);
  const created = [];
  const backedUp = [];

  const DEFAULT_DIRS = { show: paths.showDir, scripts: paths.scriptsDir, conhecimento: paths.knowledgeDir };
  for (const [folder, target] of Object.entries(DEFAULT_DIRS)) {
    const source = path.join(paths.defaultsDir, folder);
    for (const rel of listFiles(source)) {
      const key = `${folder}/${rel.split(path.sep).join('/')}`;
      const destination = path.join(target, rel);
      // O show é recriado se sumir; scripts apagados pelo usuário não voltam.
      const deliveredBefore = once.has(key) && folder !== 'show';
      if (!fs.existsSync(destination) && !deliveredBefore) {
        copy(path.join(source, rel), destination);
        created.push(key);
      }
      once.add(key);
    }
  }

  const stamp = now.toISOString().replace(/[:.]/g, '-');
  for (const rel of listFiles(paths.workspaceTemplateDir)) {
    const key = rel.split(path.sep).join('/');
    const source = path.join(paths.workspaceTemplateDir, rel);
    const destination = path.join(paths.dataDir, rel);
    const shipped = hashOf(source);
    const previous = manifest.product[key];
    if (!fs.existsSync(destination)) {
      copy(source, destination);
      created.push(key);
    } else if (shipped !== previous && hashOf(destination) !== shipped) {
      // Versão nova do produto: preserva a edição do usuário antes de atualizar.
      if (hashOf(destination) !== previous) {
        const saved = path.join(paths.backupDir, 'atualizacao', stamp, rel);
        copy(destination, saved);
        backedUp.push(saved);
      }
      copy(source, destination);
    }
    manifest.product[key] = shipped;
  }

  writeJson(manifestFile, { once: [...once], product: manifest.product });
  if (execPath && cliScript) writeCliWrapper(paths.dataDir, { execPath, cliScript, platform });
  return { created, backedUp };
}

module.exports = { prepareUserData, writeCliWrapper };
