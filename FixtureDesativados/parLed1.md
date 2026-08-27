# parLed1 — DESATIVADO

## Identidade

| Campo | Valor |
|---|---|
| Nome (show) | `parLed1` |
| ID | `fixture_1780805067518` |
| Fabricante | Teste |
| Modelo | Fixture de teste restaurado |
| Tipo (`fixtureType`) | `par_led` |
| Grupo | `Teste` |
| Universo | 0 |
| Canal inicial (`startChannel`) | 1 |
| Quantidade de canais (`channelCount`) | 8 |
| Faixa DMX | 1–8 |
| `enabled` | `false` |

## Canais (`channels`, índice → alias)

| idx | alias | DMX |
|---:|---|---:|
| 0 | dimmer | 1 |
| 1 | strobo | 2 |
| 2 | (sem alias, `""`) | 3 |
| 3 | (sem alias, `""`) | 4 |
| 4 | red | 5 |
| 5 | green | 6 |
| 6 | blue | 7 |
| 7 | white | 8 |

## Por que está desativado

Fixture de teste de bancada ("casa"), usado durante desenvolvimento fora da igreja. Nota original do show: *"Fixture de teste (casa). Desativar enabled:false antes de ir pra igreja."*

Ocupa exatamente a mesma faixa DMX (1–8) do `ParLed_Deluxe_1`, que é ativo — por isso precisa permanecer desabilitado em produção para não haver ambiguidade de endereçamento; com `enabled:false` o motor ignora este id e `getChannel` retorna `null` para ele.

Existe um script `modo.js` na raiz do projeto que alterna `enabled` entre `parLed1` (dev/bancada) e `ParLed_Deluxe_1` (produção) conforme o ambiente — esse é o único lugar do sistema que ainda manipula este id deliberadamente, como ferramenta de alternância de ambiente, não como equipamento em uso.

## Status

Nenhum script, cena, catálogo de skill ou banco de conhecimento deve referenciar `fixture_1780805067518` / `parLed1` como equipamento ativo. Esta ficha é a única fonte de identidade dele no projeto.
