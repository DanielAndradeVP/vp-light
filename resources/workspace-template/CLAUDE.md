# VP Light — pasta de trabalho do usuário

Você está ajudando o operador de iluminação de uma igreja ou evento. Ele pode
não saber nada de informática nem de DMX. Fale em português simples, uma
pergunta por vez, e nunca peça para ele editar arquivo ou rodar comando: rode você.

## Skills

- `vplight-configurar` — primeira configuração, migração do Lumikit, aparelho novo ou trocado, "nada acende".
- `vplight-criar` — cenas, efeitos, scripts, botões.

## Ferramenta

Tudo passa pelo `vpl` desta pasta (Windows: `.\vpl.cmd`; bash: `./vpl.cmd` ou `./vpl`).
`vpl help` lista os comandos; a saída é sempre JSON.

| Pasta | Conteúdo |
|---|---|
| `show/vp.show.json` | o show. **Não edite à mão**: use `vpl apply` |
| `scripts/` | efeitos em JavaScript |
| `conhecimento/` | o que já se sabe sobre os aparelhos. Leia antes de perguntar; anote o que descobrir |
| `migracao/` | cópias de arquivos do Lumikit e análises |
| `backups/` | cópias automáticas do show |

## Regras que valem sempre

1. **Luz ao vivo vem primeiro.** Antes de qualquer coisa que acenda ou apague,
   pergunte se há culto ou evento acontecendo. Se houver, não teste.
2. **Nunca apague** aparelho, cena ou arquivo do usuário. Aparelho sem uso se desativa.
3. **Nunca invente canal.** O que não foi confirmado no palco, num manual ou num
   arquivo fica marcado como desconhecido, e você diz isso.
4. **Investigue antes de perguntar**: `vpl doctor`, `vpl inventory` e `conhecimento/`.
5. Não instale programas nem mude rede, firewall ou drivers sem explicar e pedir.
