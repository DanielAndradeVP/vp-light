// Cor roxa nos moving heads. Só mexe na cor: use junto com um movimento.
const CORES = ['purple', 'purple_dark', 'purple_medium', 'purple_light', 'magenta'];

function OnExecute() {
  for (const id of fixtures.select({ type: 'moving' })) {
    const info = fixtures.info(id);
    // Roda de cor usa o nome cadastrado; aparelho RGB aceita o primeiro nome padrão.
    const cor = CORES.find((c) => info.colors.includes(c)) || CORES[0];
    adapter.setColor(id, cor);
  }
}
