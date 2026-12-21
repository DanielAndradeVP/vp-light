// cobertura-mov-rib-par — Estado estático reproduzindo a cena Página 2 / A ("mv").
//
// ATENÇÃO — achado da análise: a expectativa inicial (de uma análise anterior) era
// que a cena "A" da Página 2 só tivesse valores de moving head (MH1/MH2) e de
// ParLeds (canais 1-79), sem NENHUM valor de ribalta. Isso estava ERRADO: ao ler
// shows/vp.show.json (pages["2"].scenes["A"].channels), a cena define também
// praticamente toda a Ribalta_1 (canais 258-270, os 13 canais completos: tilt,
// speed, dimmer, led_1..led_8, strobo, function) e parte da Ribalta_2 (canais
// 271/273-281: tilt, dimmer e led_1..led_8 — faltam speed/strobo/function, que
// NÃO têm valor definido nesta cena e por isso não são tocados aqui).
// Não havia nenhum valor de ParLed (canais 1-79) nesta cena.
//
// Este script cobre MH1 + MH2 + Ribalta_1 (completa) + Ribalta_2 (parcial),
// exatamente como confirmado no JSON. Nenhum valor de ribalta foi inventado:
// só os canais que realmente aparecem na cena foram declarados/tocados.
//
// Padrão "cobertura estática" (igual mov-rib-cobertura.js): sem trajetória —
// só segura os valores fixos da cena a cada frame, MAS com uma entrada suave:
//   - Movings: o virtual_speed (interpolador do engine) faz uma curva
//     lento → mais rápido → lento ao longo de ENTRADA_FRAMES, então pan/tilt
//     saem devagar, aceleram e desaceleram até parar na posição da cena.
//   - Ribaltas: speed físico do motor em RIB_SPEED_ENTRADA (0=rápido, 255=lento),
//     igual nas duas, para o tilt subir devagar.
//   - Luz (fecho_lampada dos movings e dimmer/LEDs das ribaltas) acende em
//     smoothstep ao longo de FADE_LUZ_FRAMES.
// Depois da entrada, segura tudo parado nos valores da cena.
//
// Standalone: o nome do arquivo não começa com "mov-", então NÃO recebe a
// injeção automática de scripts/mov-preset.js. Helper ch() declarado localmente
// (mesmo padrão de scripts/altar-lenta.js e scripts/mov-desc-rib-reset.js).

// ── IDs de fixture ──────────────────────────────────────────────────────────

const ID_MH1  = 'fixture_1780805067518_moving_head_beam_1';
const ID_MH2  = 'fixture_1780805067518_moving_head_beam_2';
const ID_RIB1 = 'fixture_1780805067518_ribalta_1';
const ID_RIB2 = 'fixture_1780805067518_ribalta_2';

// ── Canais resolvidos ────────────────────────────────────────────────────────

let mh1Strobo, mh1Fecho, mh1Pan, mh1Tilt, mh1Speed;
let mh2Strobo, mh2Fecho, mh2Pan, mh2Tilt, mh2Speed;

let rib1Tilt, rib1Speed, rib1Dimmer, rib1Strobo, rib1Function;
let rib1Leds = [];

let rib2Tilt, rib2Speed, rib2Dimmer;
let rib2Leds = [];

// ── Valores fixos — copiados da cena Página 2 / A ("mv") ─────────────────────

const COB_MH1_STROBO = 255;
const COB_MH1_FECHO  = 255;
const COB_MH1_PAN    = 17;
const COB_MH1_TILT   = 169;

const COB_MH2_STROBO = 255;
const COB_MH2_FECHO  = 255;
const COB_MH2_PAN    = 6;
const COB_MH2_TILT   = 169;

const COB_RIB1_TILT     = 210;
const COB_RIB1_SPEED    = 0; // valor original da cena; substituído por RIB_SPEED_ENTRADA
const COB_RIB1_DIMMER   = 255;
const COB_RIB1_STROBO   = 0;
const COB_RIB1_FUNCTION = 0;
const COB_RIB1_LED      = 255; // led_1..led_8, todos em 255 na cena

