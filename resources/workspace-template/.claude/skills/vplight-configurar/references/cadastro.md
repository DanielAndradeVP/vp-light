# Formato do ops.json

```json
{ "ops": [
  { "op": "fixture.add", "fixture": {
      "name": "PAR Esquerda 1",
      "fixtureType": "par_led",
      "manufacturer": "", "model": "",
      "startChannel": 1,
      "channels": ["dimmer", "red", "green", "blue", "white", "strobo"],
      "group": "frente",
      "posX": 0, "posY": 0,
      "source": "inferido: manual do fabricante"
  } },
  { "op": "fixture.update", "id": "PAR Esquerda 1", "patch": { "startChannel": 9 } },
  { "op": "fixture.disable", "id": "PAR antigo" }
] }
```

`vpl apply` é tudo-ou-nada, recusa canais sobrepostos entre aparelhos ativos e faz
backup antes. Não existe operação de apagar.

## fixtureType
`par_led`, `moving_head_beam`, `moving_head`, `ribalta`, `mini_brut`, `fita_led`.

## channels
Um item por canal do aparelho, **na ordem do manual**, a partir de `startChannel`.
Canal sem função conhecida: `"nao_usado"` (um nome por posição, nunca pule).

| Nome | Função |
|---|---|
| `dimmer` | intensidade geral |
| `red` `green` `blue` `white` | cor por mistura |
| `color_wheel` | roda ou macro de cores |
| `strobo` | strobo/shutter |
| `fecho_lampada` | abre a lâmpada/feixe (o VP Light envia 255 ao iniciar) |
| `pan` `pan_fine` `tilt` `tilt_fine` | movimento |
| `speed` | velocidade do movimento |
| `gobo` `prism` `prism_rotation` `focus` `frost` | efeitos de feixe |

## adapters (tabelas de valores)
Só para o que foi visto no palco ou está no manual:

```json
"adapters": {
  "color":  { "white": 0, "red": 10, "blue": 60 },
  "strobe": { "aberto": 255, "lento": 40, "medio": 60, "rapido": 80 },
  "gobo":   { "circulo": 10 },
  "prism":  { "ligado": 150 },
  "frost":  { "ligado": 255 }
}
```

Use estes nomes de cor, para os efeitos prontos funcionarem: `white`, `red`,
`orange`, `yellow`, `green`, `cyan`, `blue`, `purple`, `magenta`, `pink`, `amber`.

## Posição
`posX` cresce da esquerda para a direita (visto da plateia), de 40 em 40: 0, 40, 80…
É o que define "lado esquerdo/direito" nos efeitos e o desenho no 3D.
