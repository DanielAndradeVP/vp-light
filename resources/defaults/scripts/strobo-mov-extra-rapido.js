// Estrobo extra rápido nos moving heads. Camada: não move nem acende, só faz piscar.
const VELOCIDADES = ['extra_rapido', 'rapido'];

function OnExecute() {
  for (const id of fixtures.select({ type: 'moving' })) {
    VELOCIDADES.some((v) => adapter.setStrobe(id, v).ok);
  }
}

function OnTerminate() {
  for (const id of fixtures.select({ type: 'moving' })) adapter.setStrobe(id, 'aberto');
}
