/**
 * patchLayout.js — Monta o palco 3D a partir do cadastro de aparelhos.
 *
 * O palco desenhado à mão em scene.js continua valendo para o rig original.
 * Qualquer outro aparelho é posicionado a partir do próprio cadastro:
 * esquerda → direita conforme posX, em três fileiras (traseira, frente, chão).
 * Funções puras, sem Three.js.
 */

const LEGACY_PREFIX = 'fixture_1780805067518_';
const HALF_WIDTH = 6.4;

const MOVING_TYPES = ['moving_head_beam', 'moving_head', 'moving_head_wash', 'moving_head_spot'];

const typeOf = (f) => String(f?.fixtureType || f?.type || '').trim().toLowerCase();

export function isLegacyFixture(fixture) {
  return String(fixture?.id || '').startsWith(LEGACY_PREFIX) && !fixture.profileId;
}

/** Sem lista (show não carregado) ou com o rig original: usa o palco desenhado à mão. */
export function usesLegacyStage(fixtures) {
  return !Array.isArray(fixtures) || fixtures.some(isLegacyFixture);
}

function channelMap(fixture) {
  const start = Number(fixture.startChannel) || 1;
  const map = {};
  (fixture.channels || []).forEach((alias, i) => {
    const key = String(alias).trim().toLowerCase();
    if (key && map[key] === undefined) map[key] = start + i;
  });
  return map;
}

/** @returns {{kind: string, channels: object, row: 'rear'|'front'|'altar'}} */
export function describeFor3D(fixture) {
  const type = typeOf(fixture);
  const all = channelMap(fixture);
  const pick = (names) => Object.fromEntries(names.filter((n) => all[n] !== undefined).map((n) => [n, all[n]]));
  const dimmer = all.dimmer ?? all.fecho_lampada;
  const withDimmer = (channels) => (dimmer === undefined ? channels : { ...channels, dimmer });

  if (MOVING_TYPES.includes(type)) {
    return { kind: 'moving', row: 'rear', channels: {
      colorWheel: all.color_wheel, fechoLampada: dimmer, pan: all.pan, tilt: all.tilt,
    } };
  }
  if (type === 'ribalta' || type === 'ribalta_rgb_static') {
    const leds = ['led_1', 'led_2', 'led_3', 'led_4', 'led_5', 'led_6', 'led_7', 'led_8'];
    return { kind: 'ribalta', row: 'rear', channels: withDimmer(pick(['tilt', 'speed', 'strobo', ...leds])) };
  }
  if (type === 'mini_brut') return { kind: 'brut', row: 'front', channels: withDimmer({}) };
  if (type === 'fita_led') return { kind: 'fita', row: 'altar', channels: withDimmer({}) };
  return { kind: 'par', row: 'rear', channels: withDimmer(pick(['red', 'green', 'blue', 'white', 'color_wheel'])) };
}

/** Posição x de cada aparelho habilitado, distribuído na sua fileira. */
export function layoutPatch(fixtures) {
  const rows = { rear: [], front: [], altar: [] };
  for (const fixture of fixtures || []) {
    if (!fixture?.id || fixture.enabled === false) continue;
    const described = describeFor3D(fixture);
    rows[described.row].push({ fixture, ...described });
  }
  return Object.values(rows).flatMap((items) => {
    items.sort((a, b) => (Number(a.fixture.posX) || 0) - (Number(b.fixture.posX) || 0)
      || (Number(a.fixture.startChannel) || 0) - (Number(b.fixture.startChannel) || 0));
    const step = items.length > 1 ? (2 * HALF_WIDTH) / (items.length - 1) : 0;
    return items.map((item, i) => ({ ...item, x: items.length > 1 ? -HALF_WIDTH + i * step : 0 }));
  });
}
