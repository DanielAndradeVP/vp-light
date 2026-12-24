// Movimento lento e simétrico dos moving heads, com feixe aberto.
// Pan e tilt partem do centro (128): ajuste se o aparelho estiver montado virado.
const CICLO = 400; // 400 quadros = 16 s
let quadro = 0;

function OnStart() { quadro = 0; }

function OnExecute() {
  const fase = (2 * Math.PI * quadro++) / CICLO;
  const movings = fixtures.select({ type: 'moving' });
  const meio = (movings.length - 1) / 2;
  movings.forEach((id, i) => {
    const lado = i < meio ? 1 : -1; // os dois lados se espelham
    adapter.setDimmer(id, 0.8);
    adapter.setStrobe(id, 'aberto');
    adapter.setMovementSpeed(id, 0.6);
    adapter.setPanTilt(id, { pan: 128 + lado * 35 * Math.sin(fase), tilt: 128 + 25 * Math.cos(fase) });
  });
}

function OnTerminate() {
  for (const id of fixtures.select({ type: 'moving' })) adapter.setDimmer(id, 0);
}
