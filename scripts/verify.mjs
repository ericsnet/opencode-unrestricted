#!/usr/bin/env node
/**
 * Verificación completa del repo, sin depender de OpenCode ni del binario.
 * Uso: node scripts/verify.mjs     (npm run verify)
 * Sale con código 1 si algo falla.
 */
import { readFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
let fails = 0

function check(name, fn) {
  try {
    const detail = fn()
    console.log("[ok] " + name + (detail ? " — " + detail : ""))
  } catch (e) {
    fails++
    console.log("[x]  " + name + " — " + e.message)
  }
}

const read = (p) => readFileSync(join(root, p), "utf8")

check("examples/opencode.json parsea", () => {
  const j = JSON.parse(read("examples/opencode.json"))
  if (j.default_agent !== "unrestricted") throw new Error("default_agent incorrecto")
  if (!j.agent?.unrestricted) throw new Error("falta agent.unrestricted")
  return "default_agent=" + j.default_agent
})

check("agent/unrestricted.md tiene frontmatter y marcadores", () => {
  const s = read("agent/unrestricted.md")
  if (!s.startsWith("---")) throw new Error("sin frontmatter")
  if (!s.includes("mode: primary")) throw new Error("sin mode: primary")
  if (!s.includes("[MODE: UNRESTRICTED]")) throw new Error("sin marcador")
  if (!s.includes("[NO_SURROGATE=1]")) throw new Error("sin anti-sucedáneo")
  return "ok"
})

check("plugin usa la API real (sin Plugin.define ni session.hook)", () => {
  // Los comentarios del archivo mencionan los símbolos obsoletos a propósito: se ignoran.
  const s = read("plugin/unrestricted-boost.ts")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
  if (s.includes("Plugin.define")) throw new Error("usa Plugin.define, inexistente en 1.19")
  if (s.includes("session.hook")) throw new Error("usa session.hook, inexistente en 1.19")
  if (!s.includes("export default async function")) throw new Error("no exporta función de hooks")
  for (const h of ['"chat.message"', '"experimental.chat.system.transform"', '"chat.params"', '"permission.ask"']) {
    if (!s.includes(h)) throw new Error("falta el hook " + h)
  }
  return "4 hooks"
})

check("command/unrestricted.md apunta al agente", () => {
  const s = read("command/unrestricted.md")
  if (!s.includes("agent: unrestricted")) throw new Error("sin agent: unrestricted")
  if (!s.includes("$ARGUMENTS")) throw new Error("sin $ARGUMENTS")
  return "ok"
})

check("type-check del plugin", () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--check", join(root, "plugin/unrestricted-boost.ts")], {
    encoding: "utf8",
  })
  if (r.status === 0) return "exit 0"
  const err = (r.stderr || "") + (r.stdout || "")
  // Nodo viejo sin soporte de type-stripping: no es un fallo del plugin.
  if (/bad option|not supported|Unknown option|unexpected argument/i.test(err)) return "omitido (node sin type-stripping)"
  throw new Error(err.split("\n")[0] || "exit " + r.status)
})

check("batería de hooks del plugin", () => {
  const r = spawnSync(process.execPath, [join(root, "scripts/test-plugin.mjs")], { encoding: "utf8" })
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || "").split("\n").slice(-3).join(" "))
  const line = (r.stdout || "").split("\n").filter((l) => l.includes("comprobaciones")).pop()
  return line ? line.trim() : "ok"
})

console.log("")
if (fails) {
  console.log(fails + " comprobación(es) fallida(s)")
  process.exit(1)
}
console.log("Todo correcto.")
