import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { createRequire } from "node:module"

import { openPage } from "./browser.js"
import { text } from "./tools/shared.js"

const require = createRequire(import.meta.url)
const AXE_PATH = resolve(require.resolve("axe-core"), "..", "..", "axe.min.js")

export interface AuditResult {
  score: number
  violations: Array<{ id: string; impact: string; help: string; helpUrl: string; nodes: number; targets: string[] }>
  passes: number
  incomplete: number
  custom: { overflowPx: number; clipped: number; duplicateIds: string[]; headingSkips: string[]; missingLang: boolean; missingTitle: boolean }
  mobile: { overflowPx: number; smallTapTargets: number; viewport: number }
  summary: string
}

const NL = String.fromCharCode(10)

export async function runAudit(options: {
  file: string
  width?: number
  height?: number
  mobileWidth?: number
}): Promise<AuditResult> {
  const file = resolve(options.file)
  if (!existsSync(file)) throw new Error("File not found: " + file)
  const width = options.width ?? 1440
  const height = options.height ?? 900
  const mobileWidth = options.mobileWidth ?? 390

  const session = await openPage({ file, width, height, disableAnimations: true })
  try {
    await session.page.addScriptTag({ path: AXE_PATH })
    const axe = await session.page.evaluate(async () => {
      const r = await (window as any).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })
      return {
        violations: r.violations.map((v: any) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          helpUrl: v.helpUrl,
          nodes: v.nodes.length,
          targets: v.nodes.slice(0, 5).map((n: any) => (Array.isArray(n.target) ? n.target.join(" ") : String(n.target))),
        })),
        passes: r.passes.length,
        incomplete: r.incomplete.length,
      }
    })
    const custom = await session.page.evaluate(() => {
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
      let clipped = 0
      const els = Array.from(document.querySelectorAll("*"))
      for (const el of els) {
        const cs = getComputedStyle(el)
        if (cs.overflow === "hidden" || cs.overflowX === "hidden") {
          if (el.scrollWidth > el.clientWidth + 2) clipped++
        }
      }
      const ids = new Map<string, number>()
      for (const el of document.querySelectorAll("[id]")) {
        const id = el.getAttribute("id") || ""
        ids.set(id, (ids.get(id) ?? 0) + 1)
      }
      const duplicateIds = [...ids.entries()].filter(([, n]) => n > 1).map(([id]) => id)
      const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((h) => Number(h.tagName[1]))
      const headingSkips: string[] = []
      for (let i = 1; i < headings.length; i++) {
        if (headings[i] - headings[i - 1] > 1) headingSkips.push("h" + headings[i - 1] + " -> h" + headings[i])
      }
      return {
        overflowPx,
        clipped,
        duplicateIds,
        headingSkips,
        missingLang: !document.documentElement.lang,
        missingTitle: !document.title,
      }
    })

    await session.page.setViewport({ width: mobileWidth, height })
    const mobileOverflow = await session.page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))
    const smallTapTargets = await session.page.evaluate(() => {
      let n = 0
      for (const el of Array.from(document.querySelectorAll("a,button,input,select,textarea,[role=button]"))) {
        const r = (el as Element).getBoundingClientRect()
        if (r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44)) n++
      }
      return n
    })

    const violations = axe.violations as AuditResult["violations"]
    let score = 100
    for (const v of violations) {
      const w = v.impact === "critical" ? 12 : v.impact === "serious" ? 8 : v.impact === "moderate" ? 3 : 1
      score -= w * Math.min(v.nodes, 5)
    }
    if (custom.overflowPx > 0) score -= 6
    if (custom.clipped > 0) score -= 4
    if (custom.duplicateIds.length) score -= 3
    if (custom.headingSkips.length) score -= 3
    if (custom.missingLang) score -= 4
    if (custom.missingTitle) score -= 4
    if (mobileOverflow > 0) score -= 6
    if (smallTapTargets > 0) score -= Math.min(10, smallTapTargets * 2)
    score = Math.max(0, Math.round(score))

    const summary = [
      "Audit score: " + score + "/100",
      "axe: " + violations.length + " violations, " + axe.passes + " passes, " + axe.incomplete + " incomplete.",
      custom.overflowPx > 0 ? "Horizontal overflow: " + custom.overflowPx + "px." : "No horizontal overflow.",
      custom.clipped > 0 ? "Clipped text containers: " + custom.clipped + "." : "No clipped text containers.",
      custom.duplicateIds.length ? "Duplicate ids: " + custom.duplicateIds.join(", ") + "." : "No duplicate ids.",
      custom.headingSkips.length ? "Heading skips: " + custom.headingSkips.join(", ") + "." : "No heading skips.",
      mobileOverflow > 0 ? "Mobile overflow: " + mobileOverflow + "px." : "No mobile overflow.",
      smallTapTargets > 0 ? "Small tap targets: " + smallTapTargets + "." : "No small tap targets.",
    ].join(NL)

    return {
      score,
      violations,
      passes: axe.passes,
      incomplete: axe.incomplete,
      custom,
      mobile: { overflowPx: mobileOverflow, smallTapTargets, viewport: mobileWidth },
      summary,
    }
  } finally {
    await session.close()
  }
}


const NL2 = String.fromCharCode(10)
export function registerAuditTool(editor: any, ctx: any) {
  editor.add({
    name: "audit",
    description: "Accessibility and quality audit (axe-core + overflow, clipped text, tap targets, heading order, duplicate ids) on desktop and mobile viewports. Returns a score and findings.",
    input: {
      type: "object",
      properties: {
        path: { type: "string", description: "HTML file to audit." },
        width: { type: "number", description: "Desktop viewport width (default 1440)." },
        height: { type: "number", description: "Viewport height (default 900)." },
        mobileWidth: { type: "number", description: "Mobile viewport width (default 390)." },
      },
      required: ["path"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as { path: string; width?: number; height?: number; mobileWidth?: number }
      const result = await runAudit({ file: input.path, width: input.width, height: input.height, mobileWidth: input.mobileWidth })
      const lines = [result.summary, "", "## Violations"]
      if (result.violations.length === 0) lines.push("None.")
      else for (const v of result.violations) {
        lines.push("[" + (v.impact ?? "minor") + "] " + v.id + " (" + v.nodes + " nodes)")
        lines.push("  " + v.help)
        if (v.targets.length) lines.push("  targets: " + v.targets.join(" | "))
      }
      lines.push("", "## Custom")
      lines.push("- duplicate ids: " + (result.custom.duplicateIds.join(", ") || "none"))
      lines.push("- heading skips: " + (result.custom.headingSkips.join(", ") || "none"))
      lines.push("- missing lang: " + result.custom.missingLang)
      lines.push("- missing title: " + result.custom.missingTitle)
      return text(lines.join(NL2))
    },
  })
}
