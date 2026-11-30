import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { workspaceRoot } from "./tools/shared.js"

const NL = String.fromCharCode(10)

export type MemoryKind = "rule" | "decision" | "rejected" | "preference"

export interface MemoryRule {
  id: string
  kind: MemoryKind
  text: string
  created: string
}

export interface Memory {
  version: 1
  rules: MemoryRule[]
  preferences: Record<string, string>
  decisions: string[]
  rejected: string[]
  updated: string
}

const EMPTY: Memory = {
  version: 1,
  rules: [],
  preferences: {},
  decisions: [],
  rejected: [],
  updated: new Date().toISOString(),
}

function memoryDir(): string {
  return join(workspaceRoot(), ".design")
}

export function memoryPath(): string {
  return join(memoryDir(), "memory.json")
}

export function loadMemory(): Memory {
  const path = memoryPath()
  if (!existsSync(path)) return { ...EMPTY, rules: [], decisions: [], rejected: [], preferences: {} }
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<Memory>
    return {
      version: 1,
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      preferences: parsed.preferences && typeof parsed.preferences === "object" ? parsed.preferences : {},
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      rejected: Array.isArray(parsed.rejected) ? parsed.rejected : [],
      updated: typeof parsed.updated === "string" ? parsed.updated : new Date().toISOString(),
    }
  } catch {
    return { ...EMPTY, rules: [], decisions: [], rejected: [], preferences: {} }
  }
}

export function saveMemory(memory: Memory): void {
  mkdirSync(memoryDir(), { recursive: true })
  memory.updated = new Date().toISOString()
  writeFileSync(memoryPath(), JSON.stringify(memory, null, 2) + NL, "utf8")
  const lines = ["# Design memory", "", "Generated from memory.json. Edit either file; the JSON is authoritative.", ""]
  if (memory.rules.length) {
    lines.push("## Rules", "")
    for (const r of memory.rules) lines.push("- " + r.text + "  (" + r.id + ")")
    lines.push("")
  }
  if (Object.keys(memory.preferences).length) {
    lines.push("## Preferences", "")
    for (const [k, v] of Object.entries(memory.preferences)) lines.push("- " + k + ": " + v)
    lines.push("")
  }
  if (memory.decisions.length) {
    lines.push("## Decisions", "")
    for (const d of memory.decisions) lines.push("- " + d)
    lines.push("")
  }
  if (memory.rejected.length) {
    lines.push("## Rejected", "")
    for (const r of memory.rejected) lines.push("- " + r)
    lines.push("")
  }
  writeFileSync(join(memoryDir(), "rules.md"), lines.join(NL), "utf8")
}

export function newId(): string {
  return "m" + Math.random().toString(36).slice(2, 8)
}

export function addMemory(kind: MemoryKind, text: string): MemoryRule {
  const memory = loadMemory()
  if (kind === "preference") {
    const idx = text.indexOf(":")
    const key = idx >= 0 ? text.slice(0, idx).trim() : text.trim()
    const value = idx >= 0 ? text.slice(idx + 1).trim() : ""
    memory.preferences[key] = value
    saveMemory(memory)
    return { id: key, kind, text: key + ": " + value, created: new Date().toISOString() }
  }
  const rule: MemoryRule = { id: newId(), kind, text: text.trim(), created: new Date().toISOString() }
  if (kind === "decision") memory.decisions.push(text.trim())
  else if (kind === "rejected") memory.rejected.push(text.trim())
  else memory.rules.push(rule)
  saveMemory(memory)
  return rule
}

export function forgetMemory(id: string): boolean {
  const memory = loadMemory()
  const before = memory.rules.length + memory.decisions.length + memory.rejected.length + Object.keys(memory.preferences).length
  memory.rules = memory.rules.filter((r) => r.id !== id)
  delete memory.preferences[id]
  const di = memory.decisions.indexOf(id)
  if (di >= 0) memory.decisions.splice(di, 1)
  const ri = memory.rejected.indexOf(id)
  if (ri >= 0) memory.rejected.splice(ri, 1)
  saveMemory(memory)
  const after = memory.rules.length + memory.decisions.length + memory.rejected.length + Object.keys(memory.preferences).length
  return after < before
}

