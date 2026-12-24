/**
 * O que vai no instalador funciona num rig que não é o desta igreja.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import packageJson from '../package.json';
import { sampleShow } from './helpers-rig.js';
import { layoutPatch, usesLegacyStage } from '../src/viewer3d/patchLayout.js';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULTS = path.join(ROOT, 'resources', 'defaults');
const SCRIPTS = path.join(DEFAULTS, 'scripts');
const { validateScript } = require('../electron/cli/validateScript.js');
const { createScriptRuntime } = require('../electron/scriptSandbox.js');
const show = require('../electron/show.js');

const scripts = fs.readdirSync(SCRIPTS);
const defaultShow = JSON.parse(fs.readFileSync(path.join(DEFAULTS, 'show', 'vp.show.json'), 'utf-8'));

describe('show inicial', () => {
  it('não leva aparelhos nem cenas de ninguém', () => {
    expect(defaultShow.fixtures).toEqual([]);
    expect(Object.values(defaultShow.pages).every((p) => Object.keys(p.scenes).length === 0)).toBe(true);
  });

  it('registra todos os scripts que o acompanham e os botões de função', async () => {
    const entries = Object.values(defaultShow.scriptLibrary).map((e) => e.entry).sort();
    expect(entries).toEqual([...scripts].sort());
    const { listFunctionButtons } = await import('../src/functionButtons.js');
    const ids = listFunctionButtons().map((b) => b.scriptId).filter(Boolean);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(defaultShow.scriptLibrary).toHaveProperty(id);
  });

  it('carrega no leitor de show', () => {
    const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-')), 'vp.show.json');
    fs.copyFileSync(path.join(DEFAULTS, 'show', 'vp.show.json'), copy);
    expect(show.loadShow(copy).fixtures).toEqual([]);
  });
});

describe('scripts que acompanham o instalador', () => {
  it.each(scripts)('%s roda num rig genérico sem erro nem ID fixo', (name) => {
    const report = validateScript(path.join(SCRIPTS, name), { show: sampleShow(), scriptsDir: SCRIPTS, frames: 450 });
    expect(report.errors).toEqual([]);
    expect(report.fixtures.length).toBeGreaterThan(0);
  });

  it.each(scripts)('%s não quebra num show vazio', (name) => {
    const report = validateScript(path.join(SCRIPTS, name), { show: { fixtures: [] }, scriptsDir: SCRIPTS, frames: 5 });
    expect(report.errors).toEqual([]);
  });

  it('o validador recusa ID fixo, laço infinito e erro de sintaxe', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vpl-'));
    const run = (text) => {
      fs.writeFileSync(path.join(dir, 'x.js'), text);
      return validateScript(path.join(dir, 'x.js'), { show: sampleShow(), scriptsDir: dir, frames: 3 });
    };
    expect(run("function OnExecute(){ getChannel('fixture_1780805067518_par', 'dimmer'); }").valid).toBe(false);
    expect(run('function OnExecute(){ while (true) {} }').valid).toBe(false);
    expect(run('function OnExecute( {').valid).toBe(false);
  });
});

describe('documentação da API para o assistente', () => {
  it('cita tudo o que a sandbox oferece', () => {
    const doc = fs.readFileSync(path.join(ROOT, 'resources', 'workspace-template', '.claude', 'skills', 'vplight-criar', 'references', 'api-scripts.md'), 'utf-8');
    const sandbox = createScriptRuntime({ getShow: () => null, scriptsDir: SCRIPTS })
      .buildScriptSandbox(new Uint8Array(512), new Uint8Array(512));
    const names = Object.entries(sandbox).flatMap(([name, value]) => (typeof value === 'function'
      ? [name] : Object.keys(value).map((member) => `${name}.${member}`)));
    expect(names.filter((n) => !doc.includes(n))).toEqual([]);
  });
});

describe('3D a partir do cadastro', () => {
  it('só usa o palco desenhado à mão para o rig original', () => {
    expect(usesLegacyStage(undefined)).toBe(true);
    expect(usesLegacyStage([{ id: 'fixture_1780805067518_fita_led' }])).toBe(true);
    expect(usesLegacyStage(sampleShow().fixtures)).toBe(false);
    expect(usesLegacyStage([])).toBe(false);
  });

  it('distribui os aparelhos ativos por fileira', () => {
    const items = layoutPatch(sampleShow().fixtures);
    expect(items.map((i) => i.fixture.name)).not.toContain('Reserva');
    expect(items.find((i) => i.fixture.name === 'Brut')).toMatchObject({ row: 'front', x: 0, channels: { dimmer: 50 } });
    const rear = items.filter((i) => i.row === 'rear');
    expect(rear.map((i) => i.x)).toEqual([...rear.map((i) => i.x)].sort((a, b) => a - b));
  });
});

describe('o instalador não leva dados do usuário nem segredos', () => {
  it('empacota só o programa e os padrões', () => {
    expect(packageJson.build.files.filter((f) => /^(shows|scripts|banco|docs)/.test(f))).toEqual([]);
    expect(packageJson.build.nsis.deleteAppDataOnUninstall).toBe(false);
    expect(packageJson.build.directories.output).toBe('release');
  });
});
