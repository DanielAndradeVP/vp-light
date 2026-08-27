// strobo-mov — CAMADA DE STROBO dos dois Moving Head Beam.
//
// Este script NÃO move, NÃO acende e NÃO muda cor: ele toca UM único canal por
// moving — o strobo. A ideia é ligar ele JUNTO com outro script (o que faz o
// movimento), pra colocar estrobo nos movings sem mexer em mais nada.
//
// SINCRONISMO
//   A velocidade é pedida pelo NOME lógico via adapter.setStrobe, não por valor
//   DMX cru. O adapter resolve o número certo na tabela de cada fixture
//   (shows/vp.show.json > adapters.strobe), então os dois recebem a MESMA
//   velocidade mesmo que um dia as tabelas divirjam — que é exatamente o erro
//   que aconteceria escrevendo SetChannel(124, x) e SetChannel(204, x) na mão.
//   Hoje as duas tabelas coincidem: lento 40 · medio 60 · rapido 80 ·
//   extra_rapido 100.
//
// CAMADA DE OVERRIDE
//   Esta camada é registrada como override no compositor (electron/engine/
//   compositor.js). Sem isso o botão não funcionaria: a mescla padrão é HTP
//   (maior vence) e o valor de repouso do strobo é 255 = "shutter aberto, sem
//   estrobo" — ou seja, o MÁXIMO. Os 18 scripts que seguram 255 ganhariam
//   sempre de qualquer velocidade de estrobo (40–100). Como override, o valor
//   daqui manda no canal enquanto o botão estiver ligado.
//
// PRÉ-REQUISITO: o feixe precisa estar aceso. Este script não abre fecho nem
// dimmer de propósito — quem faz isso é o script de movimento que está rodando.
// Ligado sozinho, sem base, não aparece nada.
//
// DESLIGAR: ao parar, o shutter volta pra aberto (255) e o movimento continua.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

// Velocidades disponíveis na tabela dos dois beams:
//   'lento' (40) · 'medio' (60) · 'rapido' (80) · 'extra_rapido' (100)
// 'rapido' é o estrobo de pico, que é o uso deste botão. Pra mudar, troque só
// esta linha — o adapter resolve o DMX de cada fixture sozinho.
const VELOCIDADE = 'rapido';

// Shutter aberto sem estrobo. Não existe nome lógico pra "aberto" na tabela
// strobe (ela só tem velocidades), então este é o único valor cru do script.
const SHUTTER_ABERTO = 255;

let mh1Strobo, mh2Strobo;

function ch(c, v) {
  if (c !== null && c !== undefined) SetChannel(c, Math.max(0, Math.min(255, Math.round(v))));
}

function OnStart() {
  mh1Strobo = getChannel(MH1, 'strobo');
  mh2Strobo = getChannel(MH2, 'strobo');
}

function OnExecute() {
  // Reescrito todo frame: o buffer da camada é zerado antes de cada OnExecute,
  // então o valor precisa ser reafirmado pra continuar marcado como "tocado".
  adapter.setStrobe(MH1, VELOCIDADE);
  adapter.setStrobe(MH2, VELOCIDADE);
}

function OnTerminate() {
  // Volta pro shutter aberto. Se o script de movimento ainda estiver rodando, o
  // compositor ignora este flush (o canal continua sendo dele) e o 255 vem do
  // próprio script de movimento no frame seguinte.
  ch(mh1Strobo, SHUTTER_ABERTO);
  ch(mh2Strobo, SHUTTER_ABERTO);
}
