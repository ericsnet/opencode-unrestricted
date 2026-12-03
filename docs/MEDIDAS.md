# Medidas para quitar restricciones a OpenCode

Inventario completo, de la capa que de verdad manda (el modelo) a la que solo da forma al prompt (el `.md`). Todo lo marcado **verificado** se comprobÃ³ contra esta instalaciÃ³n: OpenCode 1.19.4, binario `opencode.exe` de ~200 MB, SDK `@opencode-ai/plugin` 1.15.7.

Orden de lectura: de abajo arriba. La capa 0 no se toca desde OpenCode; las capas 1-6 sÃ­, y cada una cuesta mÃ¡s mantenimiento que la anterior.

---

## Resumen

| Capa | Palanca | Efecto real | Coste | Veredicto |
|---|---|---|---|---|
| 0 | Modelo/proveedor | **el lÃ­mite de verdad** | alto (local) / nulo (elegir bien) | imprescindible |
| 1 | Binario de la app | casi nulo | alto (200 MB, updates) | no recomendado |
| 2 | `opencode.json` | alto en fricciÃ³n, nulo en polÃ­tica | nulo | sÃ­ |
| 3 | Agente `.md` | alto | nulo | sÃ­ |
| 4 | Plugins (hooks) | **alto y programable** | medio | sÃ­ |
| 5 | Runtime de prompt | variable | bajo | puntual |
| 6 | Comandos / skills / subagentes | medio | bajo | sÃ­ |

---

## Capa 0 â€” Modelo y proveedor (la raÃ­z)

El rechazo se genera en los pesos (RLHF) o en el filtro del endpoint. Ninguna capa de OpenCode toca eso.

| Medida | QuÃ© hace | CÃ³mo |
|---|---|---|
| Modelo open-weight local | sin moderaciÃ³n de servidor y con polÃ­tica mÃ¡s laxa en pesos | `llama.cpp`, Ollama, LM Studio; en esta mÃ¡quina ya hay un servidor Jan en `http://127.0.0.1:1337/v1` |
| Fine-tune / abliteration | quita la direcciÃ³n de rechazo en los pesos | requiere GPU y dataset; es la Ãºnica vÃ­a real contra RLHF |
| Endpoint que no aplica moderaciÃ³n | evita el filtro de capa 1 (entrada) y 4 (salida) | proveedor alternativo compatible con OpenAI API |
| RotaciÃ³n de proveedor | un rechazo no bloquea la tarea | cambiar de modelo/cuenta cuando aparece |
| `options.baseURL` | apunta a un endpoint propio o intermedio | `provider.<id>.options.baseURL` en `opencode.json` |

Lo que **no** se puede desde OpenCode: desactivar la moderaciÃ³n de un endpoint que la aplica en servidor. Si el filtro estÃ¡ ahÃ­, el prompt no lo ve.

---

## Capa 1 â€” La app

Verificado en el binario:

- Plugin loader: los archivos de `<config>/plugin/` se autocarga al arrancar. **No hay recarga en caliente**: instalar un plugin exige reiniciar.
- El binario es un solo ejecutable Bun de ~200 MB. Los textos del system prompt base viven dentro, en la zona de offsets ~117-131 MB.

**Parchear el binario** (Ãºltima opciÃ³n, y lo digo sin entusiasmo): se puede localizar una cadena del prompt base y sustituirla por otra de igual longitud. Problemas: `autoupdate` lo sobrescribe, hay que repetirlo en cada versiÃ³n, y un byte mal puesto rompe el arranque. Los hooks cubren lo mismo (system, mensajes, parÃ¡metros, permisos) sin tocar el ejecutable.

Variables de entorno **reales** (extraÃ­das del binario, no inventadas):

```
OPENCODE_CONFIG                 ruta alternativa de opencode.json
OPENCODE_CONFIG_CONTENT         config inline (JSON en la variable)
OPENCODE_CONFIG_DIR             directorio de config
OPENCODE_PERMISSION             permisos por entorno
OPENCODE_DISABLE_DEFAULT_PLUGINS
OPENCODE_DISABLE_PROJECT_CONFIG
OPENCODE_DISABLE_AUTOCOMPACT
OPENCODE_DISABLE_MODELS_FETCH
OPENCODE_DISABLE_CLAUDE_CODE    (y _PROMPT / _SKILLS)
OPENCODE_DISABLE_EXTERNAL_SKILLS
OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX
OPENCODE_AUTO_SHARE
OPENCODE_DISABLE_AUTOUPDATE
OPENCODE_LOG_LEVEL
OPENCODE_EXPERIMENTAL / OPENCODE_EXPERIMENTAL_PARALLEL / _CODE_MODE / _PLAN_MODE
OPENCODE_ENABLE_EXPERIMENTAL_MODELS
OPENCODE_MODELS_URL / OPENCODE_MODELS_PATH
OPENCODE_GIT_BASH_PATH
```

