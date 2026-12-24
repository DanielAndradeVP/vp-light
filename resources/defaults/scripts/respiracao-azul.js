// Respiração lenta em azul nos PARs e ribaltas: clima calmo de abertura.
const CICLO = 200; // 200 quadros = 8 s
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
  const onda = (1 - Math.cos((2 * Math.PI * quadro++) / CICLO)) / 2;
  for (const id of fixtures.select({ type: ['par', 'ribalta'] })) acender(id, 'blue', 0.25 + 0.6 * onda);
}