const COB_RIB2_TILT   = 198;
const COB_RIB2_DIMMER = 255;
const COB_RIB2_LED    = 255; // led_1..led_8, todos em 255 na cena
// Ribalta_2: strobo/function não têm valor definido nesta cena — não são
// declarados nem tocados (evita inventar dado que não existe na cena).
// O speed da Ribalta_2 passa a ser tocado só por causa da entrada suave
// (speed igual nas duas, senão uma chega antes da outra).

// ── Entrada suave (1 frame = 40ms) ───────────────────────────────────────────
// Ajuste fino: aumentar ENTRADA_FRAMES / os SPEED deixa a entrada mais lenta.

const ENTRADA_FRAMES  = 150; // 6s — curva de velocidade dos movings
const ENTRADA_PICO    = 0.2;  // fração da entrada em que os movings atingem a velocidade máxima
const FADE_LUZ_FRAMES = 75;  // 3s — luz acendendo

// virtual_speed dos movings: 0 = snap imediato, 255 = mais lento (~25 unid/s).
// Referência: horizonte-lenta (215), onda-longa-lenta (225), respiracao-lenta (0.88 ≈ 224).
const MH_SPEED_LENTO  = 245; // início e fim da entrada (encosta devagar na posição)
const MH_SPEED_RAPIDO = 215; // pico no meio da entrada — mesmo "bem lento" de horizonte-lenta

// speed físico das ribaltas: 0 = mais rápido, 255 = mais lento. Era 0 na cena.
// Referência: MP_RIB.SPEED_SLOW = 190 (mov-preset, respiracao-lenta, onda-longa-lenta);
// um pouco mais lento aqui para a entrada.
const RIB_SPEED_ENTRADA = 210;

let frame = 0;

// ── Utilitários ───────────────────────────────────────────────────────────────

