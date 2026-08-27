// mov-rib-cobertura-sem-strobo — Variante SEM estrobo do mov-rib-cobertura.js
// Estado estático MH + Ribalta reproduzindo a mesma cena, mas com o shutter/strobo
// travado em "aberto contínuo" (luz sempre acesa, sem efeito de estrobo).
// Preset: mov-preset.js

// ── IDs de fixture ──────────────────────────────────────────────────────────

const ID_MH1  = 'fixture_1780805067518_moving_head_beam_1';
const ID_MH2  = 'fixture_1780805067518_moving_head_beam_2';
const ID_RIB1 = 'fixture_1780805067518_ribalta_1';
const ID_RIB2 = 'fixture_1780805067518_ribalta_2';

// ── Canais resolvidos ────────────────────────────────────────────────────────

let mh1Strobo, mh1Fecho, mh1Pan, mh1Tilt;
let mh2ColorWheel, mh2Strobo, mh2Fecho, mh2Gobo, mh2Prism, mh2PrismRot, mh2Speed, mh2Frost, mh2Focus, mh2Pan, mh2PanFine, mh2Tilt, mh2TiltFine, mh2Special, mh2Reset;
let rib1Tilt, rib1Speed, rib1Dimmer, rib1Function, rib1Strobo, rib1Leds = [];
let rib2Tilt, rib2Speed, rib2Dimmer, rib2Function, rib2Strobo, rib2Leds = [];

// ── Valores fixos — copiados da cena Página 2 / F ("mv1rib") ────────────────

const COB_MH1_STROBO = 255;
const COB_MH1_FECHO  = 255;
const COB_MH1_PAN    = 3;
const COB_MH1_TILT   = 217;

const COB_MH2_TILT   = 219;
const COB_MH2_STROBO = 255;
const COB_MH2_FECHO  = 255;

const COB_RIB1_TILT   = 132;
const COB_RIB1_DIMMER = 209;
const COB_RIB1_STROBO = 0;

const COB_RIB2_TILT   = 119;
const COB_RIB2_DIMMER = 209;
const COB_RIB2_STROBO = 0;

// ── OnStart ───────────────────────────────────────────────────────────────────

function OnStart() {
  mh1Strobo = getChannel(ID_MH1, 'strobo');
  mh1Fecho  = getChannel(ID_MH1, 'fecho_lampada');
  mh1Pan    = getChannel(ID_MH1, 'pan');
  mh1Tilt   = getChannel(ID_MH1, 'tilt');

  mh2ColorWheel = getChannel(ID_MH2, 'color_wheel');
  mh2Strobo     = getChannel(ID_MH2, 'strobo');
  mh2Fecho      = getChannel(ID_MH2, 'fecho_lampada');
  mh2Gobo       = getChannel(ID_MH2, 'gobo_wheel');
  mh2Prism      = getChannel(ID_MH2, 'prism_1');
  mh2PrismRot   = getChannel(ID_MH2, 'prism_rotation');
  mh2Speed      = getChannel(ID_MH2, 'virtual_speed');
  mh2Frost      = getChannel(ID_MH2, 'frost');
  mh2Focus      = getChannel(ID_MH2, 'focus');
  mh2Pan        = getChannel(ID_MH2, 'pan');
  mh2PanFine    = getChannel(ID_MH2, 'pan_fine');
  mh2Tilt       = getChannel(ID_MH2, 'tilt');
  mh2TiltFine   = getChannel(ID_MH2, 'tilt_fine');
  mh2Special    = getChannel(ID_MH2, 'special_random');
  mh2Reset      = getChannel(ID_MH2, 'reset');

  rib1Tilt     = getChannel(ID_RIB1, 'tilt');
  rib1Speed    = getChannel(ID_RIB1, 'speed');
  rib1Dimmer   = getChannel(ID_RIB1, 'dimmer');
  rib1Function = getChannel(ID_RIB1, 'function');
  rib1Strobo   = getChannel(ID_RIB1, 'strobo');
  rib1Leds = [];
  for (let i = 1; i <= 8; i++) rib1Leds.push(getChannel(ID_RIB1, 'led_' + i));

  rib2Tilt     = getChannel(ID_RIB2, 'tilt');
  rib2Speed    = getChannel(ID_RIB2, 'speed');
  rib2Dimmer   = getChannel(ID_RIB2, 'dimmer');
  rib2Function = getChannel(ID_RIB2, 'function');
  rib2Strobo   = getChannel(ID_RIB2, 'strobo');
  rib2Leds = [];
  for (let i = 1; i <= 8; i++) rib2Leds.push(getChannel(ID_RIB2, 'led_' + i));
}

