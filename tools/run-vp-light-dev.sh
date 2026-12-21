#!/usr/bin/env bash
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Se o VP Light já está aberto, não faz nada: o cleanup abaixo mata a porta
# 5173 e derrubaria a sessão ao vivo.
if pgrep -f "$PROJECT_ROOT/node_modules/electron/dist/electron" >/dev/null 2>&1; then
  exit 0
fi

cleanup() {
  "$PROJECT_ROOT/tools/kill-dev-ports.sh" || true
}

trap cleanup EXIT INT TERM

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
fi

cd "$PROJECT_ROOT"

# Algumas sessões de desenvolvimento definem esta variável para executar o
# Electron como Node.js. O VP Light precisa do runtime completo do Electron.
unset ELECTRON_RUN_AS_NODE

# Ubuntu 24.04+ bloqueia user namespaces via AppArmor. Aberto pelo ícone (fora
# do terminal do VS Code, que herda o perfil AppArmor do VS Code), o Electron
# aborta com "SUID sandbox helper binary ... not configured correctly" e o
# ícone fica só carregando.
export ELECTRON_DISABLE_SANDBOX=1

if command -v olad >/dev/null 2>&1 && ! pgrep -x olad >/dev/null 2>&1; then
  olad --daemon
fi

cleanup
npm run dev
cleanup
