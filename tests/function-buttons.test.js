/**
 * function-buttons.test.js — Botões de função do painel esquerdo.
 *
 * O que importa aqui é não descobrir conflito de tecla ao vivo no culto: um
 * atalho que colide com cena/página/blackout rouba o comando na hora errada.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FORBIDDEN_SHORTCUTS,
  FUNCTION_BUTTON_KINDS,
  PANEL_DIGIT_SHORTCUTS,
  findFunctionButtonByShortcut,
  listFunctionButtons,
  validateFunctionButtons,
} from '../src/functionButtons.js';

const require = createRequire(import.meta.url);
const fs = require('fs');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('definições dos botões de função', () => {
  it('não têm id repetido, atalho repetido nem tecla já usada pela mesa', () => {
    expect(validateFunctionButtons()).toEqual([]);
  });

  it('nenhum atalho colide com as teclas reservadas da mesa', () => {
    // Reservadas em src/screens/Main.jsx: cenas (A…V), Q, espaço, +, Escape.
    for (const button of listFunctionButtons()) {
      if (!button.shortcut) continue;
      expect(
        FORBIDDEN_SHORTCUTS.has(button.shortcut.toUpperCase()),
        `atalho "${button.shortcut}" do botão "${button.id}" já é usado pela mesa`
      ).toBe(false);
    }
  });

  it('os dígitos 1–9 pertencem ao painel e não são bloqueados', () => {
    for (const digit of PANEL_DIGIT_SHORTCUTS) {
      expect(FORBIDDEN_SHORTCUTS.has(digit), `dígito ${digit} não deveria estar bloqueado`).toBe(false);
    }
  });

  it('os botões usam os dígitos em sequência, na ordem de exibição', () => {
    const shortcuts = listFunctionButtons().map(button => button.shortcut);
    expect(shortcuts).toEqual(PANEL_DIGIT_SHORTCUTS.slice(0, shortcuts.length));
  });

  it('todo botão do tipo script aponta pra um id registrado na biblioteca do show', () => {
    const show = JSON.parse(fs.readFileSync(path.join(ROOT, 'shows', 'vp.show.json'), 'utf-8'));
    const library = show.scriptLibrary || {};
    for (const button of listFunctionButtons()) {
      if (button.kind !== FUNCTION_BUTTON_KINDS.SCRIPT) continue;
      const entry = library[button.scriptId];
      expect(entry, `script "${button.scriptId}" (botão "${button.id}") não está em scriptLibrary`).toBeTruthy();
      expect(
        fs.existsSync(path.join(ROOT, 'scripts', entry.entry)),
        `arquivo "${entry.entry}" do script "${button.scriptId}" não existe em scripts/`
      ).toBe(true);
    }
  });
});

describe('script de strobo dos movings', () => {
  const MH1 = 'fixture_1780805067518_moving_head_beam_1';
  const MH2 = 'fixture_1780805067518_moving_head_beam_2';

  function strobeAdapters() {
    const show = JSON.parse(fs.readFileSync(path.join(ROOT, 'shows', 'vp.show.json'), 'utf-8'));
    const find = id => show.fixtures.find(f => f.id === id)?.adapters?.strobe;
    return { mh1: find(MH1), mh2: find(MH2) };
  }

  function velocidadeEscolhida() {
    const source = fs.readFileSync(path.join(ROOT, 'scripts', 'strobo-mov.js'), 'utf-8');
    return source.match(/const VELOCIDADE = '([^']+)'/)?.[1];
  }

  it('a velocidade escolhida existe na tabela dos DOIS beams', () => {
    const velocidade = velocidadeEscolhida();
    const { mh1, mh2 } = strobeAdapters();
    expect(velocidade, 'VELOCIDADE não encontrada em scripts/strobo-mov.js').toBeTruthy();
    expect(mh1?.[velocidade], `"${velocidade}" não existe em adapters.strobe do Beam 1`).toBeDefined();
    expect(mh2?.[velocidade], `"${velocidade}" não existe em adapters.strobe do Beam 2`).toBeDefined();
  });

  it('a mesma velocidade lógica resolve o mesmo DMX nos dois beams — strobo sincronizado', () => {
    const velocidade = velocidadeEscolhida();
    const { mh1, mh2 } = strobeAdapters();
    expect(mh1[velocidade]).toBe(mh2[velocidade]);
  });

  it('o strobo extra-rápido usa a maior velocidade cadastrada nos dois beams', () => {
    const source = fs.readFileSync(path.join(ROOT, 'scripts', 'strobo-mov-extra-rapido.js'), 'utf-8');
    const velocidade = source.match(/const VELOCIDADE = '([^']+)'/)?.[1];
    const { mh1, mh2 } = strobeAdapters();
    expect(velocidade).toBe('extra_rapido');
    expect(mh1[velocidade]).toBe(100);
    expect(mh2[velocidade]).toBe(100);
  });

  it('o script toca só o canal de strobo — não escreve DMX cru de cor, pan ou dimmer', () => {
    const source = fs.readFileSync(path.join(ROOT, 'scripts', 'strobo-mov.js'), 'utf-8');
    // A única chamada semântica permitida é setStrobe; qualquer outro setX
    // significaria que o script deixou de ser uma camada só de strobo.
    const chamadas = [...source.matchAll(/adapter\.(set\w+)\(/g)].map(m => m[1]);
    expect([...new Set(chamadas)]).toEqual(['setStrobe']);
  });

  it('a camada de velocidade dos movings toca somente virtual_speed e usa a referência rápida do show', () => {
    const source = fs.readFileSync(path.join(ROOT, 'scripts', 'velocidade-mov-rapida.js'), 'utf-8');
    expect(source).toContain("getChannel(MH1, 'virtual_speed')");
    expect(source).toContain("getChannel(MH2, 'virtual_speed')");
    expect(source.match(/const VELOCIDADE_VIRTUAL = (\d+);/)?.[1]).toBe('65');
    expect(source).not.toMatch(/getChannel\([^,]+, '(?:pan|tilt|dimmer|strobo|color_wheel)'\)/);
  });
});

describe('findFunctionButtonByShortcut', () => {
  it('é case-insensitive', () => {
    const first = listFunctionButtons().find(button => button.shortcut);
    expect(first).toBeTruthy();
    expect(findFunctionButtonByShortcut(first.shortcut.toLowerCase())?.id).toBe(first.id);
    expect(findFunctionButtonByShortcut(first.shortcut.toUpperCase())?.id).toBe(first.id);
  });

  it('devolve null para tecla livre ou entrada vazia', () => {
    expect(findFunctionButtonByShortcut('')).toBeNull();
    expect(findFunctionButtonByShortcut(null)).toBeNull();
    expect(findFunctionButtonByShortcut('F1')).toBeNull();
  });
});

describe('validateFunctionButtons', () => {
  it('acusa colisão com a mesa, id repetido, atalho repetido, scriptId ausente e kind desconhecido', () => {
    const problems = validateFunctionButtons([
      {
        id: 'grupo-invalido',
        buttons: [
          { id: 'a', kind: 'script', scriptId: 'x', label: 'A', shortcut: 'A' },   // A = tecla de cena
          { id: 'a', kind: 'script', scriptId: 'y', label: 'A2', shortcut: 'B' },  // id repetido
          { id: 'c', kind: 'script', label: 'C', shortcut: 'B' },                  // atalho repetido + sem scriptId
          { id: 'd', kind: 'inexistente', label: 'D', shortcut: 'E' },             // kind desconhecido
        ],
      },
    ]);
    const joined = problems.join(' | ');
    expect(joined).toContain('Atalho "A" (botão "a") já é usado pela mesa');
    expect(joined).toContain('Id repetido');
    expect(joined).toContain('está em dois botões');
    expect(joined).toContain('não tem scriptId');
    expect(joined).toContain('kind desconhecido');
  });
});