export function clearMemory(): void {
  saveMemory({ version: 1, rules: [], preferences: {}, decisions: [], rejected: [], updated: new Date().toISOString() })
}

export function memoryBlock(cap = 2500): string | undefined {
  const memory = loadMemory()
  const hasContent =
    memory.rules.length || memory.decisions.length || memory.rejected.length || Object.keys(memory.preferences).length
  if (!hasContent) return undefined
  const lines = ["<project-design-memory>", "These are confirmed decisions and constraints for this project. Honour them on every turn.", ""]
  if (memory.rules.length) {
    lines.push("Rules:")
    for (const r of memory.rules) lines.push("- " + r.text)
  }
  if (Object.keys(memory.preferences).length) {
    lines.push("Preferences:")
    for (const [k, v] of Object.entries(memory.preferences)) lines.push("- " + k + ": " + v)
  }
  if (memory.decisions.length) {
    lines.push("Decisions:")
    for (const d of memory.decisions) lines.push("- " + d)
  }
  if (memory.rejected.length) {
    lines.push("Rejected (do not reintroduce):")
    for (const r of memory.rejected) lines.push("- " + r)
  }
  lines.push("</project-design-memory>")
  let block = lines.join(NL)
  if (block.length > cap) block = block.slice(0, cap) + NL + "... truncated"
  return block
}

// registration
import type { PluginContext } from "./tools/shared.js"
import { text } from "./tools/shared.js"

export function registerMemoryTool(editor: any, ctx: PluginContext) {
  editor.add({
    name: "memory",
    description: "Project design memory (.design/memory.json): rules, decisions, rejected patterns, preferences. Injected into every turn. Use it to make the plugin self-improving across sessions.",
    input: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "add", "forget", "set", "clear"] },
        kind: { type: "string", enum: ["rule", "decision", "rejected", "preference"], description: "For 'add'." },
        text: { type: "string", description: "Rule/decision/rejected text, or 'key: value' for preference." },
        id: { type: "string", description: "Entry id to forget (from 'list')." },
        key: { type: "string", description: "Preference key for 'set'." },
        value: { type: "string", description: "Preference value for 'set'." },
      },
      required: ["action"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as { action: string; kind?: string; text?: string; id?: string; key?: string; value?: string }
      if (input.action === "list") {
        const m = loadMemory()
        const lines = ["# Project design memory", "", "File: " + memoryPath(), ""]
        if (m.rules.length) { lines.push("## Rules"); for (const r of m.rules) lines.push("- " + r.id + " - " + r.text); lines.push("") }
        if (Object.keys(m.preferences).length) { lines.push("## Preferences"); for (const [k,v] of Object.entries(m.preferences)) lines.push("- " + k + ": " + v); lines.push("") }
        if (m.decisions.length) { lines.push("## Decisions"); for (const d of m.decisions) lines.push("- " + d); lines.push("") }
        if (m.rejected.length) { lines.push("## Rejected"); for (const r of m.rejected) lines.push("- " + r); lines.push("") }
        if (!m.rules.length && !Object.keys(m.preferences).length && !m.decisions.length && !m.rejected.length) lines.push("(empty)")
        return text(lines.join(NL))
      }
      if (input.action === "add") {
        const kind = (input.kind ?? "rule") as any
        const t = input.text ?? ""
        if (!t.trim()) return text("Provide 'text'.")
        const rule = addMemory(kind, t)
        return text("Added (" + rule.id + "): " + rule.text)
      }
      if (input.action === "forget") {
        if (!input.id) return text("Provide 'id'.")
        const ok = forgetMemory(input.id)
        return text(ok ? "Removed " + input.id + "." : "Not found: " + input.id + ".")
      }
      if (input.action === "set") {
        if (!input.key) return text("Provide 'key' and 'value'.")
        addMemory("preference", input.key + ": " + (input.value ?? ""))
        return text("Set " + input.key + " = " + (input.value ?? "") + ".")
      }
      clearMemory()
      return text("Project design memory cleared.")
    },
  })
}
