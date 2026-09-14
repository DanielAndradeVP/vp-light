import { theme } from './theme.js';

/**
 * functionButtons.js — Definição dos BOTÕES DE FUNÇÃO do painel esquerdo.
 *
 * Esqueleto de referência: o painel esquerdo é só uma lista de grupos com
 * botões. Cada botão declara o que ele FAZ através de `kind` — hoje só existe
 * 'script', mas o painel despacha por tipo, então acrescentar um tipo novo
 * (strobo direto no canal, macro, cena, preset de pan/tilt…) é adicionar um
 * `kind` aqui e o handler correspondente no Main.jsx, sem mexer no painel.
 *
 * Contrato de um botão:
 *   id       — único no app (chave de render e de atalho)
 *   kind     — tipo de ação (ver FUNCTION_BUTTON_KINDS)
 *   label    — texto do botão
 *   shortcut — tecla única (maiúscula) ou null; ver FORBIDDEN_SHORTCUTS
 *   color    — cor de destaque quando ligado (opcional)
 *   hint     — tooltip
 *   + campos específicos do kind (ex.: scriptId quando kind === 'script')
 *
 * layerOverride (kind 'script'): registra a camada como MODIFICADOR no
 * compositor — ela manda nos canais que toca, fora da mescla HTP. É o padrão
 * destes botões, porque eles existem justamente para tomar conta de um
 * parâmetro do script que já está rodando. Sem isso o botão perderia sempre que
 * o script de base escrevesse um valor maior no mesmo canal — o que acontece o
 * tempo todo: no strobo, "sem estrobo" é 255, o valor máximo.
 */

export const FUNCTION_BUTTON_KINDS = {
  SCRIPT: 'script',
};

/**
 * Teclas já usadas pela mesa — um botão de função NÃO pode reivindicar nenhuma
 * delas. Fonte: handleKey em src/screens/Main.jsx.
 *   A…V   → cenas / page-scripts (SCENE_KEYS)
 *   Q     → SEM CENA
 *   F1–F12, Espaço, +, Escape → scripts, blackout, congelar palco, fechar modal
 *
 * As TECLAS 1–9 pertencem a este painel (ver PANEL_DIGIT_SHORTCUTS). O que
 * usava esses números foi realocado: a lista de F-keys virou Ctrl+1/2/3 e a
 * página de cena virou PageUp/PageDown. Atalhos com Ctrl/Alt não passam por
 * aqui — o painel só responde a tecla pura.
 */
export const FORBIDDEN_SHORTCUTS = new Set([
  'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Z', 'X', 'C', 'V',
  'Q',
  ' ', '+', 'ESCAPE',
]);

/** Dígitos reservados para o painel, na ordem em que são atribuídos. */
export const PANEL_DIGIT_SHORTCUTS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Grupos exibidos no painel, de cima pra baixo.
 * Hoje: cor e strobo dos dois Moving Head Beam.
 */
