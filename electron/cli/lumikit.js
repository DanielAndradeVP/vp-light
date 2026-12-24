/**
 * lumikit.js — Encontrar e abrir arquivos do Lumikit SEM alterar os originais.
 *
 * O formato interno dos arquivos não é documentado. Aqui não há parser presumido:
 * detectamos o container pelos primeiros bytes, copiamos para a pasta de migração
 * e extraímos o que for legível para o assistente interpretar.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const INTERESTING_FILE = /\.(show|fixture)$|lumikit/i;
const SKIP_DIR = /^(node_modules|\.git|\.cache|Temp|cache|\$Recycle\.Bin|WinSxS|Windows)$/i;
const MAX_DEPTH = 4;
const MAX_VISITED = 60000;
const MAX_INSPECT = 64 * 1024 * 1024;
const SAMPLE_CHARS = 6000;

function defaultRoots({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  const user = ['Documents', 'Documentos', 'Desktop', 'Área de Trabalho', 'Downloads', 'OneDrive']
    .map((d) => path.join(homedir, d));
  if (platform !== 'win32') return user;
  return [
    ...user,
    env.ProgramFiles, env['ProgramFiles(x86)'],
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'),
    env.APPDATA, env.ProgramData,
    env.SystemDrive && `${env.SystemDrive}\\`,
  ].filter(Boolean);
}

function findLumikit({ roots = defaultRoots() } = {}) {
  const found = [];
  const seen = new Set();
  let visited = 0;

  function walk(dir, depth, insideLumikit) {
    if (visited > MAX_VISITED || seen.has(dir)) return;
    seen.add(dir);
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      visited += 1;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const isLumikit = /lumikit/i.test(entry.name);
        if (isLumikit) found.push({ kind: 'pasta', path: full });
        // Raiz do disco: só entra no que tem "lumikit" no nome.
        const shallow = /^[A-Z]:\\$/i.test(dir) && !isLumikit;
        if (!SKIP_DIR.test(entry.name) && !shallow && depth < MAX_DEPTH) walk(full, depth + 1, insideLumikit || isLumikit);
      } else if (INTERESTING_FILE.test(entry.name) || (insideLumikit && /\.(xml|json|db|html?|pdf|csv|txt)$/i.test(entry.name))) {
        try {
          const stat = fs.statSync(full);
          found.push({ kind: 'arquivo', path: full, size: stat.size, modified: stat.mtime.toISOString() });
        } catch { /* sem permissão */ }
      }
    }
  }

  for (const root of roots) walk(root, 0, /lumikit/i.test(root));
  return { roots, truncated: visited > MAX_VISITED, found };
}

function detectFormat(buf) {
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) return 'zip';
  if (buf[0] === 0x1f && buf[1] === 0x8b) return 'gzip';
  if (buf.subarray(0, 15).toString('latin1') === 'SQLite format 3') return 'sqlite';
  if (buf[0] === 0xac && buf[1] === 0xed) return 'java-serializado';
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  const head = buf.subarray(0, 512).toString('utf-8').replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('<?xml') || /^<(!doctype|html)/i.test(head)) return head.startsWith('<?xml') ? 'xml' : 'html';
  if (head.startsWith('{') || head.startsWith('[')) return 'json';
  const sample = buf.subarray(0, 4096);
  const printable = sample.filter((b) => b === 9 || b === 10 || b === 13 || b >= 32).length;
  return sample.length && printable / sample.length > 0.95 ? 'texto' : 'binario';
}

function printableStrings(buf, min = 3) {
  return (buf.toString('utf-8').match(new RegExp(`[\\x20-\\x7e\\u00c0-\\u00ff]{${min},}`, 'g')) || []);
}

/** Entradas de um ZIP pelo diretório central (sem dependências). */
function zipEntries(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65536); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) return [];
  const count = buf.readUInt16LE(end + 10);
  let offset = buf.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count && offset + 46 <= buf.length; i += 1) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(offset + 10);
    const compressed = buf.readUInt32LE(offset + 20);
    const size = buf.readUInt32LE(offset + 24);
    const nameLength = buf.readUInt16LE(offset + 28);
    const local = buf.readUInt32LE(offset + 42);
    const name = buf.subarray(offset + 46, offset + 46 + nameLength).toString('utf-8');
    entries.push({ name, method, compressed, size, local });
    offset += 46 + nameLength + buf.readUInt16LE(offset + 30) + buf.readUInt16LE(offset + 32);
  }
  return entries;
}

function zipRead(buf, entry) {
  const start = entry.local + 30 + buf.readUInt16LE(entry.local + 26) + buf.readUInt16LE(entry.local + 28);
  const data = buf.subarray(start, start + entry.compressed);
  if (entry.method === 0) return data;
  if (entry.method === 8) return zlib.inflateRawSync(data, { maxOutputLength: MAX_INSPECT });
  return null;
}

/** Texto legível de um conteúdo, por formato. */
function describe(buf, depth = 0) {
  const format = detectFormat(buf);
  if (format === 'zip' && depth < 2) {
    return { format, entries: zipEntries(buf).slice(0, 200).map((entry) => {
      if (entry.name.endsWith('/') || entry.size > MAX_INSPECT) return { name: entry.name, size: entry.size };
      const data = zipRead(buf, entry);
      return { name: entry.name, size: entry.size, ...(data ? describe(data, depth + 1) : { format: 'não suportado' }) };
    }) };
  }
  if (format === 'gzip' && depth < 2) {
    return { format, content: describe(zlib.gunzipSync(buf, { maxOutputLength: MAX_INSPECT }), depth + 1) };
  }
  const readable = ['xml', 'html', 'json', 'texto'].includes(format)
    ? buf.toString('utf-8')
    : printableStrings(buf).join('\n');
  return { format, text: readable.slice(0, SAMPLE_CHARS), truncated: readable.length > SAMPLE_CHARS };
}

function inspectFile(file, { migrationDir }) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw new Error('informe um arquivo, não uma pasta');
  if (stat.size > MAX_INSPECT) throw new Error(`arquivo grande demais (${stat.size} bytes)`);
  const buf = fs.readFileSync(file);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const originals = path.join(migrationDir, 'originais');
  fs.mkdirSync(originals, { recursive: true });
  const copy = path.join(originals, `${sha256.slice(0, 8)}-${path.basename(file)}`);
  if (!fs.existsSync(copy)) fs.writeFileSync(copy, buf);
  return { source: path.resolve(file), copy, size: stat.size, sha256, ...describe(buf) };
}

module.exports = { findLumikit, inspectFile, detectFormat, zipEntries, defaultRoots };
