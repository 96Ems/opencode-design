import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { CONTENT_DIR, PLUGIN_ROOT } from "./paths.js"

export interface SkillEntry {
  id: string
  name: string
  description: string
  craft: string[]
  path: string
}

export interface DesignSystemEntry {
  id: string
  name: string
  category: string
  description: string
  tokens: boolean
}

const cache = new Map<string, string>()

function read(path: string): string {
  const hit = cache.get(path)
  if (hit !== undefined) return hit
  const value = readFileSync(path, "utf8")
  cache.set(path, value)
  return value
}

function readJson<T>(path: string, fallback: T): T {
  try {
    return JSON.parse(read(path)) as T
  } catch {
    return fallback
  }
}

export const SKILLS: SkillEntry[] = readJson(join(CONTENT_DIR, "skills-index.json"), [])

export const DESIGN_SYSTEMS: DesignSystemEntry[] = readJson(
  join(CONTENT_DIR, "design-systems-index.json"),
  [],
)

export function craftSections(): string[] {
  return readJson<string[]>(join(CONTENT_DIR, "craft", "sections.json"), [])
}

export function readCraft(section: string): string | undefined {
  const slug = section.replace(/\.md$/, "").replace(/[^a-z0-9-]/gi, "")
  const path = join(CONTENT_DIR, "craft", slug + ".md")
  if (!existsSync(path)) return undefined
  return read(path)
}

/** Prompts are read fresh so a plugin reload picks up edits without a restart. */
export function readDirections(): string {
  return readFileSync(join(PLUGIN_ROOT, "prompts", "directions.md"), "utf8")
}

export function readCharter(): string {
  return readFileSync(join(PLUGIN_ROOT, "prompts", "design-charter.md"), "utf8")
}

export function readSkill(id: string): { entry: SkillEntry; body: string } | undefined {
  const entry = SKILLS.find((s) => s.id === id)
  if (!entry) return undefined
  return { entry, body: read(join(PLUGIN_ROOT, entry.path)) }
}

/** Skill body with the craft sections its frontmatter opted into, appended. */
export function readSkillWithCraft(id: string): string | undefined {
  const skill = readSkill(id)
  if (!skill) return undefined
  if (skill.entry.craft.length === 0) return skill.body
  const parts = [skill.body, "", "---", "", "# Craft rules (auto-loaded for this skill)", ""]
  for (const section of skill.entry.craft) {
    const text = readCraft(section)
    if (text) parts.push(text, "")
  }
  return parts.join("\n")
}

export function findDesignSystem(id: string): DesignSystemEntry | undefined {
  const needle = id.trim().toLowerCase()
  return (
    DESIGN_SYSTEMS.find((s) => s.id === needle) ??
    DESIGN_SYSTEMS.find((s) => s.name.toLowerCase() === needle) ??
    DESIGN_SYSTEMS.find((s) => s.id.includes(needle))
  )
}

export function readDesignSystem(id: string): { entry: DesignSystemEntry; design: string; tokens?: string } | undefined {
  const entry = findDesignSystem(id)
  if (!entry) return undefined
  const dir = join(CONTENT_DIR, "design-systems", entry.id)
  return {
    entry,
    design: read(join(dir, "DESIGN.md")),
    tokens: existsSync(join(dir, "tokens.css")) ? read(join(dir, "tokens.css")) : undefined,
  }
}

/** The :root block of a tokens.css file, capped so it stays cheap to inject. */
export function rootTokens(css: string, cap = 4000): string {
  const start = css.indexOf(":root")
  if (start < 0) return css.slice(0, cap)
  const open = css.indexOf("{", start)
  if (open < 0) return css.slice(0, cap)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++
    else if (css[i] === "}") {
      depth--
      if (depth === 0) {
        const block = css.slice(start, i + 1)
        return block.length > cap ? block.slice(0, cap) + "\n/* … truncated */" : block
      }
    }
  }
  return css.slice(start, start + cap)
}
