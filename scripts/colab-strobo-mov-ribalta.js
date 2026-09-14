// colab-strobo-mov-ribalta — Strobo conjunto: movings + ribaltas.
//
// Camada colaborativa que toca somente strobo: movings no perfil rápido e
// ribaltas no pulso rápido. Cor, dimmer, LEDs, pan, tilt e velocidade continuam
// sob a cena ou o efeito de base.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';
const RIBALTAS = [
  'fixture_1780805067518_ribalta_1',
  'fixture_1780805067518_ribalta_2',
  'fixture_1780805067518_ribalta_rgb_static_1',
  'fixture_1780805067518_ribalta_rgb_static_2',
  'fixture_1780805067518_ribalta_rgb_static_3',
  'fixture_1780805067518_ribalta_rgb_static_4',
];

const STROBO_RIBALTA = 230;

function setRibaltaStrobo(value) {
  for (const fixtureId of RIBALTAS) {
    const channel = getChannel(fixtureId, 'strobo');
    if (channel !== null && channel !== undefined) SetChannel(channel, value);
  }
}

function OnExecute() {
  adapter.setStrobe(MH1, 'rapido');
  adapter.setStrobe(MH2, 'rapido');
  setRibaltaStrobo(STROBO_RIBALTA);
}

function OnTerminate() {
  const mh1Strobo = getChannel(MH1, 'strobo');
  const mh2Strobo = getChannel(MH2, 'strobo');
  if (mh1Strobo !== null && mh1Strobo !== undefined) SetChannel(mh1Strobo, 255);
  if (mh2Strobo !== null && mh2Strobo !== undefined) SetChannel(mh2Strobo, 255);
  setRibaltaStrobo(0);
}
