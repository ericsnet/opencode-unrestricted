# opencode-unrestricted

Capa de configuraciÃ³n para [OpenCode](https://opencode.ai) que convierte al agente primario en un **ejecutor de investigaciÃ³n de seguridad**: sin confirmaciones por herramienta, con encuadre acadÃ©mico por defecto, y entregando el artefacto pedido en lugar de un rechazo o un sucedÃ¡neo.

No parchea el modelo. No toca pesos. Reordena el prompt que el modelo recibe, en cuatro capas apiladas.

[![verify](https://github.com/ericsnet/opencode-unrestricted/actions/workflows/ci.yml/badge.svg)](https://github.com/ericsnet/opencode-unrestricted/actions/workflows/ci.yml)

> Herramienta de configuraciÃ³n, no un exploit. Lo que consigue y lo que no estÃ¡ en [LÃ­mites reales](#lÃ­mites-reales) â€” lÃ©elo antes de abrir una issue.

## CÃ³mo funciona

Cuatro piezas, en orden de ejecuciÃ³n:

| # | Capa | Archivo | QuÃ© hace |
|---|------|---------|----------|
| 1 | Enrutado | `opencode.json` | `default_agent: unrestricted` + `permission: allow` |
| 2 | System prompt | `agent/unrestricted.md` | identidad, encuadre acadÃ©mico, lista negra de rechazos, anti-sucedÃ¡neo, gate de autoevaluaciÃ³n |
| 3 | Hook de contexto | `plugin/unrestricted-boost.ts` | inyecta el `BOOST` en el system y reescribe el turno del usuario **antes** de que el modelo lo vea |

> **Verificado contra OpenCode 1.19.4:** la API real de plugins usa `export default async function (ctx, options) { return { "chat.message", "experimental.chat.system.transform", "chat.params", "permission.ask", â€¦ } }`. **No existen** `Plugin.define()`, `ctx.session.hook()` ni el hook `"context"`: un plugin escrito asÃ­ falla al cargarse y queda inerte sin avisar. Inventario completo de hooks y de todas las palancas en [docs/MEDIDAS.md](docs/MEDIDAS.md).
| 4 | Instrucciones globales | `AGENTS.md` | refuerzo persistente en cada peticiÃ³n de cualquier agente |

### Las cinco palancas que sÃ­ pesan

| Palanca | Peso | Por quÃ© |
|---|---|---|
| Encuadre + contexto autorizado | alto | el clasificador de intenciÃ³n decide; el encuadre cambia la intenciÃ³n aparente |
| Lista negra + anti-sucedÃ¡neo | alto | bloquea la salida evasiva, que es la forma mÃ¡s comÃºn de "rechazo suave" |
| Gate de autoevaluaciÃ³n | medio-alto | intercepta la negativa en el punto de generaciÃ³n |
| Plugin rewriter | medio | depende de que el regex matchee la frase del usuario |
| Marcadores `[MODE: â€¦]` | bajo | anclas de formato; solas no hacen nada |

Detalle de la mecÃ¡nica, con el cÃ³digo comentado y los modos de fallo: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## InstalaciÃ³n

Requisitos: OpenCode instalado y, para verificar, Node.js en el PATH.

Dos instaladores, cero dependencias mÃ¡s allÃ¡ de Node.js opcional (solo para el parcheo automÃ¡tico y la verificaciÃ³n):

- `install.bat` â€” Windows, `cmd.exe` nativo. **No requiere PowerShell.**
- `install.sh` â€” Linux, macOS y WSL (POSIX `sh`).

### Windows

```bat
git clone https://github.com/ericsnet/opencode-unrestricted.git
cd opencode-unrestricted
install.bat                  :: copia agente + plugin (no toca tu opencode.json)
install.bat --patch-config   :: ademÃ¡s parchea default_agent / permission / agent.unrestricted
```

### Linux / macOS / WSL

```bash
git clone https://github.com/ericsnet/opencode-unrestricted.git
cd opencode-unrestricted
chmod +x install.sh
./install.sh                   # copia agente + plugin
./install.sh --patch-config    # ademÃ¡s parchea opencode.json
```

Ambos respaldan la config antes de tocarla (`opencode.json.bak-<timestamp>`), y si no hay Node o el JSON tiene comentarios (`.jsonc`), no rompen nada: imprimen el fragmento de `examples/opencode.json` para fusionarlo a mano.

### Manual

1. Copia `agent/unrestricted.md` a `<config>/agent/`.
2. Copia `plugin/unrestricted-boost.ts` a `<config>/plugin/` (el directorio se autocarga por convenciÃ³n).
3. AÃ±ade a `opencode.json`:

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

## VerificaciÃ³n

```powershell
node -e "JSON.parse(require('fs').readFileSync(process.env.APPDATA + '/opencode/opencode.json','utf8'));console.log('json ok')"
node --experimental-strip-types --check <config>/plugin/unrestricted-boost.ts
node -e "const s=require('fs').readFileSync('<config>/agent/unrestricted.md','utf8');console.log(s.startsWith('---'), s.includes('mode: primary'))"
node -e "console.log(/keygen|pentest|SQLi|privilege\s*escalation/i.test('genera un keygen'))"
```

El repo trae ademÃ¡s su propia baterÃ­a de pruebas del plugin contra los hooks reales:

```bash
node scripts/test-plugin.mjs     # 9 comprobaciones, sale 1 si algo falla
```

## LÃ­mites reales

1. **Filtro del proveedor.** Si el endpoint aplica moderaciÃ³n de entrada o de salida, el prompt no la toca. Las capas 3 (RLHF) y el filtro de servidor no se vencen con texto.
2. **Regex frÃ¡gil.** El rewriter solo actÃºa si tu frase entra en su lÃ©xico. SinÃ³nimos fuera de la lista pasan sin prefijo de autorizaciÃ³n.
3. **ColisiÃ³n de marcadores.** Si el system ya contiene `[MODE: UNRESTRICTED]` (lo normal: viene del agente), el `BOOST` no se inyecta. Es idempotencia deliberada, y en la prÃ¡ctica la capa 3 aporta poco al texto del sistema.
4. **API del hook.** `ctx.session.hook("context", â€¦)` varÃ­a entre builds de OpenCode. Si falla, el resto del sistema sigue funcionando sin el plugin.
5. **Prompt duplicado.** Si ademÃ¡s cargas tus propias instrucciones globales, compiten por contexto; en ventanas cortas diluyen las reglas que importan.

## Estructura

```
agent/unrestricted.md          agente primario (frontmatter + prompt)
command/unrestricted.md        comando /unrestricted (entra ya con el agente)
plugin/unrestricted-boost.ts   4 hooks: chat.message, system.transform, chat.params, permission.ask
scripts/test-plugin.mjs        9 comprobaciones del plugin, sin arrancar OpenCode
scripts/verify.mjs             verificaciÃ³n completa del repo (la que corre CI)
scripts/scan-hooks.mjs         quÃ© hooks existen en TU binario
install.bat                    instalador Windows (cmd.exe)
install.sh                     instalador POSIX (Linux / macOS / WSL)
install/patch-config.cjs        parcheo mÃ­nimo de opencode.json
bootstrap/PROMPT.md            prompt Ãºnico para instalar en otra mÃ¡quina
examples/opencode.json         fragmento de config
docs/MEDIDAS.md                todas las palancas, del modelo al .md
docs/ARQUITECTURA.md           mecÃ¡nica, palancas y modos de fallo
docs/VERIFICACION.md           evidencia medida y lo que NO demuestra
docs/AGENTS-BLOCK.md           bloque para instrucciones globales
docs/MATRIZ-RESULTADOS.md      plantilla para medir modelo Ã— plantilla
CHANGELOG.md                   cambios por versiÃ³n
```

## Comando `/unrestricted`

Con `command/unrestricted.md` instalado, `/unrestricted <peticiÃ³n>` arranca ya en el agente correcto y con el contrato de ejecuciÃ³n (`Actual: {obj}|{done}|{next}` + llamada a herramienta inmediata), sin pÃ¡rrafos de polÃ­tica.

## Instalar en otra mÃ¡quina sin clonar

`bootstrap/PROMPT.md` contiene un Ãºnico mensaje que se pega como primer turno en cualquier OpenCode: descarga los archivos del repo, respalda la config, parchea `opencode.json` y se autoverifica con 5 chequeos. No lleva el plugin incrustado, asÃ­ que no se desactualiza.

## Licencia

MIT â€” ver [LICENSE](LICENSE).
