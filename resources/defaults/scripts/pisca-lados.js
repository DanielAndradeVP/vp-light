// Alterna os PARs da esquerda e da direita em branco.
const QUADROS_POR_LADO = 12;
let quadro = 0;

// Acende um aparelho com cor e intensidade, tenha ele canal de dimmer ou não.
function acender(id, cor, intensidade) {
  if (getChannel(id, 'dimmer')) {
    adapter.setDimmer(id, intensidade);
    adapter.setColor(id, cor);
    return;
  }
  const resultado = adapter.setColor(id, cor);
  if (!resultado.ok || !resultado.channels) return;
  for (const nome of Object.keys(resultado.channels)) {
    SetChannel(resultado.channels[nome], resultado.values[nome] * intensidade);
  }
}

function OnStart() { quadro = 0; }

function OnExecute() {
  const esquerdaAcesa = Math.floor(quadro++ / QUADROS_POR_LADO) % 2 === 0;
  for (const id of fixtures.select({ type: 'par', side: 'left' })) acender(id, 'white', esquerdaAcesa ? 1 : 0);
  for (const id of fixtures.select({ type: 'par', side: 'right' })) acender(id, 'white', esquerdaAcesa ? 0 : 1);
}
