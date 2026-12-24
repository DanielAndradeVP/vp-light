# API dos scripts de efeito

```js
let quadro = 0;
function OnStart()     { quadro = 0; }          // ao ligar o botão
function OnExecute()   { quadro++; /* luz */ }  // 25 vezes por segundo (40 ms)
function OnTerminate() { /* ao desligar */ }
```

Cada quadro começa vazio: reescreva tudo que deve ficar aceso. Sem `require`,
`setTimeout` ou `Date`; conte quadros. Cada chamada tem no máximo 30 ms.

**Nunca escreva IDs nem números de canal.** Selecione pelo que o aparelho é.

## Selecionar aparelhos

`fixtures.select({ type, group, tag, channel, side })` → lista de IDs, da esquerda
para a direita, só aparelhos ativos.
- `type`: um `fixtureType` ou atalho `moving`, `par`, `brut`, `fita`; aceita lista.
- `side`: `'left'`, `'right'`, `'center'`.
- `channel`: exige que o aparelho tenha o canal (ex.: `'white'`).

`fixtures.info(id)` → `{ id, name, type, group, tags, x, y, channels, colors }`.

## Comandar

Todas retornam `{ ok, ... }`; `ok: false` significa que o aparelho não tem o recurso.

| Função | Valor |
|---|---|
| `adapter.setDimmer(id, v)` | 0 a 1 |
| `adapter.setColor(id, nome)` | `'blue'`, `'red'`… |
| `adapter.setPanTilt(id, { pan, tilt })` | 0 a 255 |
| `adapter.setMovementSpeed(id, v)` | 0 (rápido) a 1 (lento) |
| `adapter.setStrobe(id, nome)` | `'lento'`, `'medio'`, `'rapido'`, `'aberto'` |
| `adapter.setPrism(id, nome)` | `'ligado'`, `'desligado'` |
| `adapter.setPrismRotation(id, nome)` | `'lento'`, `'medio'`, `'rapido'` |
| `adapter.setGobo(id, nome)` | nome cadastrado |
| `adapter.setFocus(id, nome)` | nome cadastrado |
| `adapter.setFrost(id, nome)` | `'ligado'`, `'desligado'` |
| `adapter.getCapabilities(id)` | o que o aparelho sabe fazer |
| `adapter.resolve(id, canal, tabela, nome)` | valor de uma tabela própria do aparelho |

Baixo nível, só para canal sem função acima:
`getChannel(id, 'nome_do_canal')` → número ou `null`; `SetChannel(canal, 0..255)`.

## Cuidados
- PAR só com RGB não tem `dimmer`: a intensidade é a própria cor. `setColor`
  devolve `{ channels, values }`; multiplique com `SetChannel` (veja `respiracao-azul.js`).
- Movimento: poucos graus e devagar parece melhor que rápido; comece perto de 128.
- Moving head com lâmpada precisa de `strobo` em `'aberto'` ou `fecho_lampada` para aparecer.
- Strobo forte incomoda e pode desencadear crises em pessoas fotossensíveis: use
  só quando pedirem.

Os scripts em `scripts/` são bons exemplos.
