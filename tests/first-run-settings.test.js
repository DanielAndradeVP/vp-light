import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { prepareUserData } = require('../electron/firstRun.js');
const { resolvePaths } = require('../electron/paths.js');
const settings = require('../electron/settings.js');
const { backupShow } = require('../electron/backup.js');

let dir;
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = (file) => fs.readFileSync(file, 'utf-8');

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-')); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('caminhos', () => {
  it('no repositório continua usando shows/ e scripts/', () => {
    const p = resolvePaths({ isPackaged: false, programRoot: '/repo', userDataDir: '/u', env: {} });
    expect(p.showFile).toBe(path.join('/repo', 'shows', 'vp.show.json'));
    expect(p.scriptsDir).toBe(path.join('/repo', 'scripts'));
    expect(p.installedLayout).toBe(false);
  });

  it('instalado, grava fora do programa', () => {
    const p = resolvePaths({ isPackaged: true, programRoot: '/app', resourcesPath: '/app/resources', userDataDir: '/u', env: {}, homedir: '/home/x' });
    expect(p.showFile).toBe(path.join('/home/x', 'VPLight', 'show', 'vp.show.json'));
    expect(p.scriptsDir.startsWith('/app')).toBe(false);
  });
});

describe('primeiro boot e atualização', () => {
  const setup = () => {
    const defaults = path.join(dir, 'res', 'defaults');
    const template = path.join(dir, 'res', 'workspace-template');
    write(path.join(defaults, 'show', 'vp.show.json'), 'show-original');
    write(path.join(defaults, 'scripts', 'a.js'), 'a1');
    write(path.join(template, '.claude', 'skills', 's', 'SKILL.md'), 'skill-v1');
    const paths = resolvePaths({ env: { VPLIGHT_DATA_DIR: path.join(dir, 'data') }, userDataDir: path.join(dir, 'user') });
    return { paths: { ...paths, defaultsDir: defaults, workspaceTemplateDir: template }, defaults, template };
  };

  it('copia uma vez e preserva o que o usuário fez', () => {
    const { paths, defaults, template } = setup();
    prepareUserData(paths, { execPath: 'C:\\VP\\vp.exe', cliScript: 'vpl.js', platform: 'win32' });
    const skill = path.join(paths.dataDir, '.claude', 'skills', 's', 'SKILL.md');
    const script = path.join(paths.scriptsDir, 'a.js');
    expect(read(skill)).toBe('skill-v1');
    expect(read(path.join(paths.dataDir, 'vpl.cmd'))).toContain('ELECTRON_RUN_AS_NODE=1');

    write(paths.showFile, 'show-do-usuario');
    fs.rmSync(script);
    write(skill, 'skill-editada');
    prepareUserData(paths);
    expect(read(paths.showFile)).toBe('show-do-usuario');
    expect(fs.existsSync(script)).toBe(false); // apagado pelo usuário: não volta
    expect(read(skill)).toBe('skill-editada'); // sem versão nova: não mexe

    write(path.join(template, '.claude', 'skills', 's', 'SKILL.md'), 'skill-v2');
    write(path.join(defaults, 'scripts', 'b.js'), 'b1');
    const { backedUp } = prepareUserData(paths);
    expect(read(skill)).toBe('skill-v2');
    expect(backedUp).toHaveLength(1);
    expect(read(backedUp[0])).toBe('skill-editada');
    expect(read(path.join(paths.scriptsDir, 'b.js'))).toBe('b1');
    expect(read(paths.showFile)).toBe('show-do-usuario');
  });

  it('não faz nada no repositório', () => {
    const paths = resolvePaths({ isPackaged: false, programRoot: dir, userDataDir: path.join(dir, 'u'), env: {} });
    expect(prepareUserData(paths).created).toEqual([]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe('configuração da máquina e backup', () => {
  it('instalação nova começa pendente; repositório continua pronto', () => {
    const file = path.join(dir, 'setup-state.json');
    expect(settings.loadSetupState(file, { installedLayout: true }).status).toBe('pendente');
    expect(settings.loadSetupState(file, { installedLayout: false }).status).toBe('concluido');
  });

  it('descarta valores inválidos e aceita arquivo com BOM', () => {
    const file = path.join(dir, 'settings.json');
    write(file, '\uFEFF{"output":{"type":"laser","universe":-4}}');
    expect(settings.loadSettings(file).output).toEqual({ type: 'artnet', universe: 0, ftdiSerial: null });
  });

  it('mantém só os backups mais recentes', () => {
    const show = path.join(dir, 'show.json');
    write(show, '{}');
    for (let i = 0; i < 4; i += 1) backupShow(show, path.join(dir, 'b'), { keep: 2, date: new Date(2026, 0, 1, 10, i) });
    expect(fs.readdirSync(path.join(dir, 'b'))).toHaveLength(2);
  });
});
