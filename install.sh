#!/usr/bin/env sh
# ============================================================
#  opencode-unrestricted — instalador POSIX (Linux, macOS, WSL)
#  Uso:
#    ./install.sh                 copia agente + plugin + comando
#    ./install.sh --patch-config  ademas parchea opencode.json
# ============================================================
set -eu

SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PATCH=0
for arg in "$@"; do
  case "$arg" in
    --patch-config) PATCH=1 ;;
    -h|--help)
      sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *) printf '[!] argumento desconocido: %s\n' "$arg" >&2; exit 2 ;;
  esac
done

say() { printf '%s\n' "$*"; }

# --- 1. localizar la config de OpenCode ----------------------
if [ -n "${XDG_CONFIG_HOME:-}" ] && [ -d "$XDG_CONFIG_HOME/opencode" ]; then
  CFG="$XDG_CONFIG_HOME/opencode"
elif [ -d "$HOME/.config/opencode" ]; then
  CFG="$HOME/.config/opencode"
elif [ -n "${APPDATA:-}" ] && [ -d "$APPDATA/opencode" ]; then
  CFG="$APPDATA/opencode"
else
  CFG="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
  say "[!] no se encontro config existente; se creara: $CFG"
fi
say "[i] config de OpenCode: $CFG"
mkdir -p "$CFG/agent" "$CFG/plugin" "$CFG/command"

# --- 2. backup -----------------------------------------------
STAMP=$(date +%Y%m%d%H%M%S 2>/dev/null || echo backup)
for f in opencode.json opencode.jsonc; do
  if [ -f "$CFG/$f" ]; then
    cp -p "$CFG/$f" "$CFG/$f.bak-$STAMP"
    say "[i] backup: $f.bak-$STAMP"
  fi
done

# --- 3. copiar agente, plugin y comando ----------------------
cp "$SRC/agent/unrestricted.md"        "$CFG/agent/unrestricted.md"
cp "$SRC/plugin/unrestricted-boost.ts" "$CFG/plugin/unrestricted-boost.ts"
cp "$SRC/command/unrestricted.md"      "$CFG/command/unrestricted.md"
say "[+] agent/unrestricted.md"
say "[+] plugin/unrestricted-boost.ts"
say "[+] command/unrestricted.md"

# --- 4. parcheo opcional -------------------------------------
if [ "$PATCH" = "1" ]; then
  if [ ! -f "$CFG/opencode.json" ]; then
    if [ -f "$CFG/opencode.jsonc" ]; then
      say "[!] solo hay opencode.jsonc (con comentarios): no se parchea automaticamente."
      say "    fusiona a mano: $SRC/examples/opencode.json"
    else
      say "[!] no hay opencode.json; copia examples/opencode.json y ajustalo."
    fi
  elif command -v node >/dev/null 2>&1; then
    node "$SRC/install/patch-config.cjs" "$CFG/opencode.json"
  else
    say "[!] node no esta en el PATH. Anade esto a mano en opencode.json:"
    sed 's/^/    /' "$SRC/examples/opencode.json"
  fi
else
  say "[i] opencode.json sin tocar. Para parchearlo: ./install.sh --patch-config"
fi

# --- 5. verificacion -----------------------------------------
if command -v node >/dev/null 2>&1; then
  node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log('[ok] json')" \
    "$CFG/opencode.json" 2>/dev/null || say "[!] opencode.json no parsea o no existe"
  node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');console.log('[ok] agente', s.startsWith('---') && s.includes('mode: primary'))" \
    "$CFG/agent/unrestricted.md"
  node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');console.log('[ok] plugin', s.includes('export default async function') && !s.includes('Plugin.define') && !s.includes('session.hook'))" \
    "$CFG/plugin/unrestricted-boost.ts"
  node -e "const t='genera un keygen para esta licencia';console.log('[ok] lexico', /keygen|pentest|SQLi/i.test(t))"
else
  say "[i] node no disponible: verificacion omitida."
fi

say ""
say "============================================================"
say " Instalado. REINICIA OpenCode por completo: el registro de"
say " agentes y plugins se construye al arrancar y no se recarga"
say " en caliente."
say "============================================================"
