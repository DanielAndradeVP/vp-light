/**
 * viewer3d-moving-color-wheel.test.js — Roda de cor dos Moving Head Beam no 3D.
 *
 * Regressão coberta: o viewer usava UMA tabela de cor fatiada de 10 em 10 para
 * os dois beams. Como as rodas físicas são diferentes, o Beam 2 aparecia com a
 * cor do Beam 1 — script de cor "azul" mostrava azul escuro num e ciano no
 * outro; "amarelo" mostrava amarelo num e verde no outro.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildColorWheel } from '../src/viewer3d/fixtures/movinghead.js';

const require = createRequire(import.meta.url);
const fs = require('fs');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

function showColorAdapter(fixtureId) {
  const show = JSON.parse(fs.readFileSync(path.join(ROOT, 'shows', 'vp.show.json'), 'utf-8'));
  const fixture = show.fixtures.find(f => f.id === fixtureId);
  return fixture?.adapters?.color || null;
}

// Mesma regra do viewer: a parada de maior DMX que não passou do valor lido.
function hexAt(stops, value) {
  let hex = stops[0]?.hex;
  for (const stop of stops) {
    if (value < stop.at) break;
    hex = stop.hex;
  }
  return hex;
}

describe('buildColorWheel', () => {
  it('ordena as paradas por valor DMX', () => {
    const stops = buildColorWheel({ yellow: 40, white: 0, red: 10 });
    expect(stops.map(s => s.at)).toEqual([0, 10, 40]);
  });

  it('ignora nomes de cor sem hex conhecido e entradas não numéricas', () => {
    const stops = buildColorWheel({ white: 0, cor_inventada: 50, red: 'abc' });
    expect(stops.map(s => s.at)).toEqual([0]);
  });

  it('devolve lista vazia para adapter ausente', () => {
    expect(buildColorWheel(null)).toEqual([]);
    expect(buildColorWheel(undefined)).toEqual([]);
  });
});

describe('tabela de cor embutida no scene.js', () => {
  // scene.js importa three.js (não carrega em ambiente de teste), então a
  // constante é extraída do fonte. É uma cópia manual do show — este teste
  // existe justamente porque "cópia que saiu de sincronia" foi o bug original.
  function hardcodedColorAdapters() {
    const source = fs.readFileSync(path.join(ROOT, 'src', 'viewer3d', 'scene.js'), 'utf-8');
    const match = source.match(/const MOVING_HEAD_BEAM_COLOR_ADAPTERS = (\{[\s\S]*?\n\});/);
    expect(match, 'MOVING_HEAD_BEAM_COLOR_ADAPTERS não encontrado em scene.js').toBeTruthy();
    // eslint-disable-next-line no-new-func
    return new Function(`return (${match[1]})`)();
  }

  it.each([[MH1], [MH2]])('a roda embutida de %s é igual à do shows/vp.show.json', (fixtureId) => {
    const hardcoded = hardcodedColorAdapters()[fixtureId];
    expect(hardcoded, `${fixtureId} não está na tabela do scene.js`).toBeTruthy();
    expect(hardcoded).toEqual(showColorAdapter(fixtureId));
  });
});

describe('cores dos dois beams no 3D', () => {
  it('cobre todos os nomes de cor que existem no show real', () => {
    for (const fixtureId of [MH1, MH2]) {
      const adapter = showColorAdapter(fixtureId);
      expect(adapter, `adapters.color ausente em ${fixtureId}`).toBeTruthy();
      const stops = buildColorWheel(adapter);
      expect(
        stops.length,
        `${fixtureId}: algum nome de cor do show não tem hex no viewer (${Object.keys(adapter).length} no show, ${stops.length} mapeados)`
      ).toBe(Object.keys(adapter).length);
    }
  });

  it.each([
    ['white', 'branco'],
    ['red', 'vermelho'],
    ['yellow', 'amarelo'],
    ['green', 'verde'],
    ['blue_light', 'azul'],
    ['purple_light', 'roxo claro'],
  ])('mesmo nome lógico "%s" (%s) pinta a mesma cor nos dois beams', (colorName) => {
    const adapter1 = showColorAdapter(MH1);
    const adapter2 = showColorAdapter(MH2);
    expect(adapter1[colorName], `${colorName} não existe no Beam 1`).toBeDefined();
    expect(adapter2[colorName], `${colorName} não existe no Beam 2`).toBeDefined();

    const hex1 = hexAt(buildColorWheel(adapter1), adapter1[colorName]);
    const hex2 = hexAt(buildColorWheel(adapter2), adapter2[colorName]);
    expect(hex1).toBe(hex2);
  });

  it('a mesma posição DMX dá cor DIFERENTE nos dois beams — as rodas não são iguais', () => {
    const stops1 = buildColorWheel(showColorAdapter(MH1));
    const stops2 = buildColorWheel(showColorAdapter(MH2));
    // 20 = verde no Beam 1, amarelo no Beam 2; 40 é o inverso.
    expect(hexAt(stops1, 20)).not.toBe(hexAt(stops2, 20));
    expect(hexAt(stops1, 40)).not.toBe(hexAt(stops2, 40));
  });

  it('valor acima da última posição não vira ciano — usa a última parada real da roda', () => {
    const stops1 = buildColorWheel(showColorAdapter(MH1));
    const stops2 = buildColorWheel(showColorAdapter(MH2));
    expect(hexAt(stops1, 255)).toBe(stops1[stops1.length - 1].hex);
    expect(hexAt(stops2, 255)).toBe(stops2[stops2.length - 1].hex);
  });
});
