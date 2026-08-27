// cor-mov-azul — CAMADA DE COR dos dois Moving Head Beam (azul).
//
// Este script NÃO move, NÃO acende e NÃO faz estrobo: ele toca UM único canal
// por moving — o color_wheel. A ideia é ligar ele JUNTO com outro script (o que
// faz o movimento), pra tingir de azul os movings que naquele script sairiam
// brancos.
//
// COMO FUNCIONA (compositor, electron/engine/compositor.js)
//   Cada script ativo é uma CAMADA independente, e este script é registrado
//   como camada de OVERRIDE quando ligado pelo botão de função: ele manda nos
//   canais que toca, e só neles. Como aqui só o color_wheel é tocado, todo o
//   resto (pan, tilt, dimmer, strobo, ribalta, parled, fita) continua 100% no
//   comando do outro script — não há disputa.
//
//   O override importa porque a mescla padrão do compositor é HTP (maior
//   vence), e na roda de cor branco = 0: sem ele, qualquer script de base que
//   usasse uma cor com DMX maior que o daqui apagaria este efeito. Ligado por
//   um F-key comum (sem override), este script volta a valer só sobre bases de
//   moving BRANCO.
//
//   ⚠ Cena travada: se a cena ativa (A–V) tiver color_wheel ≠ 0 nos movings, o
//   scene-lock do compositor sobrepõe qualquer script — inclusive este.
//
// DESLIGAR: ao parar o script, os movings voltam pra branco (posição 0).

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

// Os dois beams têm rodas de cor DIFERENTES — por isso o nome lógico é definido
// por fixture. 'blue_light' é o único azul que existe com o mesmo nome nos dois
// (M1 = DMX 60, M2 = DMX 110).
// Outros azuis disponíveis, se quiser trocar o tom:
//   M1: 'blue_medio' (30), 'blue_claro' (90)
//   M2: 'blue_dark' (50)
const COR_MH1 = 'blue_light';
const COR_MH2 = 'blue_light';

function OnStart() {
  // Nada a inicializar — o script é sem estado (cor fixa).
}

function OnExecute() {
  // Reescrito todo frame: o buffer da camada é zerado antes de cada OnExecute,
  // então a cor precisa ser reafirmada pra continuar marcada como "tocada".
  adapter.setColor(MH1, COR_MH1);
  adapter.setColor(MH2, COR_MH2);
}

function OnTerminate() {
  // Volta pra branco. Se o script de movimento ainda estiver rodando, o
  // compositor ignora este flush (o canal continua sendo dele) e o branco vem
  // do próprio script de movimento no frame seguinte.
  adapter.setColor(MH1, 'white');
  adapter.setColor(MH2, 'white');
}
