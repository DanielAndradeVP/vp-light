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
// Padrão "cobertura estática" (igual mov-rib-cobertura.js): sem trajetória,
// sem animação — só segura os valores fixos da cena a cada frame.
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

let mh1Strobo, mh1Fecho, mh1Pan, mh1Tilt;
let mh2Strobo, mh2Fecho, mh2Pan, mh2Tilt;

let rib1Tilt, rib1Speed, rib1Dimmer, rib1Strobo, rib1Function;
let rib1Leds = [];

let rib2Tilt, rib2Dimmer;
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
const COB_RIB1_SPEED    = 0;
const COB_RIB1_DIMMER   = 255;
const COB_RIB1_STROBO   = 0;
const COB_RIB1_FUNCTION = 0;
const COB_RIB1_LED      = 255; // led_1..led_8, todos em 255 na cena

const COB_RIB2_TILT   = 198;
const COB_RIB2_DIMMER = 255;
const COB_RIB2_LED    = 255; // led_1..led_8, todos em 255 na cena
// Ribalta_2: speed/strobo/function não têm valor definido nesta cena — não
// são declarados nem tocados (evita inventar dado que não existe na cena).

// ── Utilitários ───────────────────────────────────────────────────────────────

function ch(c, v) {
  if (c !== null && c !== undefined) {
    SetChannel(c, Math.max(0, Math.min(255, Math.round(v))));
  }
}

// ── OnStart ───────────────────────────────────────────────────────────────────

function OnStart() {
  mh1Strobo = getChannel(ID_MH1, 'strobo');
  mh1Fecho  = getChannel(ID_MH1, 'fecho_lampada');
  mh1Pan    = getChannel(ID_MH1, 'pan');
  mh1Tilt   = getChannel(ID_MH1, 'tilt');

  mh2Strobo = getChannel(ID_MH2, 'strobo');
  mh2Fecho  = getChannel(ID_MH2, 'fecho_lampada');
  mh2Pan    = getChannel(ID_MH2, 'pan');
  mh2Tilt   = getChannel(ID_MH2, 'tilt');

  rib1Tilt     = getChannel(ID_RIB1, 'tilt');
  rib1Speed    = getChannel(ID_RIB1, 'speed');
  rib1Dimmer   = getChannel(ID_RIB1, 'dimmer');
  rib1Strobo   = getChannel(ID_RIB1, 'strobo');
  rib1Function = getChannel(ID_RIB1, 'function');
  rib1Leds = [];
  for (let i = 1; i <= 8; i++) rib1Leds.push(getChannel(ID_RIB1, 'led_' + i));

  rib2Tilt   = getChannel(ID_RIB2, 'tilt');
  rib2Dimmer = getChannel(ID_RIB2, 'dimmer');
  rib2Leds = [];
  for (let i = 1; i <= 8; i++) rib2Leds.push(getChannel(ID_RIB2, 'led_' + i));
}

// ── OnExecute — mantém a cobertura fixa a cada frame ─────────────────────────

function OnExecute() {
  ch(mh1Strobo, COB_MH1_STROBO);
  ch(mh1Fecho,  COB_MH1_FECHO);
  ch(mh1Pan,    COB_MH1_PAN);
  ch(mh1Tilt,   COB_MH1_TILT);

  ch(mh2Strobo, COB_MH2_STROBO);
  ch(mh2Fecho,  COB_MH2_FECHO);
  ch(mh2Pan,    COB_MH2_PAN);
  ch(mh2Tilt,   COB_MH2_TILT);

  ch(rib1Tilt,     COB_RIB1_TILT);
  ch(rib1Speed,    COB_RIB1_SPEED);
  ch(rib1Dimmer,   COB_RIB1_DIMMER);
  ch(rib1Strobo,   COB_RIB1_STROBO);
  ch(rib1Function, COB_RIB1_FUNCTION);
  for (let i = 0; i < rib1Leds.length; i++) {
    ch(rib1Leds[i], COB_RIB1_LED);
  }

  ch(rib2Tilt,   COB_RIB2_TILT);
  ch(rib2Dimmer, COB_RIB2_DIMMER);
  for (let i = 0; i < rib2Leds.length; i++) {
    ch(rib2Leds[i], COB_RIB2_LED);
  }
}

// ── OnTerminate — zera tudo ───────────────────────────────────────────────────

function OnTerminate() {
  ch(mh1Strobo, 0);
  ch(mh1Fecho,  0);
  ch(mh1Pan,    0);
  ch(mh1Tilt,   0);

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
  ch(rib2Dimmer, 0);
  for (let i = 0; i < rib2Leds.length; i++) {
    ch(rib2Leds[i], 0);
  }
}
