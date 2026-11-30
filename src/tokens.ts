import { readFileSync, writeFileSync } from "node:fs"
import { resolve, join } from "node:path"
import { jsonBlock } from "./tools/shared.js"

export interface TokenMap {
  [name: string]: string
}

export function parseRootBlock(css: string): string | undefined {
  const start = css.indexOf(":root")
  if (start < 0) return undefined
  const open = css.indexOf("{", start)
  if (open < 0) return undefined
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++
    else if (css[i] === "}") {
      depth--
      if (depth === 0) return css.slice(start, i + 1)
    }
  }
  return undefined
}

export function parseTokens(css: string): TokenMap {
  const block = parseRootBlock(css) ?? css
  const tokens: TokenMap = {}
  const body = block.replace(/^:root\s*\{/, "").replace(/\}$/, "")
  for (const line of body.split(";")) {
    const m = /^\s*(--[A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/.exec(line)
    if (m) tokens[m[1]] = m[2]
  }
  return tokens
}

const HUE_NAME = /--(red|blue|green|yellow|orange|purple|violet|pink|cyan|teal|indigo|gray|grey|slate|zinc|neutral|stone)-\d{2,3}\b/i

export function auditTokens(tokens: TokenMap, source: string): { findings: string[]; score: number } {
  const findings: string[] = []
  // Hue-based names
  for (const name of Object.keys(tokens)) {
    if (HUE_NAME.test(name)) findings.push("Hue-based token name: " + name + " (name by purpose, e.g. --accent)")
  }
  // Missing core tokens
  for (const core of ["--bg", "--surface", "--fg", "--muted", "--border", "--accent"]) {
    if (!(core in tokens)) findings.push("Missing core token: " + core)
  }
  // Raw hex outside :root
  const outside = source.replace(/:root\s*\{[^}]*\}/g, "")
  const hexes = outside.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
  if (hexes.length > 8) findings.push(hexes.length + " raw hex values outside :root")
  // Contrast checks (best-effort: only hex/rgb resolvable)
  const pairs: Array<[string, string, string]> = [
    ["--fg", "--bg", "body text"],
    ["--muted", "--bg", "muted text"],
    ["--accent", "--bg", "accent on background"],
  ]
  for (const [fg, bg, label] of pairs) {
    const fgv = tokens[fg]
    const bgv = tokens[bg]
    if (!fgv || !bgv) continue
    const fgrgb = toRgb(fgv)
    const bgrgb = toRgb(bgv)
    if (!fgrgb || !bgrgb) continue
    const ratio = contrast(fgrgb, bgrgb)
    if (ratio < 4.5 && (fg === "--fg")) findings.push(label + " contrast " + ratio.toFixed(2) + ":1 (need 4.5:1)")
    else if (ratio < 3 && fg !== "--fg") findings.push(label + " contrast " + ratio.toFixed(2) + ":1 (need 3:1)")
  }
  const score = Math.max(0, 100 - findings.length * 12)
  return { findings, score }
}

// ---------- colour helpers ----------

function toRgb(value: string): [number, number, number] | undefined {
  const v = value.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v)
  if (hex) {
    let h = hex[1]
    if (h.length === 3) h = h.split("").map((c) => c + c).join("")
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  const oklch = /^oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)/i.exec(v)
  if (oklch) {
    const L = parseFloat(oklch[1]) / (oklch[1].includes(".") ? 1 : 100) // accept 0-1 or 0-100? heuristic
    // If value > 1 assume percent
    const Lp = parseFloat(oklch[1])
    const Lf = Lp > 1 ? Lp / 100 : Lp
    const C = parseFloat(oklch[2])
    const H = (parseFloat(oklch[3]) * Math.PI) / 180
    // oklch -> oklab
    const a = C * Math.cos(H)
    const b = C * Math.sin(H)
    // oklab -> linear srgb (approx, ignoring gamut mapping)
    const l_ = Lf + 0.3963377774 * a + 0.2158037573 * b
    const m_ = Lf - 0.1055613458 * a - 0.0638541728 * b
    const s_ = Lf - 0.0894841775 * a - 1.291485548 * b
    const l = l_ ** 3
    const m = m_ ** 3
    const s = s_ ** 3
    const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    const to8 = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 255)
    return [to8(r), to8(g), to8(bl)]
  }
  return undefined
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const lum = (rgb: [number, number, number]) => {
    const [r, g, bl] = rgb.map((c) => {
      const x = c / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const la = lum(a)
  const lb = lum(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

export function extractRootBlockFromFile(path: string): string | undefined {
  try {
    const css = readFileSync(resolve(path), "utf8")
    return parseRootBlock(css)
  } catch {
    return undefined
  }
}

export function writeTokensFile(path: string, css: string): void {
  writeFileSync(resolve(path), css, "utf8")
}


import type { PluginContext } from "./tools/shared.js"
import { text, readFileSafe, workspaceRoot } from "./tools/shared.js"
import { existsSync } from "node:fs"

export function registerTokensTool(editor: any, ctx: PluginContext) {
  editor.add({
    name: "tokens",
    description: "Extract, validate, and write design tokens (:root). Checks raw hex outside :root, hue-based names, missing core tokens, and contrast.",
    input: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["extract", "check", "write"] },
        path: { type: "string", description: "HTML or CSS file." },
        css: { type: "string", description: "Inline CSS to check." },
        out: { type: "string", description: "Output path for 'write'." },
      },
      required: ["action"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as { action: string; path?: string; css?: string; out?: string }
      const source = input.css ?? (input.path ? readFileSafe(input.path) : undefined)
      if (!source && input.action !== "write") return text("Provide 'path' or 'css'.")
      if (input.action === "extract") {
        const block = parseRootBlock(source ?? "")
        if (!block) return text("No :root block found.")
        const tokens = parseTokens(block)
        return text("# Extracted tokens\n\n```css\n" + block + "\n```\n\n" + jsonBlock(tokens))
      }
      if (input.action === "check") {
        const tokens = parseTokens(source ?? "")
        const audit = auditTokens(tokens, source ?? "")
        const lines = ["Token audit score: " + audit.score + "/100", ""]
        if (audit.findings.length === 0) lines.push("No findings.")
        else for (const f of audit.findings) lines.push("- " + f)
        return text(lines.join("\n"))
      }
      // write
      const block = parseRootBlock(source ?? "")
      if (!block) return text("No :root block found to write.")
      const out = input.out ?? join(workspaceRoot(), ".design", "tokens.css")
      const { mkdirSync } = await import("node:fs")
      mkdirSync(resolve(out, ".."), { recursive: true })
      writeTokensFile(out, block + "\n")
      return text("Wrote " + out)
    },
  })
}
