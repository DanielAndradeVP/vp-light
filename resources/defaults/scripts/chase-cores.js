// Uma cor corre pelos PARs da esquerda para a direita, trocando a cada volta.
const CORES = ['blue', 'purple', 'red', 'orange'];
const QUADROS_POR_PASSO = 8;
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
  const pars = fixtures.select({ type: ['par', 'ribalta'] });
  if (!pars.length) return;
  const passo = Math.floor(quadro++ / QUADROS_POR_PASSO);
  const cor = CORES[Math.floor(passo / pars.length) % CORES.length];
  pars.forEach((id, i) => acender(id, cor, i === passo % pars.length ? 1 : 0.15));
}
