import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { sampleFixtures } from './helpers-rig.js';

const require = createRequire(import.meta.url);
const { selectFixtures, describeFixture } = require('../electron/fixtureSelect.js');
const { resolveProfileForFixture } = require('../electron/fixtureProfiles/index.js');
const rules = require('../electron/fixtureRules.js');
const calib = require('../electron/ribaltaPhysicalCalib.js');

const names = (list) => list.map((f) => f.name);

describe('seleção de aparelhos sem IDs', () => {
  const rig = sampleFixtures();

  it('filtra por tipo, ignora desativados e ordena da esquerda para a direita', () => {
    expect(names(selectFixtures(rig, { type: 'par' }))).toEqual(['PAR A', 'PAR B']);
    expect(names(selectFixtures(rig, { type: 'moving' }))).toEqual(['Cabeca 1', 'Cabeca 2']);
  });

  it('separa os lados pelo meio do próprio conjunto', () => {
    expect(names(selectFixtures(rig, { type: 'par', side: 'left' }))).toEqual(['PAR A']);
    expect(names(selectFixtures(rig, { type: 'par', side: 'right' }))).toEqual(['PAR B']);
    expect(names(selectFixtures(rig, { type: 'brut', side: 'center' }))).toEqual(['Brut']);
  });

  it('entrega um retrato com as cores cadastradas', () => {
    expect(describeFixture(rig[2]).colors).toEqual(['white', 'blue', 'red', 'yellow', 'purple']);
  });
});

describe('perfil deduzido do cadastro', () => {
  const rig = sampleFixtures();

  it('reconhece roda de cor, RGB e marca efeito sem tabela como incompleto', () => {
    expect(resolveProfileForFixture(rig[2]).capabilities.color.type).toBe('enumerated');
    expect(resolveProfileForFixture(rig[0]).capabilities.color.type).toBe('rgb');
    expect(resolveProfileForFixture(rig[4]).capabilities.strobe.status).toBe('mapping-incomplete');
  });
});

describe('regras por nome ficam restritas ao rig original', () => {
  const named = (extra) => ({
    id: 'x', name: 'Ribalta_1', fixtureType: 'ribalta', startChannel: 1,
    channels: ['tilt', 'speed'], channelCount: 2, ...extra,
  });

  it('um aparelho novo com o mesmo nome não herda a calibração', () => {
    calib.configureFromFixtures([named({ profileId: 'generic' })]);
    expect(calib.getTiltChannelMap()).toEqual({});
    calib.configureFromFixtures([named()]);
    expect(Object.keys(calib.getTiltChannelMap())).toEqual(['1']);
  });

  it('aceita calibração explícita no cadastro', () => {
    calib.configureFromFixtures([named({ name: 'Barra', profileId: 'generic', tiltCalibration: { offset: -10, gain: 1, knee: 20 } })]);
    const buffer = new Uint8Array(512);
    buffer[0] = 100;
    expect(calib.getPhysicalUniverseForArtNet(buffer)[0]).toBe(90);
    calib.configureFromFixtures([]);
  });

  it('não força o canal function em ribalta nova', () => {
    expect(rules.getManualFunctionValue(named())).toBe(0);
    expect(rules.getManualFunctionValue(named({ profileId: 'generic' }))).toBeNull();
  });

  it('escolhe a velocidade pelos canais do aparelho novo', () => {
    const rig = sampleFixtures();
    expect(rules.getSpeedTarget(rig[2])).toEqual({ mode: 'dmx', channel: 22 });
    expect(rules.getSpeedTarget(rig[0])).toBeNull();
  });
});
