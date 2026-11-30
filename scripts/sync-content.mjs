#!/usr/bin/env node
/**
 * Vendors the reusable OpenDesign content (craft rules, curated skills and the
 * design-system catalogue) into this plugin.
 *
 * OpenDesign is Apache-2.0. See NOTICE.md. Re-run with:
 *   OD_SRC=/path/to/open-design node scripts/sync-content.mjs
 */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { existsSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, "..")
const SRC = process.env.OD_SRC || "/home/ems/src/od"
const OUT = join(ROOT, "content")

/** Skills with real, self-contained bodies (no upstream-link stubs). */
const SKILLS = [
  "design-brief",
  "brand-extract",
  "frontend-design",
  "taste-skill",
  "gpt-tasteskill",
  "image-to-code-skill",
  "emil-design-eng",
  "redesign-skill",
  "minimalist-skill",
  "brutalist-skill",
  "soft-skill",
  "impeccable-design-polish",
  "web-design-guidelines",
  "deck-swiss-international",
  "deck-open-slide-canvas",
  "motion-design",
  "animate",
  "web-clone",
]

const MAX_SKILL_FILE_BYTES = 2_000_000

function unquote(value) {
  const v = value.trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1)
  return v
}

/** Minimal YAML frontmatter reader: only the keys this plugin needs. */
function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!match) return {}
  const lines = match[1].split(/\r?\n/)
  const data = { craft: [] }
  let inDescriptionBlock = false
  let inCraft = false
  let inRequires = false
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "")
    if (!line.trim()) continue

    if (inDescriptionBlock) {
      if (/^\s{2,}\S/.test(line)) {
        data.description += " " + line.trim()
        continue
      }
      inDescriptionBlock = false
    }

    const top = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
    if (top) {
      const [, key, value] = top
      inCraft = false
      inRequires = false
      if (key === "name") data.name = unquote(value)
      else if (key === "description") {
        if (value === "|" || value === ">" || value === "") {
          data.description = ""
          inDescriptionBlock = true
        } else data.description = unquote(value)
      } else if (key === "od") inCraft = true
      continue
    }

    if (!inCraft) continue
    const craftKey = /^\s{2}craft:\s*$/.exec(line)
    if (craftKey) {
      inRequires = false
      continue
    }
    const requires = /^\s{4}requires:\s*(.*)$/.exec(line)
    if (requires) {
      const value = requires[1].trim()
      if (value.startsWith("[")) {
        data.craft = value
          .replace(/^\[/, "")
          .replace(/\]$/, "")
          .split(",")
          .map((s) => unquote(s))
          .filter(Boolean)
      } else {
        inRequires = true
      }
      continue
    }
    if (inRequires) {
      const item = /^\s{6}-\s*(.+)$/.exec(line)
      if (item) data.craft.push(unquote(item[1]))
      else if (!/^\s{6,}/.test(line)) inRequires = false
    }
  }
  if (data.description) data.description = data.description.replace(/\s+/g, " ").trim()
  return data
}

async function copyTree(from, to, { maxBytes } = {}) {
  const info = await stat(from)
  if (info.isDirectory()) {
    await mkdir(to, { recursive: true })
    for (const entry of await readdir(from)) {
      await copyTree(join(from, entry), join(to, entry), { maxBytes })
    }
    return
  }
  if (maxBytes && info.size > maxBytes) return
  await mkdir(dirname(to), { recursive: true })
  await cp(from, to)
}

async function main() {
  if (!existsSync(SRC)) {
    console.error(`OpenDesign source not found: ${SRC}`)
    process.exit(1)
  }
  await rm(OUT, { recursive: true, force: true })
  await mkdir(OUT, { recursive: true })

  // 1. Craft rulebooks.
  await copyTree(join(SRC, "craft"), join(OUT, "craft"))
  const craftFiles = (await readdir(join(OUT, "craft"))).filter(
    (f) => f.endsWith(".md") && f !== "README.md" && f !== "FUTURE_SECTIONS.md",
  )
  await writeFile(
    join(OUT, "craft", "sections.json"),
    JSON.stringify(craftFiles.map((f) => f.replace(/\.md$/, "")), null, 2),
  )

  // 2. Curated skills + index.
  const skills = []
  for (const id of SKILLS) {
    const dir = join(SRC, "skills", id)
    if (!existsSync(dir)) {
      console.warn(`skip missing skill: ${id}`)
      continue
    }
    await copyTree(dir, join(OUT, "skills", id), { maxBytes: MAX_SKILL_FILE_BYTES })
    const text = await readFile(join(dir, "SKILL.md"), "utf8")
    const fm = parseFrontmatter(text)
    skills.push({
      id,
      name: fm.name || id,
      description: fm.description || `Design skill: ${id}`,
      craft: fm.craft.filter((c) => existsSync(join(SRC, "craft", c + ".md"))),
      path: relative(ROOT, join(OUT, "skills", id, "SKILL.md")),
    })
  }
  await writeFile(join(OUT, "skills-index.json"), JSON.stringify(skills, null, 2))

  // 3. Design-system catalogue: DESIGN.md + tokens.css + manifest.json only.
  const dsRoot = join(SRC, "design-systems")
  const systems = []
  for (const entry of (await readdir(dsRoot)).sort()) {
    if (entry.startsWith("_")) continue
    const dir = join(dsRoot, entry)
    const design = join(dir, "DESIGN.md")
    if (!existsSync(design)) continue
    const target = join(OUT, "design-systems", entry)
    await mkdir(target, { recursive: true })
    await cp(design, join(target, "DESIGN.md"))
    for (const file of ["tokens.css", "manifest.json", "USAGE.md"]) {
      if (existsSync(join(dir, file))) await cp(join(dir, file), join(target, file))
    }
    let manifest = {}
    if (existsSync(join(dir, "manifest.json"))) {
      try {
        manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"))
      } catch {}
    }
    const firstHeading = (await readFile(design, "utf8")).match(/^#\s+(.+)$/m)
    systems.push({
      id: entry,
      name: manifest.name || (firstHeading ? firstHeading[1].replace(/^Design System Inspired by\s*/i, "") : entry),
      category: manifest.category || "General",
      description: manifest.description || "",
      tokens: existsSync(join(dir, "tokens.css")),
    })
  }
  await writeFile(join(OUT, "design-systems-index.json"), JSON.stringify(systems, null, 2))

  console.log(`craft: ${(await readdir(join(OUT, "craft"))).length} files`)
  console.log(`skills: ${skills.length}`)
  console.log(`design systems: ${systems.length}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
