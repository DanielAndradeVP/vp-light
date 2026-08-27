#!/usr/bin/env bash
# reset-dmx.sh — reinicia a ponte Art-Net -> USB-DMX (OLA) quando o sinal DMX cai
# no meio da operação (luzes não respondem, mas o VP Light continua rodando normal).
#
# Baseado no incidente documentado em:
#   docs/relatorios/2026-07-24-incidente-sem-sinal-artnet-ola.md
#
# Cadeia de sinal: VP Light -> Art-Net UDP :6454 -> OLA (olad) -> USB (SL3000/FTDI) -> DMX512
#
# Uso: bash tools/reset-dmx.sh   (ou o alias/comando "reset-dmx", se configurado)
set -uo pipefail

bold() { printf '\033[1m%s\033[0m\n' "$1"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$1"; }

bold "== reset-dmx: diagnóstico antes de reiniciar =="

PORT_OK_BEFORE=0
if ss -uln 2>/dev/null | grep -q ':6454\b'; then
  ok "Porta Art-Net 6454 já está escutando (OLA ativo)."
  PORT_OK_BEFORE=1
else
  warn "Porta Art-Net 6454 NÃO está escutando — cenário clássico do incidente (olad sem plugin Art-Net no ar)."
fi

USB_OK_BEFORE=0
if [ -e /dev/ttyUSB0 ]; then
  ok "/dev/ttyUSB0 presente (conversor USB-DMX reconhecido)."
  USB_OK_BEFORE=1
else
  warn "/dev/ttyUSB0 AUSENTE — o conversor USB-DMX (SL3000/FTDI) não está religado como porta serial."
  warn "Se o restart do olad abaixo não resolver isso, desconecte e reconecte o cabo USB do SL3000."
fi

bold "== Reiniciando olad =="
sudo systemctl restart olad
sleep 2

bold "== Diagnóstico depois de reiniciar =="

if ss -uln 2>/dev/null | grep -q ':6454\b'; then
  ok "Porta Art-Net 6454 escutando."
else
  fail "Porta Art-Net 6454 continua muda — olad pode não ter subido corretamente."
  fail "Rode: systemctl status olad --no-pager"
fi

if [ -e /dev/ttyUSB0 ]; then
  ok "/dev/ttyUSB0 presente."
  bold "Sinal deve estar de volta. Confira uma fixture no palco."
else
  fail "/dev/ttyUSB0 continua ausente."
  fail "Reiniciar o olad não resolve isso — desconecte e reconecte fisicamente o cabo USB"
  fail "do conversor SL3000/Enttec e rode este script de novo."
fi
