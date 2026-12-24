// Rig genérico (nada a ver com o desta igreja) usado pelos testes de distribuição.
const fx = (name, fixtureType, startChannel, channels, extra = {}) => ({
  id: `fixture_teste_${name.replace(/\W+/g, '_').toLowerCase()}`,
  name, fixtureType, startChannel, channels, channelCount: channels.length,
  enabled: true, profileId: 'generic', posX: 0, posY: 0, ...extra,
});

const movingChannels = ['pan', 'tilt', 'speed', 'dimmer', 'strobo', 'color_wheel', 'frost'];
const movingAdapters = {
  color: { white: 0, blue: 60, red: 10, yellow: 40, purple: 50 },
  strobe: { aberto: 255, rapido: 80, medio: 60 },
  frost: { ligado: 200 },
};

export function sampleFixtures() {
  return [
    fx('PAR B', 'par_led', 9, ['dimmer', 'red', 'green', 'blue'], { posX: 400 }),
    fx('PAR A', 'par_led', 1, ['red', 'green', 'blue'], { posX: 0 }),
    fx('Cabeca 1', 'moving_head_beam', 20, movingChannels, { posX: 80, adapters: movingAdapters }),
    fx('Cabeca 2', 'moving_head', 30, movingChannels, { posX: 320, adapters: movingAdapters }),
    fx('Barra', 'ribalta', 40, ['tilt', 'dimmer', 'red', 'green', 'blue', 'strobo'], { posX: 200 }),
    fx('Brut', 'mini_brut', 50, ['dimmer'], { posX: 200 }),
    fx('Reserva', 'par_led', 60, ['dimmer'], { enabled: false }),
  ];
}

export function sampleShow() {
  return {
    version: '1.0', fixtures: sampleFixtures(), pages: { 1: { name: 'Página 1', scenes: {} } },
    page_scripts: {}, macros: [], scriptLibrary: {}, scriptPages: { pages: [] },
  };
}
