// strobo-ribalta — CAMADA de strobo rápido para todas as ribaltas.
//
// Só escreve os canais de strobo. Dimmer, LEDs, cor, tilt e velocidade continuam
// sob o controle da cena ou do script de base.

const RIBALTAS = [
  'fixture_1780805067518_ribalta_1',
  'fixture_1780805067518_ribalta_2',
  'fixture_1780805067518_ribalta_rgb_static_1',
  'fixture_1780805067518_ribalta_rgb_static_2',
  'fixture_1780805067518_ribalta_rgb_static_3',
  'fixture_1780805067518_ribalta_rgb_static_4',
];

// Faixa rápida já usada pelos efeitos existentes das ribaltas (220–240).
const STROBO_RAPIDO = 230;

function OnExecute() {
  for (const fixtureId of RIBALTAS) {
    const channel = getChannel(fixtureId, 'strobo');
    if (channel !== null && channel !== undefined) SetChannel(channel, STROBO_RAPIDO);
  }
}