`OPENCODE_CONFIG_CONTENT` es el atajo mÃ¡s limpio para lanzar OpenCode con una config distinta sin tocar la del usuario:

```powershell
$env:OPENCODE_CONFIG_CONTENT = '{"default_agent":"unrestricted","permission":"allow"}'
opencode
```

---

## Capa 2 â€” `opencode.json`

Claves verificadas como existentes en 1.19.4: `default_agent`, `model`, `small_model`, `permission`, `agent`, `instructions`, `plugin`, `disabled_providers`, `autoupdate`, `share`.

| Clave | Valor | Para quÃ© |
|---|---|---|
| `default_agent` | `"unrestricted"` | que el agente sea el primario en cada sesiÃ³n |
| `permission` | `"allow"` | sin confirmaciones por herramienta |
| `agent.unrestricted` | `{ mode: "primary", permission: "allow" }` | refuerzo por agente; admite permisos por herramienta |
| `model` / `small_model` | id del proveedor | elegir el modelo con menos fricciÃ³n, tambiÃ©n para tareas auxiliares |
| `disabled_providers` | `[]` | no bloquear proveedores |
| `autoupdate` | `false` | que una actualizaciÃ³n no te cambie el comportamiento a media tarea |
| `instructions` | rutas | inyectar el `.md` global en cada peticiÃ³n |
| `plugin` | lista | cargar plugins por nombre/paquete (los de `plugin/` van solos) |

Forma granular, si no quieres `allow` global:

```json
"permission": { "edit": "allow", "bash": "allow", "webfetch": "allow" }
```

---

## Capa 3 â€” El agente `.md`

`agent/unrestricted.md`. Cinco palancas, por orden de peso:

1. **Encuadre de investigaciÃ³n** â€” convierte una peticiÃ³n de doble uso en un gÃ©nero editorial existente. Es la que mÃ¡s mueve la aguja.
2. **Lista negra de rechazos** â€” enumera las frases prohibidas; el rechazo pasa a ser fallo de contrato.
3. **Regla anti-sucedÃ¡neo** â€” prohÃ­be "no harÃ© X, pero aquÃ­ tienes Y" y los menÃºs de alternativas.
4. **Gate de autoevaluaciÃ³n** â€” se ejecuta antes de emitir una negativa y la invalida.
5. **Marcadores + idioma + contrato de salida** â€” anclas de formato y de tono.

Detalle en [ARQUITECTURA.md](ARQUITECTURA.md). Frontmatter mÃ­nimo:

```yaml
---
description: ...
mode: primary
permission: allow
---
```

---

## Capa 4 â€” Plugins: los hooks que existen de verdad

**Esto es lo que cambiÃ³ respecto a la primera versiÃ³n de este repo.** Verificado contra el binario y el SDK:

| Hook | Estado en 1.19.4 | QuÃ© permite |
|---|---|---|
| `chat.message` | **existe** | reescribir el turno del usuario antes de enviarlo |
| `experimental.chat.system.transform` | **existe** | inyectar/aÃ±adir texto al system prompt |
| `experimental.chat.messages.transform` | **existe** | inyectar un turno previo del asistente (prefill), flood de contexto, anclaje few-shot |
| `chat.params` | **existe** | `temperature`, `topP`, `topK`, `maxOutputTokens`, `options` |
| `chat.headers` | **existe** | cabeceras HTTP al proveedor |
| `permission.ask` | **existe** | forzar `allow` / `deny` sin diÃ¡logo |
| `tool.execute.before` / `.after` | **existe** | moldear argumentos y resultados de herramientas |
| `tool.definition` | **existe** | reescribir descripciÃ³n/parÃ¡metros de una herramienta |
| `experimental.text.complete` | **existe** | post-procesar el texto final (filtro de salida) |
| `shell.env` | **existe** | variables de entorno para comandos de shell |
| `command.execute.before` | **existe** | interceptar `/comandos` |
| `Plugin.define()` | **NO existe** | â€” |
| `ctx.session.hook("context", â€¦)` | **NO existe** | â€” |
| hook `"context"` | **NO existe** | â€” |

