// Cor azul nos moving heads. Só mexe na cor: use junto com um movimento.
const CORES = ['blue', 'blue_light', 'blue_dark', 'blue_medio'];

function OnExecute() {
  for (const id of fixtures.select({ type: 'moving' })) {
    const info = fixtures.info(id);
    // Roda de cor usa o nome cadastrado; aparelho RGB aceita o primeiro nome padrão.
    const cor = CORES.find((c) => info.colors.includes(c)) || CORES[0];
    adapter.setColor(id, cor);
  }
}
