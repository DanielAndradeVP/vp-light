// cor-mov-roxo — CAMADA DE COR dos dois Moving Head Beam (roxo).
//
// Este script só controla color_wheel. Use junto com um script de movimento:
// pan, tilt, dimmer e strobo continuam sob controle da camada de base.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

// As rodas físicas são diferentes. Estes tons deixam ambos os beams roxos:
// M1 purple_light = DMX 50; M2 purple_medium = DMX 30.
const COR_MH1 = 'purple_light';
const COR_MH2 = 'purple_medium';

function OnExecute() {
  adapter.setColor(MH1, COR_MH1);
  adapter.setColor(MH2, COR_MH2);
}

function OnTerminate() {
  adapter.setColor(MH1, 'white');
  adapter.setColor(MH2, 'white');
}
