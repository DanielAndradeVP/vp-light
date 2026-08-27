// parled-amarelo-aleatorio-lento — PAR LEDs em amarelo, trocando lentamente
// quais aparelhos ficam acesos. Em cada troca, um PAR aceso apaga e outro PAR
// apagado acende; os dois são escolhidos aleatoriamente.
//
// Cor copiada da cena J / parled_static: RGB 255, 255, 0. O efeito mantém
// metade dos PARs ativos acesa e não usa macro, color wheel nem strobo.

// Ordem física do palco, da esquerda para a direita. ParLed_Deluxe_4 não entra
// porque está marcado como enabled:false no show atual.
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

const AMARELO = { red: 255, green: 255, blue: 0 };

// O engine executa a cada 40 ms. Cada troca acontece em um intervalo aleatório
// entre 1,6 e 3,2 segundos, para o movimento permanecer bem lento.
const MIN_SWAP_TICKS = 40;
const MAX_SWAP_TICKS = 80;

let tick = 0;
let nextSwapTick = 0;
let pars = [];

function ch(channel, value) {
  if (channel === null || channel === undefined) return;
  SetChannel(channel, Math.max(0, Math.min(255, Math.round(value))));
}

function resolvePar(id) {
  return {
    id,
    on: false,
    dimmer: getChannel(id, 'dimmer'),
    strobo: getChannel(id, 'strobo'),
    macro: getChannel(id, 'macro'),
    macroSpeed: getChannel(id, 'macro_speed'),
    colorWheel: getChannel(id, 'color_wheel'),
    speed: getChannel(id, 'speed'),
    red: getChannel(id, 'red'),
    green: getChannel(id, 'green'),
    blue: getChannel(id, 'blue'),
    white: getChannel(id, 'white'),
  };
}

function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function scheduleNextSwap() {
  nextSwapTick = tick + randomInt(MIN_SWAP_TICKS, MAX_SWAP_TICKS);
}

function applyPar(par) {
  // Neutraliza os controles internos e reproduz o mesmo amarelo RGB da cena J.
  ch(par.strobo, 0);
  ch(par.macro, 0);
  ch(par.macroSpeed, 255);
  ch(par.colorWheel, 0);
  ch(par.speed, 0);
  ch(par.white, 0);
  ch(par.red, AMARELO.red);
  ch(par.green, AMARELO.green);
  ch(par.blue, AMARELO.blue);
  ch(par.dimmer, par.on ? 255 : 0);
}

function swapRandomPair() {
  const lit = pars.filter(par => par.on);
  const dark = pars.filter(par => !par.on);
  if (lit.length === 0 || dark.length === 0) return;

  randomItem(lit).on = false;
  randomItem(dark).on = true;
}

function OnStart() {
  tick = 0;
  pars = PAR_STAGE
    .map(resolvePar)
    .filter(par => par.dimmer !== null && par.dimmer !== undefined);

  // Sorteia quais PARs começam acesos e mantém metade do conjunto ligada.
  const shuffled = pars.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    const temporary = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temporary;
  }
  const initiallyLit = Math.ceil(shuffled.length / 2);
  for (let i = 0; i < shuffled.length; i++) shuffled[i].on = i < initiallyLit;

  scheduleNextSwap();
  for (const par of pars) applyPar(par);
}

function OnExecute() {
  tick++;

  if (tick >= nextSwapTick) {
    swapRandomPair();
    scheduleNextSwap();
  }

  for (const par of pars) applyPar(par);
}

function OnTerminate() {
  for (const par of pars) {
    par.on = false;
    applyPar(par);
    ch(par.red, 0);
    ch(par.green, 0);
    ch(par.blue, 0);
    ch(par.macroSpeed, 0);
  }
}
