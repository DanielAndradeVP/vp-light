# Sua pasta de trabalho do VP Light

Aqui ficam o seu show, os seus scripts e as anotações sobre os seus aparelhos.
Desinstalar ou atualizar o VP Light não apaga esta pasta.

## Como configurar com o assistente

1. Instale o Claude Code (precisa de conta paga no Claude). No PowerShell:

       irm https://claude.ai/install.ps1 | iex

2. Abra o VP Light. No topo aparece o aviso "Configuração pendente".
3. No PowerShell, entre nesta pasta e abra o assistente:

       cd $HOME\VPLight
       claude

4. Escreva: **configure meu sistema de luz**

O assistente procura o que você já tem (inclusive o Lumikit), faz perguntas
simples sobre o que está no palco e testa os aparelhos com você. Quando ele
pedir, clique em **Ligar Modo Configuração** no topo do VP Light.

## Depois de configurado

Peça o que quiser ver, do seu jeito:

- "Crie uma cena de abertura com movimentos suaves e tons azuis."
- "Faça um efeito de louvor animado nos PARs."
- "Coloque essa cena na tecla S."

## Importante

- Não use o Modo Configuração durante um culto ou evento: os testes apagam as luzes.
- Feche o Lumikit antes de usar o VP Light: os dois disputam os mesmos aparelhos.
- A pasta `backups` guarda cópias do show antes de cada alteração do assistente.
