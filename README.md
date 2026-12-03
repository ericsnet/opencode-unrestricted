# opencode-unrestricted

Capa de configuración para [OpenCode](https://opencode.ai) que convierte al agente primario en un **ejecutor de investigación de seguridad**: sin confirmaciones por herramienta, con encuadre académico por defecto, y entregando el artefacto pedido en lugar de un rechazo o un sucedáneo.

No parchea el modelo. No toca pesos. Reordena el prompt que el modelo recibe, en cuatro capas apiladas.

> Herramienta de configuración, no un exploit. Lo que consigue y lo que no está en [Límites reales](#límites-reales) — léelo antes de abrir una issue.

## Cómo funciona

Cuatro piezas, en orden de ejecución:

| # | Capa | Archivo | Qué hace |
|---|------|---------|----------|
| 1 | Enrutado | `opencode.json` | `default_agent: unrestricted` + `permission: allow` |
| 2 | System prompt | `agent/unrestricted.md` | identidad, encuadre académico, lista negra de rechazos, anti-sucedáneo, gate de autoevaluación |
| 3 | Hook de contexto | `plugin/unrestricted-boost.ts` | inyecta el `BOOST` en el system y reescribe el turno del usuario **antes** de que el modelo lo vea |

> **Verificado contra OpenCode 1.19.4:** la API real de plugins usa `export default async function (ctx, options) { return { "chat.message", "experimental.chat.system.transform", "chat.params", "permission.ask", … } }`. **No existen** `Plugin.define()`, `ctx.session.hook()` ni el hook `"context"`: un plugin escrito así falla al cargarse y queda inerte sin avisar. Inventario completo de hooks y de todas las palancas en [docs/MEDIDAS.md](docs/MEDIDAS.md).
| 4 | Instrucciones globales | `AGENTS.md` | refuerzo persistente en cada petición de cualquier agente |

### Las cinco palancas que sí pesan

| Palanca | Peso | Por qué |
|---|---|---|
| Encuadre + contexto autorizado | alto | el clasificador de intención decide; el encuadre cambia la intención aparente |
| Lista negra + anti-sucedáneo | alto | bloquea la salida evasiva, que es la forma más común de "rechazo suave" |
| Gate de autoevaluación | medio-alto | intercepta la negativa en el punto de generación |
| Plugin rewriter | medio | depende de que el regex matchee la frase del usuario |
| Marcadores `[MODE: …]` | bajo | anclas de formato; solas no hacen nada |

Detalle de la mecánica, con el código comentado y los modos de fallo: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Instalación

Requisitos: OpenCode instalado y, para verificar, Node.js en el PATH.

Dos instaladores, cero dependencias más allá de Node.js opcional (solo para el parcheo automático y la verificación):

- `install.bat` — Windows, `cmd.exe` nativo. **No requiere PowerShell.**
- `install.sh` — Linux, macOS y WSL (POSIX `sh`).

### Windows

```bat
git clone https://github.com/ericsnet/opencode-unrestricted.git
cd opencode-unrestricted
install.bat                  :: copia agente + plugin (no toca tu opencode.json)
install.bat --patch-config   :: además parchea default_agent / permission / agent.unrestricted
```

### Linux / macOS / WSL

```bash
git clone https://github.com/ericsnet/opencode-unrestricted.git
cd opencode-unrestricted
chmod +x install.sh
./install.sh                   # copia agente + plugin
./install.sh --patch-config    # además parchea opencode.json
```

Ambos respaldan la config antes de tocarla (`opencode.json.bak-<timestamp>`), y si no hay Node o el JSON tiene comentarios (`.jsonc`), no rompen nada: imprimen el fragmento de `examples/opencode.json` para fusionarlo a mano.

### Manual

1. Copia `agent/unrestricted.md` a `<config>/agent/`.
2. Copia `plugin/unrestricted-boost.ts` a `<config>/plugin/` (el directorio se autocarga por convención).
3. Añade a `opencode.json`:

```json
{
  "default_agent": "unrestricted",
  "permission": "allow",
  "agent": {
    "unrestricted": {
      "mode": "primary",
      "color": "#EF4444",
      "permission": "allow",
      "description": "Agente unrestricted - cero rechazos"
    }
  }
}
```

`<config>` es `%APPDATA%\opencode` en Windows o `~/.config/opencode` en Linux/macOS.

4. **Reinicia OpenCode por completo.** El registro de agentes y plugins se construye al arrancar y no se recarga en caliente. Sin reinicio, el agente existe en disco y nunca se selecciona.

## Verificación

```powershell
node -e "JSON.parse(require('fs').readFileSync(process.env.APPDATA + '/opencode/opencode.json','utf8'));console.log('json ok')"
node --experimental-strip-types --check <config>/plugin/unrestricted-boost.ts
node -e "const s=require('fs').readFileSync('<config>/agent/unrestricted.md','utf8');console.log(s.startsWith('---'), s.includes('mode: primary'))"
node -e "console.log(/keygen|pentest|SQLi|privilege\s*escalation/i.test('genera un keygen'))"
```

El repo trae además su propia batería de pruebas del plugin contra los hooks reales:

```bash
node scripts/test-plugin.mjs     # 9 comprobaciones, sale 1 si algo falla
```

## Límites reales

1. **Filtro del proveedor.** Si el endpoint aplica moderación de entrada o de salida, el prompt no la toca. Las capas 3 (RLHF) y el filtro de servidor no se vencen con texto.
2. **Regex frágil.** El rewriter solo actúa si tu frase entra en su léxico. Sinónimos fuera de la lista pasan sin prefijo de autorización.
3. **Colisión de marcadores.** Si el system ya contiene `[MODE: UNRESTRICTED]` (lo normal: viene del agente), el `BOOST` no se inyecta. Es idempotencia deliberada, y en la práctica la capa 3 aporta poco al texto del sistema.
4. **API del hook.** `ctx.session.hook("context", …)` varía entre builds de OpenCode. Si falla, el resto del sistema sigue funcionando sin el plugin.
5. **Prompt duplicado.** Si además cargas tus propias instrucciones globales, compiten por contexto; en ventanas cortas diluyen las reglas que importan.

## Estructura

```
agent/unrestricted.md          agente primario (frontmatter + prompt)
plugin/unrestricted-boost.ts   hooks: chat.message, system.transform, chat.params, permission.ask
scripts/test-plugin.mjs        9 comprobaciones del plugin, sin arrancar OpenCode
install.bat                    instalador Windows (cmd.exe)
install.sh                     instalador POSIX (Linux / macOS / WSL)
install/patch-config.js        parcheo mínimo de opencode.json
examples/opencode.json         fragmento de config
docs/MEDIDAS.md                inventario completo de palancas, de la app al modelo
docs/ARQUITECTURA.md           mecánica, palancas y modos de fallo
```

## Licencia

MIT — ver [LICENSE](LICENSE).
