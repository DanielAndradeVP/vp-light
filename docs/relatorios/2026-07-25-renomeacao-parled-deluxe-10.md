# Relatório — renomeação ParLed_Deluxe_9_extra → ParLed_Deluxe_10

## Pedido original

O fixture identificado como "ParLed Deluxe 9 extra" estava com nome errado; o nome
correto é "ParLed Deluxe 10". Pedido: auditar o sistema inteiro, corrigir o nome em
todo lugar onde ele aparece, e ajustar os scripts que dependiam da ordem física
antiga.

## Fixture identificado

| Campo | Valor |
|---|---|
| ID interno (DMX) | `fixture_1780805067518_parled_deluxe_6` |
| Nome antigo | `ParLed_Deluxe_9_extra` |
| Nome corrigido | `ParLed_Deluxe_10` |
| startChannel | 74 |
| posX (show.json) | 280 |
| fixtureType | `par_led` (layout A: dimmer, strobo, macro, macro_speed, red, green, blue, white) |

O campo `note` da própria fixture já confirmava a identidade real antes de qualquer
correção:

> "Este parled e o ultimo da sequencia do setup da igreja, preciso atualizar os
> equipamentos ativos no setup e colocar os nomes e numero nas ordens corretas"

Ou seja: é o **último** aparelho da sequência física da igreja — o nome "9 extra" era
um placeholder, nunca foi de fato o 10º.

**Decisão de escopo:** só o campo `name` (cosmético/identidade) foi alterado. O ID
técnico `..._parled_deluxe_6` foi mantido — é referenciado por todo o sistema
(scripts, resolução de canal, etc.) e trocar isso seria um risco de quebra muito
maior do que o problema original, sem necessidade.

## Onde o nome antigo foi corrigido

Busca (`grep -rniI "9_extra|9 extra"`) no repositório inteiro encontrou e corrigiu
**11 arquivos**:

- `shows/vp.show.json` (fonte ativa do show)
- `shows/vp.show_backup.json`
- `shows/vp.show.json.bak_offset_20260616_044419`
- `shows/arquivo_migracao_lumikit.json`
- `docs/auditorias/exploracao/v2-atual/05-07-2026-auditoria-completa-vp-light-v2.md`
- `docs/auditorias/exploracao/v2-atual/00-pepita-bamburro/05-07-2026-auditoria-fixtures.md`
- `docs/auditorias/exploracao/adapter-fixtures/19-07-2026-auditoria-completa-adapter-capabilities-fixtures.md`
- `docs/auditorias/exploracao/auditoria-completa-pre-evento/00-pepita-bamburro/24-07-2026-auditoria-viewer3d.md`
- `docs/auditorias/exploracao/auditoria-completa-pre-evento/00-pepita-bamburro/24-07-2026-auditoria-adapters-fixtures-calibracao.md`
- `docs/relatorios/relatorio-parled-vplight.md`
- `docs/relatorios/19-07-2026-implementacao-adapter-semantico-fixtures.md`

Confirmado por nova busca no repo inteiro: zero ocorrências restantes de
"9_extra"/"9 extra" fora de comentários explicativos que citam o nome antigo de
propósito (para dar contexto da mudança).

**Nota sobre histórico:** os arquivos em `docs/auditorias/**` são registros datados
por convenção do projeto — normalmente eu não reescreveria achados históricos, isso
apaga o rastro do que foi encontrado naquela data. Perguntei antes de mexer; você
pediu explicitamente para corrigir sem exceção, então os 5 arquivos de auditoria
também foram atualizados.

## Achado colateral: backup já corrompido

`shows/vp.show.json.bak_offset_20260616_044419` já estava com JSON inválido (string
não fechada perto da linha 891, texto "Página") **antes** da minha edição — confirmei
comparando com a versão do git anterior à minha mudança. Não fui eu que quebrei;
já vinha corrompido desde antes. Só troquei o texto da linha certa (`ParLed_Deluxe_9_extra`
→ `ParLed_Deluxe_10`); não tentei consertar o resto do arquivo (é um backup antigo,
fora do escopo do pedido).

## Scripts corrigidos (ordem física errada)

Dois scripts de chase/ping-pong tinham `parled_deluxe_6` posicionado **antes** do
`parled_deluxe_9` no array de ordem física — errado, já que ele é o último da fila
(10º), não o penúltimo:

- `scripts/pisca-parled-pingpong.js`
- `scripts/pisca-chase-brut-parled.js`

Ordem corrigida para `..., parled_deluxe_4, parled_deluxe_9, parled_deluxe_6 (ParLed_Deluxe_10)`.
Comentário adicionado em cada um explicando o motivo. Sintaxe validada com `node --check`
nos dois.

## Pendências / itens fora do escopo desta correção

- **`posX: 280`** da fixture no show.json continua igual ao do `parled_deluxe_4` —
  fisicamente ele deveria estar mais à direita (é o último da fila, `posX` maior
  que o do `parled_deluxe_9`, que é 360). Não mexi nisso porque não foi pedido e
  afeta o posicionamento no preview 3D — é uma correção de calibração/geometria,
  separada da correção de nome.
- **Risco de autosave:** o app estava rodando (e autosalvando `shows/vp.show.json`)
  durante essa correção. Conferi depois e o nome `ParLed_Deluxe_10` está persistido
  corretamente no arquivo atual — mas como o app mantém estado em memória, o mais
  seguro pra garantir que não volte pro nome antigo é confirmar/renomear também
  pelo Painel de Fixtures do próprio app.
