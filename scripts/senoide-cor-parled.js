// senoide-cor-parled — Onda de cor simétrica nos ParLeds, alternando só entre
// azul e roxo. A cada ciclo a transição de cor começa nas duas PONTAS do
// palco ao mesmo tempo (espelhado) e converge pro meio; no ciclo seguinte
// (cor voltando pra anterior) o sentido inverte: começa no meio e vai pras
// pontas. Assim fica um "respiro" contínuo: pontas -> meio -> pontas -> meio...
// Cada ParLed faz seu próprio fade curto usando curva senoidal (meio-cosseno:
// velocidade zero no início/fim, sem salto), disparado com atraso conforme a
// posição física dele naquele sentido. Controla RGB cru (red/green/blue)
// porque adapter.setColor só cobre nomes de cor fixos numa tabela, não
// gradiente contínuo. Destino: qualquer F-key livre (F1–F12) ou page script
// — associe pela tela de scripts.

// Ordem FÍSICA no palco (esquerda->direita real, por posX) — mesma ordem
// usada em pisca-parled-pingpong.js. NÃO é a ordem lógica dos IDs.
// parled_deluxe_6 = "ParLed_Deluxe_10" (último da sequência física real).
const PAR_STAGE = [
  'fixture_1780805067518_parled_deluxe_1',
  'fixture_1780805067518_parled_deluxe_2',
  'fixture_1780805067518_parled_deluxe_3',
  'fixture_1780805067518_parled_deluxe_5',
  'fixture_1780805067518_parled_deluxe_7',
  'fixture_1780805067518_parled_deluxe_8',
  'fixture_1780805067518_parled_deluxe_9',
  'fixture_1780805067518_parled_deluxe_6', // ParLed_Deluxe_10
];

// Canais auxiliares que precisam ficar em 0 pra garantir controle manual de
// RGB em qualquer um dos dois layouts de ParLed (A ou B) — ver catalogo-fixtures.md.
const AUX_ALIASES = ['macro', 'color_wheel', 'speed', 'macro_speed', 'strobo'];

const DIMMER_LEVEL = 1; // adapter.setDimmer: 0-1

const BLUE = { r: 0, g: 0, b: 255 };
const PURPLE = { r: 128, g: 0, b: 255 };

// Intervalo (em ticks de 40ms) entre uma posição e a próxima no sentido do
// ciclo (pontas->meio ou meio->pontas). 8-18 ticks = ~320-720ms.
const MIN_STAGGER_STEP_TICKS = 8;
const MAX_STAGGER_STEP_TICKS = 18;

// Duração do fade de cada ParLed. 45-75 ticks = ~1.8-3s.
const MIN_TRANSITION_TICKS = 45;
const MAX_TRANSITION_TICKS = 75;

const N = PAR_STAGE.length;
const MAX_GROUP = Math.floor((N - 1) / 2); // 3 pra 8 fixtures: pontas=0 ... meio=3

let parChannels = [];
let fromColor = BLUE;
let toColor = PURPLE;
let tick = 0;
let transitionTicks = 0;
let cycleTicks = 0;
let edgesToCenter = true; // true = pontas->meio (indo pro roxo), false = meio->pontas (voltando pro azul)

function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Easing senoidal (meio-cosseno): 0..1 -> 0..1, com derivada zero nas pontas
// (é daí que vem o nome "senoide" do efeito — igual easeInOutSine).
function senoidalEase(t) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return (1 - Math.cos(c * Math.PI)) / 2;
}

// Distância até a ponta mais próxima: pos 0 e N-1 = grupo 0 (ponta), centro = grupo maior.
function groupOf(pos) {
  return Math.min(pos, N - 1 - pos);
}

function startNewCycle() {
  fromColor = edgesToCenter ? BLUE : PURPLE;
  toColor = edgesToCenter ? PURPLE : BLUE;

  const staggerStepTicks = randomInt(MIN_STAGGER_STEP_TICKS, MAX_STAGGER_STEP_TICKS);
  transitionTicks = randomInt(MIN_TRANSITION_TICKS, MAX_TRANSITION_TICKS);

  for (let i = 0; i < parChannels.length; i++) {
    const group = groupOf(i);
    const multiplier = edgesToCenter ? group : (MAX_GROUP - group);
    parChannels[i].delay = multiplier * staggerStepTicks;
  }

  cycleTicks = MAX_GROUP * staggerStepTicks + transitionTicks;
  tick = 0;
  edgesToCenter = !edgesToCenter; // próximo ciclo inverte sentido e cor
}

function OnStart() {
  parChannels = PAR_STAGE.map(function (id) {
    return {
      id: id,
      red: getChannel(id, 'red'),
      green: getChannel(id, 'green'),
      blue: getChannel(id, 'blue'),
      aux: AUX_ALIASES.map(function (alias) { return getChannel(id, alias); }),
      delay: 0,
    };
  });

  edgesToCenter = true; // começa das pontas indo pro roxo
  startNewCycle(); // fromColor = azul, toColor = roxo
}

function OnExecute() {
  tick++;
  if (tick >= cycleTicks) startNewCycle();

  for (let i = 0; i < parChannels.length; i++) {
    const ch = parChannels[i];
    const localTick = tick - ch.delay;
    const eased = senoidalEase(localTick / transitionTicks);

    const r = lerp(fromColor.r, toColor.r, eased);
    const g = lerp(fromColor.g, toColor.g, eased);
    const b = lerp(fromColor.b, toColor.b, eased);

    adapter.setDimmer(ch.id, DIMMER_LEVEL);
    if (ch.red !== null) SetChannel(ch.red, r);
    if (ch.green !== null) SetChannel(ch.green, g);
    if (ch.blue !== null) SetChannel(ch.blue, b);
    for (let j = 0; j < ch.aux.length; j++) {
      if (ch.aux[j] !== null) SetChannel(ch.aux[j], 0);
    }
  }
}

function OnTerminate() {
  for (let i = 0; i < parChannels.length; i++) {
    const ch = parChannels[i];
    adapter.setDimmer(ch.id, 0);
    if (ch.red !== null) SetChannel(ch.red, 0);
    if (ch.green !== null) SetChannel(ch.green, 0);
    if (ch.blue !== null) SetChannel(ch.blue, 0);
    for (let j = 0; j < ch.aux.length; j++) {
      if (ch.aux[j] !== null) SetChannel(ch.aux[j], 0);
    }
  }
}
