# ParLed_Deluxe_4 — DESATIVADO

## Identidade

| Campo | Valor |
|---|---|
| Nome (show) | `ParLed_Deluxe_4` |
| ID | `fixture_1780805067518_parled_deluxe_4` |
| Fabricante | Genérico |
| Modelo | ParLed Deluxe |
| Tipo (`fixtureType`) | `par_led` |
| Grupo | `ParLed Deluxe` |
| Universo | 0 |
| Canal inicial (`startChannel`) | 25 |
| Quantidade de canais (`channelCount`) | 8 |
| Faixa DMX | 25–32 |
| `enabled` | `false` |

## Canais (`channels`, índice → alias) — Layout A

| idx | alias | DMX |
|---:|---|---:|
| 0 | macro | 25 |
| 1 | color_wheel | 26 |
| 2 | speed | 27 |
| 3 | dimmer | 28 |
| 4 | red | 29 |
| 5 | green | 30 |
| 6 | blue | 31 |
| 7 | (sem alias, `""`) | 32 |

Mesmo layout de canais (Layout A) dos ParLeds `_2`, `_3`, `_8`, `_9`, que continuam ativos.

## Por que está desativado

Nota original do show: *"Desativado (enabled:false). DMX 25-32 reservado — não usar em scripts, cenas nem operação."* Não há indicação de defeito físico documentada além da nota — a faixa DMX 25–32 fica reservada/sem uso enquanto desativado.

## Status

Nenhum script, cena, catálogo de skill ou banco de conhecimento deve referenciar `fixture_1780805067518_parled_deluxe_4` / `ParLed_Deluxe_4` como equipamento ativo. Esta ficha é a única fonte de identidade dele no projeto. Se reativado no show (`enabled:true`), volta a fazer parte do catálogo operacional normal de ParLeds (`.claude/skills/desenvolvedor-dmx/references/catalogo-fixtures.md`) e esta ficha deve ser removida/arquivada.
