/**
 * logger.js — Copia console.log/warn/error para um arquivo com rotação.
 * O app instalado não tem terminal: sem isto, todo diagnóstico se perde.
 */

const fs = require('fs');
const path = require('path');
const util = require('util');

const MAX_BYTES = 2 * 1024 * 1024;

function installFileLogger(logDir, { maxBytes = MAX_BYTES, target = console } = {}) {
  const file = path.join(logDir, 'vplight.log');
  let size = 0;
  try {
    fs.mkdirSync(logDir, { recursive: true });
    size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  } catch (e) {
    return null; // sem log em arquivo é melhor que não abrir o app
  }

  let pending = '';
  let flushing = false;

  // Gravação assíncrona e em lote: um script com erro a 25 fps não pode travar o loop DMX.
  function flush() {
    if (flushing || !pending) return;
    flushing = true;
    const chunk = pending;
    pending = '';
    const rotate = size + chunk.length > maxBytes;
    const write = () => fs.appendFile(file, chunk, () => {
      size += Buffer.byteLength(chunk);
      flushing = false;
      flush();
    });
    if (!rotate) return write();
    fs.rename(file, `${file}.1`, () => { size = 0; write(); });
  }

  for (const level of ['log', 'warn', 'error']) {
    const original = target[level].bind(target);
    target[level] = (...args) => {
      original(...args);
      if (pending.length > maxBytes) return; // rajada: descarta em vez de crescer sem limite
      pending += `${new Date().toISOString()} ${level.toUpperCase()} ${util.format(...args)}\n`;
      setImmediate(flush);
    };
  }
  return file;
}

module.exports = { installFileLogger };
