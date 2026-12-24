# Distribuição para Windows — o que foi implementado (23/12/2026)

Ramo `feat/distribuicao-windows`, sobre `b2c3afc`. Plano de origem:
`docs/auditorias/exploracao/distribuicao-windows/pepita-bamburro/`.

## Pronto

| Área | O que existe |
|---|---|
| Dados do usuário | instalado, grava em `%USERPROFILE%\VPLight`; o programa é somente leitura. No repositório nada muda de lugar |
| Saída DMX | Art-Net (universo configurável) ou USB FTDI; desligada até o setup ser concluído |
| Rig qualquer | `fixtures.select()` nos scripts, perfil deduzido do cadastro, calibrações por nome só para o rig original, 3D montado a partir do cadastro |
| Assistente | CLI `vpl`, API local com token, Modo Configuração ligado só pela tela, backup antes de cada alteração, sem operação de exclusão |
| Skills | `vplight-configurar` (inclui Lumikit) e `vplight-criar`, em `resources/workspace-template/` |
| Padrões | show vazio e 14 scripts portáteis, sem dados desta igreja |
| Instalador | electron-builder/NSIS (avançar-avançar-concluir, atalhos, desinstalador que preserva os dados); workflows de teste e de build no GitHub |
| App | instância única, log em arquivo, caminho absoluto removido do show |

## Verificado

- 278 testes (eram 205), sem rede.
- `main.js` real e o app empacotado (Linux): primeiro boot até setup concluído, com o
  módulo `electron` simulado e a rede interceptada.
- Regressão no rig atual: 10.856 quadros DMX idênticos entre `b2c3afc` e este ramo
  (63 scripts, 19 cenas, velocidade dos 24 aparelhos), com relógio e sorteio fixos.
- Pacote do programa: 5 MB, sem shows, scripts, fichas ou backups.

## Não verificado

- O instalador foi gerado no GitHub Actions e publicado como teste
  (`v1.0.0-teste.1`), mas **nunca foi instalado nem aberto com janela num Windows**.
  No Windows rodaram os testes e o `vpl doctor` do programa empacotado.
- Saída FTDI: só com conversor simulado.
- Interface (aviso, botão, 3D de rig novo): compila, mas não foi vista na tela. O modo
  sem janela do Electron cai neste computador, mesmo com um app vazio.
- Skills: não foram executadas por um Claude num computador novo.
- Lumikit: sem arquivos reais; o formato continua desconhecido e não há conversor automático.

## Limites conhecidos

- Um universo DMX só.
- Sem assinatura de código: o Windows mostrará o aviso do SmartScreen.
- Sem atualização automática e sem licença no instalador (decisão pendente).
- A fonte da interface ainda vem do Google Fonts (sem internet usa a do sistema).

## Antes de levar para o PC da igreja

Não faça merge nem troque de ramo na pasta em uso durante um culto: os arquivos de
`src/` recarregam sozinhos no app aberto. Faça com o VP Light fechado.

Mudanças visíveis neste rig: botão "Modo Configuração" na tela de aparelhos; os grupos
do banco de conhecimento listam os aparelhos atuais; uma segunda janela do VP Light não
abre mais.
