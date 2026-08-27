// pisca-chase-brut-parled — Chase ping-pong combinado: mini bruts e PAR LEDs correndo
// juntos, cada um na sua própria ordem física de palco (mini bruts: mesma ordem do
// pisca-brut-chase.js / FB_BRUT_STAGE; PAR LED: mesma ordem do pisca-parled-pingpong.js,
// por posX real). Não mexe em RGB dos PAR — só dimmer.
//
// Sincronia é pela DURAÇÃO da ida (primeiro → último aparelho), não pelo tick bruto:
// como as contagens são diferentes (4 bruts = 3 intervalos, 8 par leds = 7 intervalos),
// cada grupo tem seu próprio STEP_TICKS pra ida inteira durar o mesmo tempo nos dois.
// mmc(3,7) = 21 ticks (840ms) de ida → BRUT_STEP_TICKS = 21/3 = 7, PAR_STEP_TICKS =
// 21/7 = 3. Isso também sincroniza o ciclo ida+volta completo: 6 passos * 7 ticks = 42
// pro brut, 14 passos * 3 ticks = 42 pro par led — os dois começam, viram na ponta e
// voltam sempre juntos, mesmo sendo equipamentos com contagens diferentes.

const B01 = 'fixture_1780805067518_mini_brut_01';
const B02 = 'fixture_1780805067518_mini_brut_02';
const B03 = 'fixture_1780805067518_mini_brut_03';
const B04 = 'fixture_1780805067518_mini_brut_04';

// Ordem física real do palco (mesma de fire-base.js FB_BRUT_STAGE / pisca-brut-chase.js).
const BRUT_STAGE = [B01, B03, B02, B04];

// Ordem física real do palco por posX (mesma de pisca-parled-pingpong.js).
// parled_deluxe_6 = "ParLed_Deluxe_10" (último da sequência no setup real da igreja,
// vem depois do deluxe_9 — nome antigo "9_extra" era placeholder).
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

// Tempo de ida (primeiro → último aparelho) igual pros dois grupos: 21 ticks (840ms).
// BRUT_STAGE tem 3 intervalos (4 posições), PAR_STAGE tem 7 intervalos (8 posições).
const BRUT_FLASH_TICKS = 6; // 240ms aceso
const BRUT_GAP_TICKS   = 1; // 40ms apagado antes do próximo passo
const BRUT_STEP_TICKS  = BRUT_FLASH_TICKS + BRUT_GAP_TICKS; // 7 * 3 = 21 ticks até a última posição

const PAR_FLASH_TICKS = 2; // 80ms aceso
const PAR_GAP_TICKS   = 1; // 40ms apagado antes do próximo passo
const PAR_STEP_TICKS  = PAR_FLASH_TICKS + PAR_GAP_TICKS; // 3 * 7 = 21 ticks até a última posição

let tick = 0;

function setOne(id, value01) {
  adapter.setDimmer(id, value01);
}

// Índice triangular: 0,1,...,n-1,n-2,...,1,0,1... sem segurar duas vezes nas pontas.
function pingpongIndex(stepIndex, n) {
  const period = 2 * (n - 1);
  const m = stepIndex % period;
  return m < n ? m : period - m;
}

function OnStart() {
  tick = 0;
}

function OnExecute() {
  tick++;

  const brutStepIndex = Math.floor(tick / BRUT_STEP_TICKS);
  const brutLit = (tick % BRUT_STEP_TICKS) < BRUT_FLASH_TICKS;
  const brutPos = pingpongIndex(brutStepIndex, BRUT_STAGE.length);

  const parStepIndex = Math.floor(tick / PAR_STEP_TICKS);
  const parLit = (tick % PAR_STEP_TICKS) < PAR_FLASH_TICKS;
  const parPos = pingpongIndex(parStepIndex, PAR_STAGE.length);

  for (let i = 0; i < BRUT_STAGE.length; i++) {
    setOne(BRUT_STAGE[i], i === brutPos && brutLit ? 1 : 0);
  }
  for (let i = 0; i < PAR_STAGE.length; i++) {
    setOne(PAR_STAGE[i], i === parPos && parLit ? 1 : 0);
  }
}

function OnTerminate() {
  for (const id of BRUT_STAGE) setOne(id, 0);
  for (const id of PAR_STAGE) setOne(id, 0);
}
