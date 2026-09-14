// ribalta-sem-strobo — CAMADA que interrompe o strobo de todas as ribaltas.
//
// Mantém os canais de strobo em 0 sem alterar dimmer, LEDs, cor, tilt ou
// velocidade. Ao desligar esta camada, o script/cena que estiver por baixo
// volta a controlar o strobo normalmente.

const RIBALTAS = [
  'fixture_1780805067518_ribalta_1',
  'fixture_1780805067518_ribalta_2',
  'fixture_1780805067518_ribalta_rgb_static_1',
  'fixture_1780805067518_ribalta_rgb_static_2',
  'fixture_1780805067518_ribalta_rgb_static_3',
  'fixture_1780805067518_ribalta_rgb_static_4',
];

function OnExecute() {
  for (const fixtureId of RIBALTAS) {
    const channel = getChannel(fixtureId, 'strobo');
    if (channel !== null && channel !== undefined) SetChannel(channel, 0);
  }
}
