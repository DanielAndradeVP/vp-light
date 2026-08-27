// brut-pisca-combo-baixo — Mesma estrutura espacial de brut-pisca-combo.js (3
// padrões: cruzado, lados, sequência ping-pong) e a intensidade baixa (100,
// igual brut-full-baixo.js), mas a intercalação entre os grupos deixou de ser
// um corte seco (liga/desliga instantâneo) e virou um crossfade contínuo e
// bem lento — tipo respiração — a pedido: "velocidade de intercalação
// extremamente suave".

// ── IDs dos Mini Bruts ──────────────────────────────────────────────────────

const ID_B01 = 'fixture_1780805067518_mini_brut_01'; // DMX 400
const ID_B02 = 'fixture_1780805067518_mini_brut_02'; // DMX 402
const ID_B03 = 'fixture_1780805067518_mini_brut_03'; // DMX 401
const ID_B04 = 'fixture_1780805067518_mini_brut_04'; // DMX 410

const BRUT_IDS = [ID_B01, ID_B02, ID_B03, ID_B04];


// ── Valores gerais ──────────────────────────────────────────────────────────

const PEAK_VALUE = 100; // pico da respiração — intensidade baixa (brut-full-baixo.js)
const OFF_VALUE = 0;    // vale da respiração


// ── Padrão 1: Cruzado 1+4 / 2+3 ─────────────────────────────────────────────

const CROSS_GROUP_A = [0, 3]; // bruts 1 e 4
const CROSS_GROUP_B = [1, 2]; // bruts 2 e 3


// ── Padrão 2: Esquerda / direita 1+2 / 3+4 ──────────────────────────────────

const SIDE_GROUP_A = [0, 1]; // bruts 1 e 2
const SIDE_GROUP_B = [2, 3]; // bruts 3 e 4


// ── Padrão 3: Sequência ping-pong física ────────────────────────────────────
// Ordem real no palco:
// B01 = 400
// B03 = 401
// B02 = 402
// B04 = 410
//
// Sequência:
// 400 -> 401 -> 402 -> 410 -> 402 -> 401

const CHASE_SEQUENCE = [0, 2, 1, 3, 1, 2];


// ── Tempos — extremamente suaves (25fps, 40ms/tick) ─────────────────────────

const BREATH_PERIOD_TICKS = 480; // ~19.2s por ciclo completo (pico A → pico B → pico A)
const BREATH_CYCLES = 2;         // quantos ciclos de respiração por seção (cruzado/lados)
const BREATH_DURATION = BREATH_PERIOD_TICKS * BREATH_CYCLES;

const CROSS_DURATION = BREATH_DURATION;
const SIDE_DURATION  = BREATH_DURATION;

const CHASE_SEGMENT_TICKS = 80; // ~3.2s de crossfade entre um brut e o próximo da sequência
const CHASE_CYCLE_TICKS   = CHASE_SEGMENT_TICKS * CHASE_SEQUENCE.length;
const CHASE_CYCLES = 2;
const CHASE_DURATION = CHASE_CYCLE_TICKS * CHASE_CYCLES;

const TOTAL_DURATION = CROSS_DURATION + SIDE_DURATION + CHASE_DURATION;


// ── Estado ──────────────────────────────────────────────────────────────────

let brutDimmers = [];
let tick = 0;


// ── Utilitários ─────────────────────────────────────────────────────────────

function ch(channel, value) {
  if (channel !== null && channel !== undefined) {
    SetChannel(channel, Math.max(0, Math.min(255, Math.round(value))));
  }
}

function resolveDimmers(fixtureIds) {
  return fixtureIds
    .map((fixtureId) => getChannel(fixtureId, 'dimmer'))
    .filter((channel) => channel !== null && channel !== undefined);
}

function setGroup(indexes, value) {
  indexes.forEach((index) => ch(brutDimmers[index], value));
}

function lerp(a, b, t) { return a + (b - a) * t; }

// Onda senoidal 0..1 — sobe e desce sem "quebra", base da respiração.
function wave01(t, period) { return (Math.sin((2 * Math.PI * t) / period) + 1) / 2; }

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}


// ── Padrões ─────────────────────────────────────────────────────────────────

// Crossfade contínuo entre dois grupos — quando um sobe de brilho o outro
// desce na mesma proporção, sem nenhum corte seco entre eles.
function runBreathPair(localTick, groupA, groupB) {
  const wave = wave01(localTick, BREATH_PERIOD_TICKS);
  setGroup(groupA, lerp(OFF_VALUE, PEAK_VALUE, wave));
  setGroup(groupB, lerp(OFF_VALUE, PEAK_VALUE, 1 - wave));
}

// Sequência suave — o brut atual da CHASE_SEQUENCE vai apagando enquanto o
// próximo vai acendendo, num crossfade contínuo (sem instante ligado/desligado).
function runBreathChase(localTick) {
  const pos = (localTick / CHASE_SEGMENT_TICKS) % CHASE_SEQUENCE.length;
  const index = Math.floor(pos);
  const nextIndex = (index + 1) % CHASE_SEQUENCE.length;
  const t = smoothstep(pos - index);

  for (let i = 0; i < brutDimmers.length; i++) {
    ch(brutDimmers[i], OFF_VALUE);
  }

  const brutIndex = CHASE_SEQUENCE[index];
  const nextBrutIndex = CHASE_SEQUENCE[nextIndex];
  ch(brutDimmers[brutIndex], lerp(PEAK_VALUE, OFF_VALUE, t));
  ch(brutDimmers[nextBrutIndex], lerp(OFF_VALUE, PEAK_VALUE, t));
}


// ── Hooks do VP-Light ───────────────────────────────────────────────────────

function OnStart() {
  brutDimmers = resolveDimmers(BRUT_IDS);
  tick = 0;
  brutDimmers.forEach((channel) => ch(channel, OFF_VALUE));
}

function OnExecute() {
  const cycleTick = tick % TOTAL_DURATION;

  if (cycleTick < CROSS_DURATION) {
    runBreathPair(cycleTick, CROSS_GROUP_A, CROSS_GROUP_B);
  } else if (cycleTick < CROSS_DURATION + SIDE_DURATION) {
    runBreathPair(cycleTick - CROSS_DURATION, SIDE_GROUP_A, SIDE_GROUP_B);
  } else {
    runBreathChase(cycleTick - CROSS_DURATION - SIDE_DURATION);
  }

  tick++;
}

function OnTerminate() {
  brutDimmers.forEach((channel) => ch(channel, 0));
}
