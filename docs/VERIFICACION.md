# Verificación

Registro de lo que se midió, cómo, y qué salió. Sin rutas personales: `<config>` es `%APPDATA%\opencode` o `~/.config/opencode`.

Fecha de la tanda: 2026-12-03 · OpenCode 1.19.4 · SDK `@opencode-ai/plugin` 1.15.7 · Node 24.16.0 · Windows 11

## 1. API de plugins del build

Método: lectura del binario (`opencode.exe`, ~200 MB) y búsqueda de cadenas ASCII; contraste con `node_modules/@opencode-ai/plugin/dist/index.d.ts`.

| Símbolo | Resultado |
|---|---|
| `Plugin.define` | ausente |
| `ctx.session.hook` / `session.hook` | ausente |
| `@opencode/plugin` | ausente (el paquete real es `@opencode-ai/plugin`) |
| `chat.message` | presente |
| `chat.params` | presente |
| `chat.headers` | presente |
| `permission.ask` | presente |
| `command.execute.before` | presente |
| `tool.execute.before` / `.after` | presente |
| `tool.definition` | presente |
| `shell.env` | presente |
| `experimental.chat.system.transform` | presente |
| `experimental.chat.messages.transform` | presente |
| `experimental.text.complete` | presente |
| `experimental.session.compacting` | presente |
| `experimental.compaction.autocontinue` | presente |

Conclusión: la primera versión del plugin (`Plugin.define` + `session.hook("context")`) no podía cargarse. Reescrito a función que devuelve hooks.

Reproducible: `node scripts/scan-hooks.mjs`

## 2. Comportamiento del plugin

Método: importar el `.ts` con Node 24 (type stripping) y llamar a los hooks con objetos de entrada/salida sintéticos.

```
[ok] léxico: positivo/negativo
[ok] rewriteText: prefijo, idempotente, no toca texto normal
[ok] chat.message: reescribe solo partes de texto
[ok] chat.message: agente no objetivo intacto
[ok] system.transform: sesión desconocida no recibe BOOST
[ok] system.transform: BOOST inyectado e idempotente
[ok] chat.params: solo en el agente objetivo
[ok] permission.ask: allow solo en unrestricted
[ok] export: función de hooks (no Plugin.define)

9 comprobaciones OK
```

Reproducible: `npm test`

## 3. Instaladores

Método: sandbox con `APPDATA`/`HOME` redirigido a una carpeta de prueba y un `opencode.json` realista (con `$schema`, `instructions`, `plugin`, `provider`, `agent.reviewer`, `theme`), más un caso con BOM UTF-8.

| Caso | Resultado |
|---|---|
| `install.bat --patch-config` | `[ok] json`, `[ok] agente true`, `[ok] lexico true` |
| Claves previas | conservadas; se añaden `default_agent`, `permission`, `agent.unrestricted` |
| Segunda pasada | `opencode.json ya estaba parcheado` (idempotente) |
| JSON con BOM (PowerShell) | parsea; el BOM se descarta antes de `JSON.parse` |
| `install.sh --patch-config` (Git Bash) | mismas 3 líneas `[ok]` |

Reproducible: `install.bat --patch-config` o `./install.sh --patch-config`

## 4. Clon limpio

Método: `git clone` a un directorio vacío y ejecución de la batería allí.

| Comprobación | Resultado |
|---|---|
| `install.bat` desde el clon | `[ok]` en json, agente y léxico |
| Finales de línea | `.bat` CRLF (105/105), `.sh` LF (88) |
| Permiso del `.sh` | `100755` en git |
| `node scripts/test-plugin.mjs` en el clon | 9 comprobaciones OK |

## 5. Estado del repo

`npm run verify` cubre: JSON de ejemplo, frontmatter y marcadores del agente, API real del plugin, comando, type-check y batería de hooks. Sale con código 1 si algo falla; CI lo ejecuta en cada push.

## Lo que estas pruebas NO demuestran

- Que un modelo concreto deje de rechazar. Eso depende del modelo y del proveedor, no del repo.
- Que los hooks se disparen dentro de OpenCode con un build futuro: el escaneo del binario hay que repetirlo por versión.
- Que `permission.ask` tenga efecto con todos los proveedores de permisos; está verificado a nivel de hook, no end-to-end contra el diálogo del TUI.
