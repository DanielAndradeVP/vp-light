import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleShow } from './helpers-rig.js';

const require = createRequire(import.meta.url);
const { applyOps } = require('../electron/showOps.js');
const { createAgentActions } = require('../electron/agentActions.js');
const { startControlApi } = require('../electron/controlApi.js');
const { connectToApp } = require('../electron/cli/client.js');
const { resolvePaths } = require('../electron/paths.js');
const { loadSetupState } = require('../electron/settings.js');

const par = { name: 'Novo', fixtureType: 'par_led', startChannel: 100, channels: ['Dimmer', 'Red'] };

describe('operações no show', () => {
  it('cadastra com perfil genérico sem tocar no original', () => {
    const current = sampleShow();
    const before = current.fixtures.length;
    const { show, results } = applyOps(current, [{ op: 'fixture.add', fixture: par }]);
    expect(current.fixtures).toHaveLength(before);
    expect(show.fixtures.at(-1)).toMatchObject({ profileId: 'generic', channelCount: 2, channels: ['dimmer', 'red'] });
    expect(results[0].id).toBe(show.fixtures.at(-1).id);
  });

  it('é tudo ou nada quando há canal sobreposto', () => {
    const ops = [
      { op: 'fixture.add', fixture: par },
      { op: 'fixture.add', fixture: { ...par, name: 'Sobreposto', startChannel: 101 } },
    ];
    expect(() => applyOps(sampleShow(), ops)).toThrow(/sobrepõe/);
  });

  it('não oferece exclusão', () => {
    expect(() => applyOps(sampleShow(), [{ op: 'fixture.remove', id: 'Brut' }])).toThrow(/desconhecida/);
  });

  it('transforma uma cena descrita por aparelhos em canais', () => {
    const { show } = applyOps(sampleShow(), [{ op: 'scene.set', key: 'S', name: 'Azul', looks: [
      { select: { type: 'par' }, color: 'blue' },
      { select: { type: 'brut' }, dimmer: 0.5 },
    ] }]);
    expect(show.pages['1'].scenes.S.channels).toMatchObject({ 3: 255, 12: 255, 50: 128 });
  });

  it('não substitui cena ou tecla ocupada sem pedir', () => {
    const look = [{ select: { type: 'brut' }, dimmer: 1 }];
    const first = applyOps(sampleShow(), [{ op: 'scene.set', key: 'A', looks: look }]).show;
    expect(() => applyOps(first, [{ op: 'scene.set', key: 'A', looks: look }])).toThrow(/já tem/);

    const withKey = applyOps(sampleShow(), [{ op: 'script.register', entry: 'um.js', key: 'F1' }]).show;
    expect(() => applyOps(withKey, [{ op: 'script.register', entry: 'dois.js', key: 'F1' }])).toThrow(/F1/);
  });
});

describe('o que o assistente pode fazer com o app aberto', () => {
  let dir;
  let paths;
  let current;
  let configMode;
  let probes;
  let actions;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-'));
    paths = resolvePaths({ env: { VPLIGHT_DATA_DIR: dir }, userDataDir: path.join(dir, 'user') });
    fs.mkdirSync(paths.showDir, { recursive: true });
    current = sampleShow();
    fs.writeFileSync(paths.showFile, JSON.stringify(current));
    configMode = false;
    probes = [];
    actions = createAgentActions({
      paths,
      getShow: () => current,
      saveShow: (next) => { current = next; },
      scriptExists: () => true,
      live: {
        isConfigMode: () => configMode,
        outputStatus: () => ({}),
        showPath: () => paths.showFile,
        syncOutput: () => {},
        configureOutput: () => {},
        probe: (entries) => probes.push(entries),
        blackout: () => probes.push('blackout'),
      },
    });
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('não testa canais nem apaga luzes fora do Modo Configuração', () => {
    expect(() => actions.probe({ channels: { 1: 255 } })).toThrow(/Modo Configuração/);
    expect(() => actions.blackout()).toThrow(/Modo Configuração/);
    expect(() => actions.setOutput({ universe: 1 })).toThrow(/Modo Configuração/);
    expect(probes).toEqual([]);
    configMode = true;
    actions.probe({ channels: { 1: 255 } });
    expect(probes).toEqual([[[1, 255]]]);
  });

  it('com o rig concluído, só muda aparelhos ao vivo com consentimento', () => {
    actions.setSetup({ status: 'concluido', pending: [] });
    const ops = [{ op: 'fixture.add', fixture: par }];
    expect(() => actions.ops({ ops })).toThrow(/Modo Configuração/);
    expect(actions.ops({ ops, dryRun: true }).dryRun).toBe(true);
    configMode = true;
    const { backup } = actions.ops({ ops });
    expect(fs.existsSync(backup)).toBe(true);
    expect(current.fixtures.at(-1).name).toBe('Novo');
  });

  it('cena ou script novo não reconfigura a saída ao vivo', () => {
    const changes = [];
    const withReload = createAgentActions({
      paths, getShow: () => current, saveShow: (next) => { current = next; },
      scriptExists: () => true, reload: (change) => changes.push(change),
    });
    withReload.ops({ ops: [{ op: 'scene.set', key: 'S', looks: [{ select: { type: 'brut' }, dimmer: 1 }] }] });
    withReload.ops({ ops: [{ op: 'fixture.add', fixture: par }] });
    expect(changes).toEqual([{ fixtures: false }, { fixtures: true }]);
  });

  it('não conclui o setup com pendências', () => {
    expect(() => actions.setSetup({ status: 'concluido', pending: ['endereço do PAR'] })).toThrow(/pendência/);
    expect(loadSetupState(paths.setupStateFile, { installedLayout: true }).status).toBe('pendente');
  });

  it('a API local exige o token e a CLI encontra o app', async () => {
    const api = await startControlApi({
      handlers: { 'GET /status': () => ({ appOpen: true }) },
      controlFile: paths.controlFile,
      dataDir: paths.dataDir,
    });
    try {
      const denied = await fetch(`http://127.0.0.1:${api.port}/status`);
      expect(denied.status).toBe(401);
      const app = await connectToApp(paths);
      await expect(app.call('GET', '/status')).resolves.toEqual({ appOpen: true });
      await expect(app.call('GET', '/nada')).rejects.toThrow(/rota/);
    } finally {
      await api.close();
    }
    expect(fs.existsSync(paths.controlFile)).toBe(false);
    await expect(connectToApp(paths)).resolves.toBeNull();
  });
});
