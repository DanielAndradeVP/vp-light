// Mini bruts pulsando juntos.
const CICLO = 25; // 1 pulso por segundo
let quadro = 0;

function OnStart() { quadro = 0; }

function OnExecute() {
  const nivel = (quadro++ % CICLO) < CICLO / 4 ? 1 : 0;
  for (const id of fixtures.select({ type: 'brut' })) adapter.setDimmer(id, nivel);
}