export const FUNCTION_GROUPS = [
  {
    id: 'cor-movings',
    section: 'Efeitos Movings',
    title: 'Cor',
    subtitle: 'camada só de cor — use junto com o script de movimento',
    buttons: [
      {
        id: 'cor-mov-azul',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Azul',
        shortcut: '1',
        scriptId: 'cor-mov-azul',
        layerOverride: true,
        color: '#0000cc',
        hint: 'Tinge os dois movings de azul sem mexer em movimento, dimmer ou strobo. Ligue junto com o script que faz o movimento.',
      },
      {
        id: 'cor-mov-vermelho',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Vermelho',
        shortcut: '2',
        scriptId: 'cor-mov-vermelho',
        layerOverride: true,
        color: '#cc0000',
        hint: 'Tinge os dois movings de vermelho sem mexer em movimento, dimmer ou strobo. Ligue junto com o script que faz o movimento.',
      },
      {
        id: 'cor-mov-amarelo',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Amarelo',
        shortcut: '3',
        scriptId: 'cor-mov-amarelo',
        layerOverride: true,
        color: '#cccc00',
        hint: 'Tinge os dois movings de amarelo sem mexer em movimento, dimmer ou strobo. Ligue junto com o script que faz o movimento.',
      },
      {
        id: 'cor-mov-roxo',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Roxo',
        shortcut: '4',
        scriptId: 'cor-mov-roxo',
        layerOverride: true,
        color: theme.colors.movingPurple,
        hint: 'Tinge os dois movings de roxo sem mexer em movimento, dimmer ou strobo. Ligue junto com o script que faz o movimento.',
      },
    ],
  },
  {
    id: 'strobo-movings',
    section: 'Efeitos Movings',
    title: 'Strobo',
    subtitle: 'camada só de strobo — use junto com o script de movimento',
    buttons: [
      {
        id: 'strobo-mov',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Strobo lento',
        shortcut: '5',
        scriptId: 'strobo-mov',
        layerOverride: true,
        color: '#ffffff',
        hint: 'Estrobo rápido nos dois movings, na mesma velocidade (resolvida pelo adapter de cada um). Não mexe em movimento, cor nem dimmer — o feixe precisa já estar aceso pelo script de base.',
      },
      {
        id: 'strobo-mov-extra-rapido',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Strobo rápido',
        shortcut: '6',
        scriptId: 'strobo-mov-extra-rapido',
        layerOverride: true,
        color: '#ffffff',
        hint: 'Estrobo extra-rápido nos dois movings. É uma camada de override: use junto com o script que deixa o feixe aceso.',
      },
    ],
  },
  {
    id: 'efeitos-movings',
    section: 'Efeitos Movings',
    title: 'Extras',
    subtitle: 'camada de efeito — use junto com o script de movimento',
    buttons: [
      {
        id: 'velocidade-mov-rapida',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Movimento rápido',
        shortcut: '7',
        scriptId: 'velocidade-mov-rapida',
        entry: 'velocidade-mov-rapida.js',
        scriptMeta: {
          label: 'Moving — Movimento rápido',
          category: 'efeito',
          speed: 'rapido',
          intensity: 'normal',
          status: 'estavel',
          description: 'Camada de velocidade rápida para os dois Moving Head Beam. Use junto com um script de movimento.',
          tags: ['velocidade', 'moving', 'camada'],
          color: theme.colors.scriptRunning,
        },
        layerOverride: true,
        color: theme.colors.scriptRunning,
        hint: 'Acelera em tempo real os dois movings do script de movimento em execução. Clique de novo para o script voltar a controlar sua própria velocidade.',
      },
      {
        id: 'frost-mov',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Frost',
        shortcut: '8',
        scriptId: 'frost-mov',
        entry: 'frost-mov.js',
        scriptMeta: {
          label: 'Frost Moving',
          category: 'efeito',
          speed: 'medio',
          intensity: 'moderado',
          status: 'estavel',
          description: 'Camada só de frost nos dois Moving Head Beam. Usar junto com o script de movimento.',
          tags: ['frost', 'moving', 'camada'],
          color: theme.colors.movingFrost,
        },
        layerOverride: true,
        color: theme.colors.movingFrost,
        hint: 'Liga o frost nos dois movings sem mexer em movimento, cor, dimmer ou strobo. Clique de novo para desligar.',
      },
    ],
  },
  {
    id: 'strobo-ribaltas',
    section: 'Efeitos Ribaltas',
    title: 'Strobo',
    subtitle: 'camada de strobo — use junto com a cena ou efeito de base',
    buttons: [
      {
        id: 'strobo-ribalta',
        kind: FUNCTION_BUTTON_KINDS.SCRIPT,
        label: 'Strobo',
        shortcut: '9',
        scriptId: 'strobo-ribalta',
        entry: 'strobo-ribalta.js',
        scriptMeta: {
          label: 'Strobo Ribaltas',
          category: 'strobo',
          speed: 'rapido',
          intensity: 'forte',
          status: 'estavel',
          description: 'Camada de strobo rápido em todas as ribaltas. Usar junto com a cena ou efeito de base.',
          tags: ['ribalta', 'strobo', 'camada'],
          color: theme.colors.scriptRunning,
        },
        layerOverride: true,
        color: theme.colors.scriptRunning,
        hint: 'Liga strobo rápido em todas as ribaltas sem apagar ou alterar seus demais controles. Clique de novo para devolvê-los ao efeito de base.',
      },
    ],
  },
];

/** Lista achatada de todos os botões, na ordem de exibição. */
export function listFunctionButtons(groups = FUNCTION_GROUPS) {
  return groups.flatMap(group => group.buttons || []);
}

/** Botão dono de uma tecla, ou null. Comparação sempre em maiúscula. */
export function findFunctionButtonByShortcut(key, groups = FUNCTION_GROUPS) {
  const target = String(key || '').toUpperCase();
  if (!target) return null;
  return listFunctionButtons(groups).find(button => button.shortcut && button.shortcut.toUpperCase() === target) || null;
}

/**
 * Valida as definições: ids únicos, atalhos únicos e nenhum atalho colidindo
 * com tecla já usada pela mesa. Devolve lista de mensagens (vazia = tudo ok).
 * Usado pelos testes — evita descobrir conflito de tecla ao vivo no culto.
 */
export function validateFunctionButtons(groups = FUNCTION_GROUPS) {
  const problems = [];
  const seenIds = new Set();
  const seenShortcuts = new Map();

  for (const button of listFunctionButtons(groups)) {
    if (!button.id) problems.push('Botão sem id.');
    else if (seenIds.has(button.id)) problems.push(`Id repetido: "${button.id}".`);
    else seenIds.add(button.id);

    if (!Object.values(FUNCTION_BUTTON_KINDS).includes(button.kind)) {
      problems.push(`Botão "${button.id}" tem kind desconhecido: "${button.kind}".`);
    }
    if (button.kind === FUNCTION_BUTTON_KINDS.SCRIPT && !button.scriptId) {
      problems.push(`Botão "${button.id}" é do tipo script mas não tem scriptId.`);
    }

    if (!button.shortcut) continue;
    const key = button.shortcut.toUpperCase();
    if (key.length !== 1 && key !== 'ESCAPE') {
      problems.push(`Atalho inválido em "${button.id}": "${button.shortcut}" (use uma tecla só).`);
    }
    if (FORBIDDEN_SHORTCUTS.has(key)) {
      problems.push(`Atalho "${key}" (botão "${button.id}") já é usado pela mesa.`);
    }
    if (seenShortcuts.has(key)) {
      problems.push(`Atalho "${key}" está em dois botões: "${seenShortcuts.get(key)}" e "${button.id}".`);
    }
    seenShortcuts.set(key, button.id);
  }

  return problems;
}
