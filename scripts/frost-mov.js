// frost-mov — CAMADA DE FROST dos dois Moving Head Beam.
//
// Só controla a difusão do feixe. Use junto com qualquer movimento, cor ou
// strobo: pan, tilt, dimmer, cor e shutter continuam sob a camada de base.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

function OnExecute() {
  adapter.setFrost(MH1, 'ligado');
  adapter.setFrost(MH2, 'ligado');
}

function OnTerminate() {
  const mh1Frost = getChannel(MH1, 'frost');
  const mh2Frost = getChannel(MH2, 'frost');
  if (mh1Frost !== null && mh1Frost !== undefined) SetChannel(mh1Frost, 0);
  if (mh2Frost !== null && mh2Frost !== undefined) SetChannel(mh2Frost, 0);
}