// ── OnExecute — mantém a cobertura fixa a cada frame ─────────────────────────

function OnExecute() {
  mp_ch(mh1Strobo, COB_MH1_STROBO);
  mp_ch(mh1Fecho,  COB_MH1_FECHO);
  mp_ch(mh1Pan,    COB_MH1_PAN);
  mp_ch(mh1Tilt,   COB_MH1_TILT);

  mp_ch(mh2ColorWheel, 0);
  mp_ch(mh2Strobo,     COB_MH2_STROBO);
  mp_ch(mh2Fecho,      COB_MH2_FECHO);
  mp_ch(mh2Gobo,       0);
  mp_ch(mh2Prism,      0);
  mp_ch(mh2PrismRot,   0);
  mp_ch(mh2Speed,      0);
  mp_ch(mh2Frost,      0);
  mp_ch(mh2Focus,      0);
  mp_ch(mh2Pan,        0);
  mp_ch(mh2PanFine,    0);
  mp_ch(mh2Tilt,       COB_MH2_TILT);
  mp_ch(mh2TiltFine,   0);
  mp_ch(mh2Special,    0);
  mp_ch(mh2Reset,      0);

  mp_ch(rib1Tilt,   COB_RIB1_TILT);
  mp_ch(rib1Dimmer, COB_RIB1_DIMMER);
  mp_ch(rib1Strobo, COB_RIB1_STROBO);
  for (let i = 0; i < rib1Leds.length; i++) {
    mp_ch(rib1Leds[i], 255);
  }

  mp_ch(rib2Tilt,   COB_RIB2_TILT);
  mp_ch(rib2Dimmer, COB_RIB2_DIMMER);
  mp_ch(rib2Strobo, COB_RIB2_STROBO);
  for (let i = 0; i < rib2Leds.length; i++) {
    mp_ch(rib2Leds[i], 255);
  }
}

// ── OnTerminate ───────────────────────────────────────────────────────────────

function OnTerminate() {
  mp_ch(mh1Strobo, 0);
  mp_ch(mh1Fecho,  0);
  mp_ch(mh1Pan,    0);
  mp_ch(mh1Tilt,   0);

  mp_ch(mh2ColorWheel, 0);
  mp_ch(mh2Strobo,     0);
  mp_ch(mh2Fecho,      0);
  mp_ch(mh2Gobo,       0);
  mp_ch(mh2Prism,      0);
  mp_ch(mh2PrismRot,   0);
  mp_ch(mh2Speed,      0);
  mp_ch(mh2Frost,      0);
  mp_ch(mh2Focus,      0);
  mp_ch(mh2Pan,        0);
  mp_ch(mh2PanFine,    0);
  mp_ch(mh2Tilt,       0);
  mp_ch(mh2TiltFine,   0);
  mp_ch(mh2Special,    0);
  mp_ch(mh2Reset,      0);

  mp_zeroRibaltaPair(rib1Function, rib2Function, rib1Speed, rib2Speed, rib1Tilt, rib2Tilt, MP_RIB.TILT_LOW);
  mp_ch(rib1Dimmer, 0);
  mp_ch(rib1Strobo, 0);
  for (let i = 0; i < rib1Leds.length; i++) {
    mp_ch(rib1Leds[i], 0);
  }

  mp_ch(rib2Dimmer, 0);
  mp_ch(rib2Strobo, 0);
  for (let i = 0; i < rib2Leds.length; i++) {
    mp_ch(rib2Leds[i], 0);
  }
}
