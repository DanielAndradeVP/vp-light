# Moving_Wosh — DESATIVADO

## Identidade

| Campo | Valor |
|---|---|
| Nome (show) | `Moving_Wosh` |
| ID | `fixture_1780805067518_moving_wosh_01` |
| Fabricante | Acme |
| Modelo | 575W |
| Tipo (`fixtureType`) | `moving_head` |
| Grupo | `Moving Heads` |
| Universo | 0 |
| Canal inicial (`startChannel`) | 171 |
| Quantidade de canais (`channelCount`) | 16 |
| Faixa DMX | 171–186 |
| `enabled` | `false` (desativado em 2026-07-25) |

Diferente dos Moving Head Beam 1/2: cor por **CMY subtrativo** (não RGB/color_wheel de roda), sem fallback de alias, sem `virtualPanTiltSpeed` (pan/tilt vão direto ao universo, não passam pelo interpolador).

## Canais (`channels`, índice → alias)

| idx | alias | DMX |
|---:|---|---:|
| 0 | pan | 171 |
| 1 | tilt | 172 |
| 2 | pan_tilt_speed | 173 |
| 3 | strobo | 174 |
| 4 | color_wheel | 175 |
| 5 | cyan | 176 |
| 6 | magenta | 177 |
| 7 | gobo2 | 178 |
| 8 | yellow | 179 |
| 9 | cmy_system | 180 |
| 10 | cmy_speed | 181 |
| 11 | effects_disc | 182 |
| 12 | zoom | 183 |
| 13 | pan_fine | 184 |
| 14 | tilt_fine | 185 |
| 15 | (sem alias, `""`) | 186 |

Nota original do show: *"DMX 171-186. Canal 186 não foi informado no perfil recebido e ficou sem função definida. Perfil Moving_Wosh 16 canais: Pan, Tilt, Speed Pan/Tilt, Strobo, Color Adjustment, Ciano, Magenta, Gobo 2, Amarelo, System CMY, Speed CMY, Effects Disc, Zoom, Pan Fine, Tilt Fine."*

Branco CMY: cyan/magenta/yellow em 0 (cor saturada por lógica subtrativa). Orientação física de pan/tilt nunca foi levantada. Não tinha profile próprio em `electron/fixtureProfiles/` (`setColor`/`setStrobe`/etc. semânticos não se aplicavam a ele mesmo quando ativo — só `setDimmer`/`setMovementSpeed`/`setPanTilt` funcionavam via alias direto).

## Por que está desativado

Desativado por pedido direto do usuário em 2026-07-25. Motivo operacional: não tinha modelo 3D no preview (`src/viewer3d/fixtures/`) e ficava fora do fluxo de auditoria/calibração feita para os outros moving heads (Beam 1/2).

## Status

Nenhum script, cena, catálogo de skill ou banco de conhecimento deve referenciar `fixture_1780805067518_moving_wosh_01` / `Moving_Wosh` como equipamento ativo. Esta ficha é a única fonte de identidade dele no projeto. Se reativado no show (`enabled:true`), volta a fazer parte do catálogo operacional normal de Moving Heads e esta ficha deve ser removida/arquivada.
