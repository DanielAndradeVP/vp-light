# Incidente — Iluminação sem saída DMX no vp-light (23-08-2026)

> **Status:** RESOLVIDO durante a operação.
> **Impacto:** o vp-light funcionava e a interface USB era reconhecida, mas os
> equipamentos não recebiam luz corretamente.
> **Causa raiz:** o OLA estava usando o driver serial **StageProfi** para uma
> interface FTDI compatível com **Enttec Open DMX** (SL3000). O protocolo enviado
> ao USB era incompatível com a interface.

## 1. Cadeia correta do sistema

```text
vp-light (Electron)
  → Art-Net UDP :6454
  → OLA (olad)
  → driver FTDI USB DMX
  → SL3000 / Enttec Open DMX
  → DMX512
  → equipamentos
```

## 2. Diagnóstico

Durante a investigação, foram confirmados os seguintes pontos:

- O engine do vp-light estava ativo e transmitindo Art-Net pela interface
  `192.168.18.8`.
- O OLA recebia o universo 0 com valores DMX não-zero.
- O USB era reconhecido como `FTDI FT232R USB UART`, serial `A50285BI`, em
  `/dev/ttyUSB0`.
- O dispositivo estava sendo carregado pelo plugin `StageProfi`, configuração
  inadequada para este conversor.
- Os plugins `Serial USB` e `Enttec Open DMX` antigo também estavam ativos ou
  configurados e entravam em conflito pelo mesmo dispositivo.
- Antes da correção, não havia uma porta FTDI DMX funcional encaminhando o
  universo recebido ao hardware.

## 3. Causa raiz

O problema não estava no patch de fixtures nem na geração do universo pelo
vp-light. O OLA identificava `/dev/ttyUSB0`, mas o plugin ativo tratava a
interface como StageProfi. Esse driver não é o protocolo de saída correto para
o conversor FT232 usado pela SL3000.

Como consequência, o Art-Net chegava ao OLA, mas a transmissão física DMX não
era produzida no formato esperado pela interface.

## 4. Solução aplicada

Foi feita a reconfiguração do OLA em tempo de execução, sem alterar o código do
vp-light:

1. Desativado o plugin `StageProfi`.
2. Desativado o plugin genérico `Serial USB` para eliminar disputa pelo USB.
3. Desativado o plugin `Enttec Open DMX` antigo, que apontava para o dispositivo
   inexistente `/dev/dmx0`.
4. Ativado o plugin `FTDI USB DMX`, compatível com FT232/Enttec Open DMX.
5. Confirmado o dispositivo `FT232R USB UART`, serial `A50285BI`.
6. Refeito o patch da entrada Art-Net para o universo 0.
7. Refeito o patch da porta de saída FTDI para o universo 0:

```text
ArtNet device 2, input port 0 → universe 0
FTDI device 11, output port 1 → universe 0
```

As configurações dos plugins foram gravadas pelo próprio OLA e permanecem
válidas para as próximas inicializações do daemon.

## 5. Validação

Após a correção, o OLA reportou:

```text
FTDI USB DMX: Enabled=True, Active=True
FT232R USB UART (A50285BI), port 1 OUT, patched to universe 0
```

Também foi feita leitura do universo 0, que apresentou canais ativos, e um teste
sequencial dos quatro Mini Bruts, um por vez, em intensidade 255:

| Equipamento | Canal DMX |
|---|---:|
| Mini_Brut_01 | 400 |
| Mini_Brut_03 | 401 |
| Mini_Brut_02 | 402 |
| Mini_Brut_04 | 410 |

Os scripts do vp-light já referenciam os quatro canais, inclusive o Brut 04 no
canal 410. Se esse último não acender no teste físico, o problema remanescente
é externo ao software: endereço do dimmer, cabo/saída DMX ou alimentação do
quarto equipamento.

## 6. Resultado final

O caminho software → Art-Net → OLA → FTDI → SL3000 → DMX512 ficou restabelecido
com o driver correto. Nenhum arquivo de código do vp-light foi alterado nesta
correção; a mudança foi exclusivamente na configuração operacional do OLA.

## 7. Persistência após desligar o computador

Foi conferido o estado que ficará válido no próximo boot:

- `FTDI USB DMX` permanece habilitado e persistido.
- `StageProfi`, `Serial USB` e o driver Enttec antigo permanecem desabilitados.
- O patch Art-Net → universo 0 e FTDI → universo 0 está salvo em
  `/home/vp-light/.ola/ola-port.conf`.
- O serviço `olad` está habilitado para iniciar junto com o sistema.
- O plugin Art-Net está configurado com loopback habilitado no perfil do usuário,
  permitindo receber o sinal local do vp-light mesmo antes de qualquer tráfego
  externo.

Assim, a causa específica deste incidente — driver serial incorreto — não deve
se repetir ao desligar o PC e abrir o vp-light novamente. O ciclo completo de
desligamento e boot ainda não foi executado durante esta sessão; a validação
rápida após o próximo boot é:

```bash
ola_dev_info
```

O resultado esperado é `FT232R USB UART ... patched to universe 0`.

## 8. Checklist para uma próxima falha

```bash
ola_plugin_state --plugin-id 13
ola_dev_info
```

O resultado esperado é `FTDI USB DMX: Active: True` e a porta FT232 com
`patched to universe 0`. O driver `StageProfi`, o `Serial USB` e o Enttec Open
DMX baseado em `/dev/dmx0` devem permanecer desativados.
