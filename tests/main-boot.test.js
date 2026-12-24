/**
 * Integração: o main.js real, com o Electron simulado e a rede interceptada.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
let report;

beforeAll(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-boot-'));
  const { stdout } = await promisify(execFile)(process.execPath, [
    path.join(HERE, 'support', 'boot-scenario.js'),
    path.join(ROOT, 'electron', 'main.js'),
    path.join(ROOT, 'resources'),
    home,
  ], { timeout: 30000 });
  report = JSON.parse(stdout);
  fs.rmSync(home, { recursive: true, force: true });
}, 40000);

describe('computador novo, do primeiro boot ao uso', () => {
  it('prepara a pasta e não envia nada antes do setup', () => {
    expect(report.crash).toBeUndefined();
    expect(report.first).toEqual({ status: 'pendente', packets: 0, workspace: [] });
  });

  it('só testa canais no Modo Configuração e apaga ao sair', () => {
    expect(report.probeRefused).toMatch(/Modo Configuração/);
    expect(report.probe).toEqual([255, 0, 0, 200]);
    expect(report.afterConfigMode).toEqual({ frame: [0, 0, 0, 0], packets: 0 });
  });

  it('depois de concluído, envia DMX e protege o rig em uso', () => {
    expect(report.readyPackets).toBeGreaterThan(0);
    expect(report.liveChangeRefused).toMatch(/Modo Configuração/);
    expect(report.scriptLit).toBe(true);
  });

  it('a tela recebe o que o assistente cadastrou e salvar não desfaz', () => {
    expect(report.uiReloaded).toBe(true);
    expect(report.saved).toEqual({ ok: true, fixtures: 2 });
    expect(report.controlRemoved).toBe(true);
  });
});
