import { createRequire } from 'node:module';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { findLumikit, inspectFile, detectFormat } = require('../electron/cli/lumikit.js');
const { captureArtNet } = require('../electron/cli/capture.js');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-'));

// ZIP mínimo com uma entrada comprimida (só o que o leitor usa).
function zipWith(name, text) {
  const data = zlib.deflateRawSync(Buffer.from(text));
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(text.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  const centralStart = local.length + nameBuf.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralStart, 16);
  return Buffer.concat([local, nameBuf, data, central, nameBuf, end]);
}

describe('arquivos do Lumikit', () => {
  it('encontra candidatos sem ler o conteúdo', () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, 'Lumikit SHOW', 'fixtures'), { recursive: true });
    fs.writeFileSync(path.join(root, 'culto.show'), 'x');
    fs.writeFileSync(path.join(root, 'Lumikit SHOW', 'fixtures', 'par.fixture'), 'x');
    fs.writeFileSync(path.join(root, 'foto.jpg'), 'x');
    const paths = findLumikit({ roots: [root] }).found.map((f) => path.relative(root, f.path));
    expect(paths.sort()).toEqual(['Lumikit SHOW', 'Lumikit SHOW/fixtures/par.fixture', 'culto.show'].map((p) => path.normalize(p)).sort());
  });

  it('copia o original intacto e extrai o que for legível', () => {
    const root = tmp();
    const source = path.join(root, 'culto.show');
    fs.writeFileSync(source, zipWith('patch.xml', '<?xml version="1.0"?><aparelho nome="PAR 1" canal="1"/>'));
    const before = fs.readFileSync(source);
    const report = inspectFile(source, { migrationDir: path.join(root, 'migracao') });
    expect(report.format).toBe('zip');
    expect(report.entries[0]).toMatchObject({ name: 'patch.xml', format: 'xml' });
    expect(report.entries[0].text).toContain('PAR 1');
    expect(fs.readFileSync(source).equals(before)).toBe(true);
    expect(fs.existsSync(report.copy)).toBe(true);
  });

  it('não finge entender formato binário', () => {
    expect(detectFormat(Buffer.from([0xac, 0xed, 0, 5]))).toBe('java-serializado');
    expect(detectFormat(Buffer.from([0, 1, 2, 3, 0, 0]))).toBe('binario');
  });
});

describe('captura Art-Net', () => {
  it('resume canais por universo (só recebe)', async () => {
    const packet = Buffer.alloc(18 + 4);
    packet.write('Art-Net\0', 0, 'latin1');
    packet.writeUInt16LE(0x5000, 8);
    packet.writeUInt16LE(1, 14);
    packet.writeUInt16BE(4, 16);
    packet.set([0, 128, 0, 255], 18);
    const sender = dgram.createSocket('udp4');
    const result = await captureArtNet({
      seconds: 0.3,
      port: 0,
      onListening: (port) => sender.send(packet, port, '127.0.0.1'),
    });
    sender.close();
    expect(result.universes).toEqual([{ universe: 1, frames: 1, channels: {
      2: { last: 128, min: 128, max: 128 },
      4: { last: 255, min: 255, max: 255 },
    } }]);
  });
});
