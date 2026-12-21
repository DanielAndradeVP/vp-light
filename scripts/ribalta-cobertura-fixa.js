// ribalta-cobertura-fixa — somente as ribaltas da cobertura fixa.
// Posiciona as duas ribaltas apagadas e só acende quando já chegaram ao
// ponto fixo usado por mov-rib-cobertura.js.

const ID_RIB1 = 'fixture_1780805067518_ribalta_1';
const ID_RIB2 = 'fixture_1780805067518_ribalta_2';

const RIB1_TILT = 132;
const RIB2_TILT = 119;
const RIB_SPEED = 190;
const RIB_DIMMER = 209;
// 255 = shutter aberto contínuo; evita qualquer piscada/estrobo.
const RIB_STROBO = 255;

// O motor parte apagado e recebe tempo suficiente para alcançar o alvo.
// 190 = movimento lento; 90 ticks = aproximadamente 3,6 s a 25 fps.
const POSITIONING_TICKS = 90;

let tick = 0;
let r1Tilt, r1Speed, r1Function, r1Dimmer, r1Strobo, r1Leds = [];
let r2Tilt, r2Speed, r2Function, r2Dimmer, r2Strobo, r2Leds = [];

function ch(channel, value) {
  if (channel !== null && channel !== undefined) {
    SetChannel(channel, Math.max(0, Math.min(255, Math.round(value))));
  }
}

function setLeds(channels, value) {
  for (const channel of channels) ch(channel, value);
}

function setLight(on) {
  const level = on ? 255 : 0;
  ch(r1Dimmer, on ? RIB_DIMMER : 0);
  ch(r2Dimmer, on ? RIB_DIMMER : 0);
  ch(r1Strobo, on ? RIB_STROBO : 0);
  ch(r2Strobo, on ? RIB_STROBO : 0);
  setLeds(r1Leds, level);
  setLeds(r2Leds, level);
}

function OnStart() {
  tick = 0;

  r1Tilt = getChannel(ID_RIB1, 'tilt');
  r1Speed = getChannel(ID_RIB1, 'speed');
  r1Function = getChannel(ID_RIB1, 'function');
  r1Dimmer = getChannel(ID_RIB1, 'dimmer');
  r1Strobo = getChannel(ID_RIB1, 'strobo');
  r1Leds = [];
  for (let i = 1; i <= 8; i++) r1Leds.push(getChannel(ID_RIB1, 'led_' + i));

  r2Tilt = getChannel(ID_RIB2, 'tilt');
  r2Speed = getChannel(ID_RIB2, 'speed');
  r2Function = getChannel(ID_RIB2, 'function');
  r2Dimmer = getChannel(ID_RIB2, 'dimmer');
  r2Strobo = getChannel(ID_RIB2, 'strobo');
  r2Leds = [];
  for (let i = 1; i <= 8; i++) r2Leds.push(getChannel(ID_RIB2, 'led_' + i));
}

function OnExecute() {
  tick++;

  // Ordem importante: função, velocidade e alvo de tilt antes da luz.
  ch(r1Function, 0);
  ch(r2Function, 0);
  ch(r1Speed, RIB_SPEED);
  ch(r2Speed, RIB_SPEED);
  ch(r1Tilt, RIB1_TILT);
  ch(r2Tilt, RIB2_TILT);

  // A luz só entra depois que o interpolador teve tempo de chegar ao alvo.
  setLight(tick > POSITIONING_TICKS);
}

function OnTerminate() {
  setLight(false);
  ch(r1Function, 0);
  ch(r2Function, 0);
  ch(r1Speed, 0);
  ch(r2Speed, 0);
  ch(r1Tilt, 100);
  ch(r2Tilt, 100);
}
