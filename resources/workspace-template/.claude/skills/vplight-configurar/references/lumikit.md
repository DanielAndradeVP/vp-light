# Migrar do Lumikit

O formato dos arquivos do Lumikit **não é documentado**. Trate o que extrair como
pista a confirmar no palco, nunca como verdade.

Fontes, da mais confiável para a menos:

1. **Lista de aparelhos exportada pelo próprio Lumikit** em HTML ou PDF. Peça:
   "No Lumikit, abra a lista de aparelhos e use a opção de exportar para HTML ou PDF.
   Salve na pasta Documentos." Traz nomes e endereços.
2. **Captura do que o Lumikit envia.** Com o VP Light em "configuração pendente"
   (saída desligada) e o Lumikit aberto na mesma máquina ou rede: peça para o
   usuário ligar um aparelho de cada vez no Lumikit e rode
   `vpl capture --seconds 20`. Os canais que mudaram mostram endereço e função.
   Se vier mais de um universo, veja a regra de parada no SKILL.md.
3. **Arquivos `.show` e `.fixture`** com `vpl lumikit inspect`. O resultado diz o
   formato detectado (zip, xml, java-serializado, binário…) e os textos legíveis.
4. **Fotos das telas** do Lumikit (patch e canais de cada aparelho).

Regras:
- Os arquivos originais não são alterados nem movidos.
- Aparelho que está no Lumikit mas não está no palco: cadastre com `"enabled": false`.
- Cenas do Lumikit não são convertidas automaticamente. Anote quais o usuário mais
  usa e ofereça recriá-las com a skill `vplight-criar`, olhando o palco.
- Feche o Lumikit antes de testar com o VP Light: os dois enviam para os mesmos aparelhos.
