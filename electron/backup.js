/**
 * backup.js — Cópia datada do show antes de qualquer alteração por ferramenta.
 */

const fs = require('fs');
const path = require('path');

const KEEP = 30;

function stamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '');
}

/** @returns {string|null} caminho do backup, ou null se não há o que copiar */
function backupShow(showFile, backupDir, { keep = KEEP, date } = {}) {
  if (!showFile || !fs.existsSync(showFile)) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const target = path.join(backupDir, `show-${stamp(date)}.json`);
  fs.copyFileSync(showFile, target);
  const old = fs.readdirSync(backupDir).filter(f => /^show-.*\.json$/.test(f)).sort();
  for (const file of old.slice(0, Math.max(0, old.length - keep))) {
    fs.rmSync(path.join(backupDir, file), { force: true });
  }
  return target;
}

module.exports = { backupShow };
