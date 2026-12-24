/** jsonFile.js — leitura tolerante e gravação atômica de JSON. */

const fs = require('fs');
const path = require('path');

function readJson(file, fallback = null) {
  try {
    // PowerShell e Bloco de Notas gravam BOM; JSON.parse não aceita.
    return JSON.parse(fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, ''));
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn(`[json] ${file}: ${e.message}`);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

module.exports = { readJson, writeJson };
