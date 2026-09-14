// strobo-mov-extra-rapido — CAMADA DE STROBO MAIS RÁPIDO dos Moving Head Beam.
//
// Mantém-se separado do strobo normal para que os dois ritmos possam ser
// acionados individualmente pelo painel, sempre como camada de override e sem
// interferir em cor, dimmer ou movimento.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

// "extra_rapido" é o maior valor medido e cadastrado nos dois beams (DMX 100).
const VELOCIDADE = 'extra_rapido';
const SHUTTER_ABERTO = 255;

let mh1Strobo, mh2Strobo;

function ch(c, v) {
  if (c !== null && c !== undefined) SetChannel(c, Math.max(0, Math.min(255, Math.round(v))));
}

function OnStart() {
  mh1Strobo = getChannel(MH1, 'strobo');
  mh2Strobo = getChannel(MH2, 'strobo');
}

function OnExecute() {
  adapter.setStrobe(MH1, VELOCIDADE);
  adapter.setStrobe(MH2, VELOCIDADE);
}

function OnTerminate() {
  ch(mh1Strobo, SHUTTER_ABERTO);
  ch(mh2Strobo, SHUTTER_ABERTO);
}
