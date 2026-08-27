# Incidente — SL3000 conectada (LED verde) mas nenhuma luz física acende (12-08-2026)

> **Status:** RESOLVIDO.
> **Correção aplicada:** `bash tools/reset-dmx.sh` (= `sudo systemctl restart olad`).
> **Impacto:** VP Light rodando normal, SL3000 com LED verde, zero saída DMX física.
> **Causa raiz:** recorrência do incidente de 24-07-2026 — o plugin Art-Net do `olad` falhou
> ao iniciar (não achou interface de rede a tempo) e nunca abriu a porta UDP 6454. A correção
> permanente recomendada naquele relatório (`use_loopback = true`) nunca foi aplicada.

---

## 1. Resumo executivo

Usuário reportou: `npm run dev` rodando normalmente no vp-light, interface SL3000 aparecendo
conectada com LED verde, mas nenhum equipamento físico respondendo no palco. Suspeita inicial:
"programa que fica zumbi" precisando reiniciar.

A suspeita estava certa em espírito, errada no alvo: não é o VP Light (Electron) que fica
zumbi — é o **`olad`** (Open Lighting Architecture daemon), a ponte Art-Net → USB no Linux, cujo
plugin Art-Net não conseguiu abrir a porta 6454 no momento em que subiu. O VP Light nunca parou
de transmitir; simplesmente não havia ninguém escutando do outro lado.

```
VP Light (Electron)  →  Art-Net UDP :6454  →  olad (plugin Art-Net "Failed to find an interface")
                                                        ✗ nunca abriu a porta
                                               olad (plugin FTDI/ftdidmx) → SL3000 → DMX512
                                                        ✓ USB sempre saudável, patched universe 0
```

O lado USB (SL3000/FTDI) nunca foi o problema — por isso o LED verde continuava aceso. A quebra
estava inteiramente dentro do `olad`, entre a entrada Art-Net e a saída USB.

---

## 2. Evidência coletada

| Checagem | Resultado antes da correção |
|---|---|
| `ss -uln \| grep 6454` | nada escutando |
| `systemctl status olad` | `active (running)`, ativo desde 19:33:50 — mas sem plugin Art-Net funcional |
| `journalctl -u olad` no boot do serviço | `plugins/artnet/ArtNetDevice.cpp:98: Failed to find an interface` → `Failed to start ArtNet` (mesmo erro em ShowNet, ESPNet, SandNet, Pathport, E1.31) |
| `ola_dev_info` | **sem** device ArtNet listado; **FT232R USB UART (SL3000), serial A50285BI, patched to universe 0** — USB OK |
| `lsusb` | `0403:6001 FTDI FT232 Serial (UART) IC` presente no barramento |
| `/dev/ttyUSB0` | ausente — **irrelevante neste rig**: `ola-usbserial` está `enabled = false`; o SL3000 é servido pelo plugin `ftdidmx` (libusb direto), que nunca cria nó `ttyUSB*` |
| `ip -4 addr` | `enp0s31f6` com IP válido (`192.168.18.8/24`) no momento do diagnóstico |
| `/etc/ola/ola-artnet.conf` | `use_loopback = false` — mesma configuração do incidente de 24/07, nunca alterada |

---

## 3. Causa raiz

Igual ao incidente de 24-07-2026 (`docs/relatorios/2026-07-24-incidente-sem-sinal-artnet-ola.md`):
o plugin Art-Net do OLA só enumera interfaces de rede **uma vez**, no próprio start do `olad`. Se
o `olad` (re)inicia num instante em que nenhuma interface não-loopback está pronta — reboot antes
do DHCP, ou uma queda breve de link em torno de um suspend/resume — o plugin falha silenciosamente
e a porta 6454 nunca abre, mesmo que a rede fique disponível segundos depois.

Neste caso o `olad` ficou ativo (`active since 19:33:50`) coincidindo com uma falha momentânea de
enumeração; a rede em si estava saudável no momento do diagnóstico. `use_loopback = false` segue
sem a proteção recomendada no relatório anterior, que teria evitado a corrida por completo (o VP
Light já manda Art-Net pro loopback como canal primário).

## 4. Correção aplicada

```bash
bash tools/reset-dmx.sh   # = sudo systemctl restart olad
```

Resultado confirmado após o restart:

- `ss -uln | grep 6454` → porta escutando.
- `ola_dev_info` → `Device: ArtNet [192.168.18.8]`, `port 0, IN ArtNet Universe 0:0:0, patched to universe 0`.
- `ola_dev_info` → `FT232R USB UART (A50285BI)`, `port 1, OUT ..., patched to universe 0`.

Entrada Art-Net e saída USB agora casadas no mesmo universo — cadeia de sinal completa. Como o VP
Light nunca parou de transmitir, o retorno da luz é imediato assim que o `olad` volta a escutar.

## 5. Pendências identificadas (não aplicadas nesta sessão — usuário optou por deixar como está)

1. **Correção permanente ainda não aplicada:** `use_loopback = true` em `/etc/ola/ola-artnet.conf`
   + `sudo systemctl restart olad`. Eliminaria esta classe de falha em todo boot/suspend futuro.
   Já recomendada desde 24-07-2026.
2. **Checagem obsoleta em `tools/reset-dmx.sh` e na documentação (README.md, CLAUDE.md, e o
   relatório de 24-07):** todos verificam `/dev/ttyUSB0` como sinal de saúde do USB. Esse caminho
   não existe mais neste rig — o plugin ativo é `ftdidmx` (libusb direto via `usbfs`), não o
   driver de kernel `ftdi_sio`/serial. O script vai **sempre** imprimir o aviso falso "USB
   ausente, replugue o cabo" mesmo quando tudo está saudável (foi o que aconteceu durante este
   diagnóstico). O sinal de saúde correto do lado USB é o device FTDI aparecer em `ola_dev_info`
   patched na universe certa.

## 6. Checklist rápido para o operador (se sumir o sinal de novo)

1. VP Light (UI) reage normal, mas o palco não? → suspeitar do `olad`, não do app nem do cabo.
2. `ss -uln | grep 6454` — nada escutando → `bash tools/reset-dmx.sh` (ou `sudo systemctl restart olad`).
3. `ola_dev_info` — confirmar `ArtNet [ip]` e `FT232R USB UART ... A50285BI` **ambos** `patched to universe 0`.
4. Ignorar o aviso de `/dev/ttyUSB0` do `reset-dmx.sh` — não é confiável neste rig (ver §5.2).
5. Só suspeitar de cabo/energia física do SL3000 se `ola_dev_info` parar de listar o `FT232R USB UART` (device some da lista, não só o universo).
