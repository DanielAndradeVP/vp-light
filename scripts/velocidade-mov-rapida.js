// velocidade-mov-rapida — CAMADA DE VELOCIDADE dos dois Moving Head Beam.
//
// Use junto com qualquer script que faça pan/tilt. A camada só reescreve o
// virtual_speed; pan, tilt, cor, dimmer e strobo continuam sendo controlados
// pelo script de base. Ela é registrada como override, portanto vence o valor
// que o script de base escreve a cada frame enquanto estiver ligada.

const MH1 = 'fixture_1780805067518_moving_head_beam_1';
const MH2 = 'fixture_1780805067518_moving_head_beam_2';

// No interpolador, 0 = imediato e 255 = mais lento. 65 é a referência rápida
// já usada pelos efeitos de movimento do show, sem transformar a troca de
// posição em salto seco.
const VELOCIDADE_VIRTUAL = 65;

let mh1Speed;
let mh2Speed;

function ch(channel, value) {
  if (channel !== null && channel !== undefined) SetChannel(channel, value);
}

function OnStart() {
  mh1Speed = getChannel(MH1, 'virtual_speed');
  mh2Speed = getChannel(MH2, 'virtual_speed');
}

function OnExecute() {
  // O compositor limpa o buffer antes de cada frame; reafirmar aqui mantém a
  // sobreposição ativa em tempo real enquanto o script de base continua rodando.
  ch(mh1Speed, VELOCIDADE_VIRTUAL);
  ch(mh2Speed, VELOCIDADE_VIRTUAL);
}

function OnTerminate() {
  // Se não houver script de base, devolve o interpolador ao comportamento
  // padrão imediato. Se houver, a máscara dele evita este flush e ele retoma
  // seu próprio valor no frame seguinte.
  ch(mh1Speed, 0);
  ch(mh2Speed, 0);
}
