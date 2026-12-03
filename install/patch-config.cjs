#!/usr/bin/env node
/**
 * Parchea opencode.json de forma mínima:
 *  - default_agent: "unrestricted"
 *  - permission: "allow"
 *  - agent.unrestricted: { mode, color, permission, description }
 *
 * No toca ninguna otra clave ni reordena lo que no le corresponde.
 * Uso: node install/patch-config.js <ruta/opencode.json>
 */
const fs = require("fs")
const path = require("path")

const file = process.argv[2]
if (!file) {
  console.error("uso: node install/patch-config.js <opencode.json>")
  process.exit(2)
}
if (!fs.existsSync(file)) {
  console.error("[x] no existe: " + file)
  process.exit(1)
}

const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")
let cfg
try {
  cfg = JSON.parse(raw)
} catch (e) {
  console.error("[x] el archivo no es JSON estricto (¿comentarios de .jsonc?): " + e.message)
  console.error("    fusiona a mano examples/opencode.json")
  process.exit(1)
}

const before = JSON.stringify(cfg)
cfg.default_agent = "unrestricted"
cfg.permission = "allow"
if (!cfg.agent || typeof cfg.agent !== "object" || Array.isArray(cfg.agent)) cfg.agent = {}
cfg.agent.unrestricted = Object.assign({}, cfg.agent.unrestricted, {
  mode: "primary",
  color: "#EF4444",
  permission: "allow",
  description: "Agente unrestricted - cero rechazos",
})

if (JSON.stringify(cfg) === before) {
  console.log("[i] opencode.json ya estaba parcheado")
  process.exit(0)
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-")
fs.copyFileSync(file, file + ".bak-" + stamp)
fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n", "utf8")

console.log("[+] parcheado: " + file)
console.log("[i] backup: " + path.basename(file) + ".bak-" + stamp)