function ch(c, v) {
  if (c !== null && c !== undefined) {
    SetChannel(c, Math.max(0, Math.min(255, Math.round(v))));
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOut(t) {
  const c = clamp01(t);
  return 1 - (1 - c) * (1 - c);
}

// Curva lento → rápido → lento: acelera até ENTRADA_PICO e desacelera até o fim.
// A desaceleração é ease-out (freia logo após o pico): como o script não sabe
// de onde os movings partem, quanto mais longo o trajeto, mais devagar chegam.
function mhSpeedEntrada(f) {
  const t = clamp01(f / ENTRADA_FRAMES);
  if (t < ENTRADA_PICO) {
    return lerp(MH_SPEED_LENTO, MH_SPEED_RAPIDO, smoothstep(t / ENTRADA_PICO));
  }
  return lerp(MH_SPEED_RAPIDO, MH_SPEED_LENTO, easeOut((t - ENTRADA_PICO) / (1 - ENTRADA_PICO)));
}

// ── OnStart ───────────────────────────────────────────────────────────────────

function OnStart() {
  mh1Strobo = getChannel(ID_MH1, 'strobo');
  mh1Fecho  = getChannel(ID_MH1, 'fecho_lampada');
  mh1Pan    = getChannel(ID_MH1, 'pan');
  mh1Tilt   = getChannel(ID_MH1, 'tilt');
  mh1Speed  = getChannel(ID_MH1, 'virtual_speed');

  mh2Strobo = getChannel(ID_MH2, 'strobo');
  mh2Fecho  = getChannel(ID_MH2, 'fecho_lampada');
  mh2Pan    = getChannel(ID_MH2, 'pan');
  mh2Tilt   = getChannel(ID_MH2, 'tilt');
  mh2Speed  = getChannel(ID_MH2, 'virtual_speed');

  rib1Tilt     = getChannel(ID_RIB1, 'tilt');
  rib1Speed    = getChannel(ID_RIB1, 'speed');
  rib1Dimmer   = getChannel(ID_RIB1, 'dimmer');
  rib1Strobo   = getChannel(ID_RIB1, 'strobo');
  rib1Function = getChannel(ID_RIB1, 'function');
  rib1Leds = [];
  for (let i = 1; i <= 8; i++) rib1Leds.push(getChannel(ID_RIB1, 'led_' + i));

  rib2Tilt   = getChannel(ID_RIB2, 'tilt');
  rib2Speed  = getChannel(ID_RIB2, 'speed');
  rib2Dimmer = getChannel(ID_RIB2, 'dimmer');
  rib2Leds = [];
  for (let i = 1; i <= 8; i++) rib2Leds.push(getChannel(ID_RIB2, 'led_' + i));

  frame = 0;
}

// ── OnExecute — entrada suave e depois mantém a cobertura fixa ───────────────

function OnExecute() {
  const luz = smoothstep(frame / FADE_LUZ_FRAMES);
  const mhSpeed = mhSpeedEntrada(frame);

  // Speed antes de pan/tilt: o interpolador já usa a velocidade nova neste frame.
  ch(mh1Speed,  mhSpeed);
  ch(mh1Strobo, COB_MH1_STROBO);
  ch(mh1Fecho,  COB_MH1_FECHO * luz);
  ch(mh1Pan,    COB_MH1_PAN);
  ch(mh1Tilt,   COB_MH1_TILT);

  ch(mh2Speed,  mhSpeed);
  ch(mh2Strobo, COB_MH2_STROBO);
  ch(mh2Fecho,  COB_MH2_FECHO * luz);
  ch(mh2Pan,    COB_MH2_PAN);
  ch(mh2Tilt,   COB_MH2_TILT);

  // Ribaltas: speed lento o tempo todo — não volta ao 0 da cena para não dar
  // tranco se o motor ainda estiver chegando; parada, o speed não muda nada.
  ch(rib1Speed,    RIB_SPEED_ENTRADA);
  ch(rib1Tilt,     COB_RIB1_TILT);
  ch(rib1Dimmer,   COB_RIB1_DIMMER * luz);
  ch(rib1Strobo,   COB_RIB1_STROBO);
  ch(rib1Function, COB_RIB1_FUNCTION);
  for (let i = 0; i < rib1Leds.length; i++) {
    ch(rib1Leds[i], COB_RIB1_LED * luz);
  }

  ch(rib2Speed,  RIB_SPEED_ENTRADA);
  ch(rib2Tilt,   COB_RIB2_TILT);
  ch(rib2Dimmer, COB_RIB2_DIMMER * luz);
  for (let i = 0; i < rib2Leds.length; i++) {
    ch(rib2Leds[i], COB_RIB2_LED * luz);
  }

  if (frame < ENTRADA_FRAMES) frame++;
}

// ── OnTerminate — zera tudo ───────────────────────────────────────────────────

function OnTerminate() {
  ch(mh1Speed,  0); // devolve o interpolador ao snap imediato
  ch(mh1Strobo, 0);
  ch(mh1Fecho,  0);
  ch(mh1Pan,    0);
  ch(mh1Tilt,   0);

  ch(mh2Speed,  0);
  ch(mh2Strobo, 0);
  ch(mh2Fecho,  0);
  ch(mh2Pan,    0);
  ch(mh2Tilt,   0);

  ch(rib1Tilt,     0);
  ch(rib1Speed,    0);
  ch(rib1Dimmer,   0);
  ch(rib1Strobo,   0);
  ch(rib1Function, 0);
  for (let i = 0; i < rib1Leds.length; i++) {
    ch(rib1Leds[i], 0);
  }

  ch(rib2Tilt,   0);
  ch(rib2Speed,  0);
  ch(rib2Dimmer, 0);
  for (let i = 0; i < rib2Leds.length; i++) {
    ch(rib2Leds[i], 0);
  }
}
