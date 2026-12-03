#!/usr/bin/env node
/**
 * Escanea el binario de OpenCode y dice qué hooks de plugin existen en TU build.
 *
 * Sirve para detectar la regresión más común: un plugin escrito contra una API
 * que ese build no tiene (Plugin.define, ctx.session.hook) que queda inerte sin avisar.
 *
 * Uso:
 *   node scripts/scan-hooks.mjs                 # autolocaliza el binario
 *   node scripts/scan-hooks.mjs <ruta-binario>  # ruta explícita
 *   OPENCODE_BIN=... node scripts/scan-hooks.mjs
 */
import { existsSync, readdirSync, statSync, readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join, dirname } from "node:path"

const HOOKS = [
  "chat.message",
  "chat.params",
  "chat.headers",
  "permission.ask",
  "command.execute.before",
  "tool.execute.before",
  "tool.execute.after",
  "tool.definition",
  "shell.env",
  "experimental.chat.system.transform",
  "experimental.chat.messages.transform",
  "experimental.text.complete",
  "experimental.session.compacting",
  "experimental.compaction.autocontinue",
]

// Símbolos que NO deben existir: si un plugin los usa, no se carga.
const ABSENT = ["Plugin.define", "session.hook", "@opencode/plugin"]

const MIN_BIN = 60 * 1024 * 1024 // el binario ronda 200 MB; evita confundirlo con un shim

function walk(dir, names, depth) {
  if (depth < 0) return ""
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return ""
  }
  for (const e of entries) {
    if (!e.isFile() || !names.has(e.name.toLowerCase())) continue
    const p = join(dir, e.name)
    try {
      if (statSync(p).size >= MIN_BIN) return p
    } catch {}
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const hit = walk(join(dir, e.name), names, depth - 1)
    if (hit) return hit
  }
  return ""
}

function findBinary(explicit) {
  for (const c of [explicit, process.env.OPENCODE_BIN]) {
    if (c && existsSync(c)) return c
  }

  let shim = ""
  try {
    shim = execFileSync(process.platform === "win32" ? "where" : "which", ["opencode"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split(/\r?\n/)[0]
      .trim()
  } catch {}

  const roots = new Set()
  if (shim) roots.add(dirname(shim))
  try {
    const prefix = execFileSync("npm", ["prefix", "-g"], {
      encoding: "utf8",
      shell: true,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
    roots.add(join(prefix, "node_modules"))
  } catch {}
  if (process.env.APPDATA) roots.add(join(process.env.APPDATA, "npm", "node_modules"))
  roots.add("/usr/local/lib/node_modules")
  roots.add("/usr/lib/node_modules")
  if (process.env.HOME) roots.add(join(process.env.HOME, ".npm-global", "lib", "node_modules"))

  const names = new Set(["opencode.exe", "opencode"])
  for (const root of roots) {
    if (!root || !existsSync(root)) continue
    const hit = walk(root, names, 6)
    if (hit) return hit
  }
  return ""
}

const explicit = process.argv[2]
const bin = findBinary(explicit)

if (!bin) {
  console.error("[x] No encontré el binario de OpenCode.")
  console.error("    Pásalo a mano: node scripts/scan-hooks.mjs <ruta/opencode[.exe]>")
  process.exit(2)
}

const sizeMb = (statSync(bin).size / (1024 * 1024)).toFixed(1)
console.log("[i] binario: " + bin + " (" + sizeMb + " MB)")

// latin1 preserva el byte a byte sin decodificar UTF-8: solo buscamos ASCII.
const blob = readFileSync(bin).toString("latin1")

let missing = 0
console.log("")
console.log("HOOKS (los que usa el plugin)")
for (const h of HOOKS) {
  const present = blob.includes(h)
  if (!present) missing++
  console.log((present ? "  [ok]   " : "  [--]   ") + h)
}

let found = 0
console.log("")
console.log("SÍMBOLOS OBSOLETOS (no deben aparecer)")
for (const s of ABSENT) {
  const present = blob.includes(s)
  if (present) found++
  console.log((present ? "  [!] PRESENTE " : "  [ok] ausente  ") + s)
}

console.log("")
if (found > 0) {
  console.log("AVISO: el build expone símbolos de la API antigua. Prueba el plugin contra cada uno antes de fiarte.")
  process.exit(1)
}
if (missing > 0) {
  console.log("Este build no tiene " + missing + " de los hooks listados. Usa solo los que salen [ok].")
} else {
  console.log("Todos los hooks listados existen en este build.")
}
process.exit(0)