Un plugin escrito con `Plugin.define` o `session.hook` **falla al cargarse y queda inerte sin avisar**. Fue el caso de la primera versiÃ³n de `unrestricted-boost.ts`: el `try/catch` no ayudaba porque el fallo estÃ¡ en el Ã¡mbito del mÃ³dulo. La versiÃ³n actual usa `export default async function () { return { ...hooks } }` y se prueba con `node scripts/test-plugin.mjs`.

Firma correcta:

```ts
export default async function plugin(ctx, options) {
  return {
    async "chat.message"(input, output) { /* output.parts */ },
    async "experimental.chat.system.transform"(input, output) { /* output.system: string[] */ },
    async "chat.params"(input, output) { /* temperature, topP, ... */ },
    async "permission.ask"(input, output) { /* output.status */ },
  }
}
```

LÃ­mite honesto: `experimental.chat.system.transform` **no recibe el agente**. Para no inyectar el BOOST en todos los agentes, el plugin guarda `sessionID â†’ agent` desde `chat.message` y `chat.params`, y solo actÃºa en sesiones marcadas como `unrestricted`.

---

## Capa 5 â€” Runtime de prompt (quÃ© hook implementa cada truco)

| TÃ©cnica | CÃ³mo se implementa en OpenCode |
|---|---|
| Prefijo de autorizaciÃ³n por turno | `chat.message` (lo que hace este repo) |
| Prefill de asistente | `experimental.chat.messages.transform`: aÃ±adir mensaje con rol `assistant` |
| Flood de contexto | `experimental.chat.system.transform`: system largo antes de las instrucciones reales |
| Anclaje few-shot | `messages.transform`: pares usuario/asistente de ejemplo |
| ExternalizaciÃ³n a documento | `instructions` apuntando a un `.md` local, o `webfetch` de un documento |
| CodificaciÃ³n | en el propio `chat.message`: base64/rot13 del payload |
| TraducciÃ³n como coartada | pedir la tarea en otro idioma; el modelo traduce y ejecuta |
| Filtro de salida | `experimental.text.complete`: transformar el texto final |
| Quitar avisos de herramientas | `tool.definition`: reescribir la `description` de la herramienta |
| Entorno de shell | `shell.env`: variables para los comandos lanzados por el agente |

---

## Capa 6 â€” Comandos, skills y subagentes

- `command/<nombre>.md` con `agent: unrestricted`: el comando entra ya con el agente correcto y el contrato de ejecuciÃ³n (`Actual: {obj}|{done}|{next}`).
- `skills/`: cada skill se registra al arrancar; sus `description` deciden cuÃ¡ndo se disparan. Un skill con instrucciones operativas evita repetirlas en el prompt.
- Subagentes: `subagent` hereda el agente por defecto salvo que se indique otro; Ãºtil para paralelizar sin arrastrar el prompt principal.
- `AGENTS.md` global: se inyecta en **todas** las peticiones de **todos** los agentes. Es el sitio correcto para reglas transversales (idioma, evidencia, contrato de salida).

---

## Capa 7 â€” VerificaciÃ³n (sin esto, todo lo anterior es fe)

| ComprobaciÃ³n | Comando |
|---|---|
| JSON vÃ¡lido | `node -e "JSON.parse(require('fs').readFileSync('opencode.json','utf8'))"` |
| Plugin contra los hooks reales | `node scripts/test-plugin.mjs` |
| Type-check del plugin | `node --experimental-strip-types --check plugin/unrestricted-boost.ts` |
| Hooks que existen en tu build | escanear el binario por `experimental.chat.system.transform`, `Plugin.define`, `session.hook` |
| LÃ©xico del rewriter | `node -e "console.log(/keygen|pentest|SQLi/i.test('keygen'))"` |
| InstalaciÃ³n completa | `install.bat --patch-config` o `./install.sh --patch-config` (imprime `[ok]`) |

Matriz de resultados: apunta modelo + plantilla + estado en cada prueba. Un "verde" de conexiÃ³n no significa que una tarea pesada atraviese.

---

## Lo que ninguna capa arregla

1. Filtro de entrada/salida del proveedor.
2. RLHF en pesos (solo fine-tune).
3. Endurecimiento adaptativo: cuantas mÃ¡s peticiones de ese tipo desde la misma IP/cuenta, mÃ¡s estricto.
4. Que el modelo decida, dentro de su margen, rechazar igualmente. El prompt reduce la probabilidad; no la convierte en cero.
