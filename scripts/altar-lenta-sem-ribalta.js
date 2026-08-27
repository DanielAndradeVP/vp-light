// altar-lenta-sem-ribalta — Igual altar-lenta.js (MHs apontados em direção ao
// altar com deriva de pan bem sutil e lenta; fita em fade lento), mas SEM a
// ribalta — só moving heads + fita. Clima sóbrio/contemplativo.
// Perfil LENTO (trecho calmo da música) — sem strobo, fecho/dimmer aberto contínuo.
// Standalone (não usa mov-preset.js) — constantes físicas copiadas do briefing.
const MH1  = 'fixture_1780805067518_moving_head_beam_1';
const MH2  = 'fixture_1780805067518_moving_head_beam_2';
const FITA = 'fixture_1780805067518_fita_led';

const MP_M1 = { PAN_C: 84, PAN_L: 42, PAN_R: 120, TILT_F: 36, TILT_A: 78, TILT_L: 35, TILT_MID: 110, TILT_FLOOR: 144 };
const MP_M2 = { PAN_C: 84, PAN_R: 44, PAN_L: 50, TILT_F: 32, TILT_A: 72, TILT_L: 26, TILT_MID: 100, TILT_FLOOR: 125 };

const MH_SPEED_FRAC = 0.85; // lento
const PAN_DRIFT_AMPLITUDE = 6; // sutil
const PAN_DRIFT_PERIOD = 500; // ~20s

const FITA_MIN = 40;
const FITA_MAX = 200;
const FITA_PERIOD = 560;

let tick = 0;
let mh1Strobo, mh2Strobo, fita;

function ch(c, v) {
  if (c !== null && c !== undefined) SetChannel(c, Math.max(0, Math.min(255, Math.round(v))));
}

function lerp(a, b, t) { return a + (b - a) * t; }
function wave01(t, period) { return (Math.sin((2 * Math.PI * t) / period) + 1) / 2; }

function OnStart() {
  tick = 0;

  mh1Strobo = getChannel(MH1, 'strobo');
  mh2Strobo = getChannel(MH2, 'strobo');

  fita = getChannel(FITA, 'dimmer');
}

function OnExecute() {
  tick++;

  adapter.setColor(MH1, 'red');
  adapter.setColor(MH2, 'red');
  adapter.setDimmer(MH1, 1);
  adapter.setDimmer(MH2, 1);
  adapter.setMovementSpeed(MH1, MH_SPEED_FRAC);
  adapter.setMovementSpeed(MH2, MH_SPEED_FRAC);

  // Deriva de pan bem sutil em torno do centro; tilt fixo apontando pro altar.
  const drift = (wave01(tick, PAN_DRIFT_PERIOD) - 0.5) * 2 * PAN_DRIFT_AMPLITUDE;
  adapter.setPanTilt(MH1, { pan: MP_M1.PAN_C + drift, tilt: MP_M1.TILT_A });
  adapter.setPanTilt(MH2, { pan: MP_M2.PAN_C + drift, tilt: MP_M2.TILT_A });

  // Shutter aberto contínuo — sem estrobo (perfil lento).
  ch(mh1Strobo, 255);
  ch(mh2Strobo, 255);

  // Fita — fade lento.
  ch(fita, lerp(FITA_MIN, FITA_MAX, wave01(tick, FITA_PERIOD)));
}

function OnTerminate() {
  adapter.setDimmer(MH1, 0);
  adapter.setDimmer(MH2, 0);
  adapter.setMovementSpeed(MH1, 0);
  adapter.setMovementSpeed(MH2, 0);
  adapter.setPanTilt(MH1, { pan: MP_M1.PAN_C, tilt: MP_M1.TILT_MID });
  adapter.setPanTilt(MH2, { pan: MP_M2.PAN_C, tilt: MP_M2.TILT_MID });

  ch(mh1Strobo, 0);
  ch(mh2Strobo, 0);

  ch(fita, 0);
}
