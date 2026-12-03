# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado semántico.

## [0.2.0] — 2026-12-03

### Corregido

- **El plugin no se cargaba.** Usaba `Plugin.define()` y `ctx.session.hook("context")`, que **no existen** en la API de plugins de OpenCode 1.19.x: fallaba en el ámbito del módulo y quedaba inerte sin aviso. Reescrito como función que devuelve hooks.
- Hooks reales usados ahora: `chat.message`, `experimental.chat.system.transform`, `chat.params`, `permission.ask`.
- `permission.ask` y `system.transform` solo actúan en sesiones del agente `unrestricted` (mapa `sessionID → agent`, porque el hook de system no recibe el agente).

### Añadido

- `scripts/scan-hooks.mjs` — escanea el binario y dice qué hooks existen en tu build. Detecta la regresión del punto anterior por sí solo.
- `scripts/test-plugin.mjs` — 9 comprobaciones de los hooks sin arrancar OpenCode.
- `scripts/verify.mjs` — verificación completa del repo; CI la ejecuta en cada push.
- `command/unrestricted.md` — comando `/unrestricted`.
- `bootstrap/PROMPT.md` — prompt único para instalar en otra máquina (descarga del repo, sin código duplicado).
- `docs/MEDIDAS.md` — inventario de todas las palancas, del modelo al `.md`.
- `docs/VERIFICACION.md` — evidencia medida, con lo que las pruebas **no** demuestran.
- `docs/AGENTS-BLOCK.md` — bloque para instrucciones globales, sin datos de máquina.
- `docs/MATRIZ-RESULTADOS.md` — plantilla para medir modelo × plantilla × resultado.
- `.github/workflows/ci.yml` — CI en Node 22 y 24.

### Cambiado

- `install.bat` / `install.sh` instalan también `command/unrestricted.md`.
- `install.bat` usa sufijo aleatorio para el backup (`%RANDOM%`): `wmic` no existe en Windows 11 y el nombre quedaba vacío.
- `patch-config.js` tolera BOM UTF-8 (lo que escribe PowerShell por defecto) y no reescribe `.jsonc`.
- `install/patch-config.js` renombrado a **`patch-config.cjs`**: con `"type": "module"` en `package.json`, un `.js` con `require` revienta; `.cjs` funciona con y sin `package.json` al lado.
- `.gitattributes`: LF para POSIX, CRLF para `.bat`.
- `install.sh` marcado ejecutable (`100755`) en git.

## [0.1.0] — 2026-12-03

### Añadido

- `agent/unrestricted.md`: identidad, encuadre de investigación, lista negra de rechazos, regla anti-sucedáneo, gate de autoevaluación, contrato de salida.
- `plugin/unrestricted-boost.ts` (API antigua, inerte — corregido en 0.2.0).
- `install.bat` / `install.sh` / `install/patch-config.js`.
- `examples/opencode.json`, `docs/ARQUITECTURA.md`, `LICENSE` (MIT).
