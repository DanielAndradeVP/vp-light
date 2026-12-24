---
name: vplight-criar
description: Cria cenas, efeitos e botões no VP Light a partir de um pedido em linguagem comum ("cena de abertura azul com movimentos suaves", "efeito animado para o louvor", "coloca na tecla S").
---

# Criar cenas e efeitos

Funciona com **qualquer** conjunto de aparelhos: descubra o que existe, não presuma.

1. `vpl inventory` e `conhecimento/aparelhos.md`. Sem aparelhos cadastrados, use
   primeiro a skill `vplight-configurar`.
2. Traduza o pedido. Só pergunte o que mudaria o resultado (ex.: "em qual tecla?"
   se as óbvias estiverem ocupadas). Faltou um tipo de aparelho (pediram movimento
   e não há moving head): diga e proponha o mais próximo.
3. Escolha o formato:
   - **Cena** (parada): tecla A S D F G H J K L Z X C V, nas páginas 1 a 10.
   - **Efeito** (se mexe): script em `scripts/`, tecla F1 a F12.
4. Crie, **valide**, registre.

## Cena

```json
{ "ops": [ { "op": "scene.set", "page": 1, "key": "S", "name": "Abertura azul", "color": "#0033aa",
  "looks": [
    { "select": { "type": "par" }, "color": "blue", "dimmer": 0.7 },
    { "select": { "type": "moving" }, "color": "blue", "dimmer": 1, "panTilt": { "pan": 128, "tilt": 110 } }
  ] } ] }
```

`vpl apply cena.json --dry-run`, confira os avisos, depois `vpl apply cena.json`.
Tecla ocupada: pergunte antes de usar `"replace": true`.

## Efeito

Escreva `scripts/nome-do-efeito.js` seguindo [references/api-scripts.md](references/api-scripts.md).

`vpl script validate nome-do-efeito.js` — só registre com `"valid": true`; leia os
avisos e corrija os que mudam o que o público vê.

```json
{ "ops": [ { "op": "script.register", "entry": "nome-do-efeito.js", "label": "Nome no botão",
  "color": "#0033aa", "page": 1, "key": "F6" } ] }
```

## Entrega
Diga em uma frase o que criou e qual tecla apertar. Sugira testar no Playground 3D
(tecla Enter) antes de soltar no palco. Se o usuário quiser ajuste, edite o mesmo
script — o VP Light recarrega sozinho.
