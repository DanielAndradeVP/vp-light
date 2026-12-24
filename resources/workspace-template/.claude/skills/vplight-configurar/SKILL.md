---
name: vplight-configurar
description: Configura o VP Light num computador novo ou quando o equipamento muda. Use para "configure meu sistema de luz", migrar do Lumikit, cadastrar/trocar aparelho, escolher a saída DMX, ou quando nenhuma luz responde.
---

# Configurar o VP Light

Objetivo: todos os aparelhos que existem no palco cadastrados, endereçados e
**confirmados pelo usuário**, e a saída DMX funcionando. Só então o setup é concluído.

Você executa; o usuário só responde o que vê e clica no que você pedir.

## Etapas

### 1. Situação atual (sem perguntar nada)
`vpl doctor`, `vpl inventory`, leia `conhecimento/`. Se `conhecimento/pendencias.json`
existir, continue de onde parou em vez de recomeçar.

### 2. Marque o início
`vpl setup set em-andamento`

### 3. Ache o Lumikit
`vpl lumikit find`. Para cada arquivo que pareça show ou aparelho:
`vpl lumikit inspect "<caminho>"` (copia para `migracao/originais`, nunca altera o original).
Siga [references/lumikit.md](references/lumikit.md).

Sem Lumikit ou sem arquivos legíveis: siga direto para o passo 4.

### 4. Levante o palco com o usuário
Perguntas curtas, uma por vez, só o que os arquivos não responderam:
- "Que aparelhos de luz você tem no palco? Pode mandar foto da etiqueta ou do manual."
- "No visor de cada aparelho aparece um número de endereço. Qual é?" (ensine onde olhar)
- "O visor mostra um modo, tipo 8CH ou 16CH? Qual?"
- "Da plateia, qual fica mais à esquerda?"

Manual ou foto do fabricante valem mais que suposição. Modelo conhecido sem
manual em mãos = canais **inferidos** até o teste.

### 5. Saída DMX
Siga [references/saida-dmx.md](references/saida-dmx.md).

### 6. Cadastre
Monte um `ops.json` (formato em [references/cadastro.md](references/cadastro.md)),
confira com `vpl apply ops.json --dry-run`, mostre ao usuário um resumo em
português e só então `vpl apply ops.json`.

### 7. Teste no palco
Peça: "Tem culto ou evento agora? Se não, clique em **Ligar Modo Configuração** no topo do VP Light."
Para cada aparelho, teste o mínimo que confirma o mapa:
- intensidade + uma cor: `vpl probe <canal> 255 <canal> 255 --hold 15`
- pergunte: "O que acendeu? Qual aparelho e de que cor?"
- moving head: confirme pan, tilt e 2–3 posições da roda de cor.

Resposta diferente do esperado: corrija o cadastro (`fixture.update`) e teste de novo.
`vpl blackout` apaga tudo.

### 8. Registre e encerre
Escreva `conhecimento/aparelhos.md`: por aparelho, modelo, endereço, canais e o
estado de cada informação — **confirmado** (visto no palco), **inferido** (manual
ou arquivo, não testado) ou **desconhecido**. Escreva `migracao/relatorio.md`
com o que veio do Lumikit e o que não veio.

Pendências vão para `conhecimento/pendencias.json` (lista de frases).
- Sobrou pendência essencial (endereço, canal de intensidade/cor, saída):
  `vpl setup set em-andamento --pending conhecimento/pendencias.json` e diga o que falta.
- Tudo confirmado: `vpl setup set concluido --pending conhecimento/pendencias.json` (com `[]`).

Peça para sair do Modo Configuração.

## Pare e explique se
- O show antigo usa mais de um universo DMX: o VP Light envia só um. Diga quais
  aparelhos ficariam de fora e deixe o setup pendente.
- Nada acende em nenhum teste: não saia mudando o cadastro; volte à saída DMX.
