import { DESIGN_SYSTEMS, findDesignSystem, readDesignSystem } from "./content.js"
import { getBinding, type PluginContext } from "./tools.js"
import { addMemory } from "./memory.js"

const DESIGN_BRIEF = (brief: string) =>
  [
    "Design task.",
    "",
    "Brief:",
    brief.trim() || "(no brief supplied — ask the user for one short paragraph before building)",
    "",
    "Work through the design workflow:",
    "1. Clarify only if a missing answer would materially change the deliverable (max 3 questions, one question call).",
    "2. Lock the visual direction: use a bound design system, a brand source in the repo, or pick from design_craft('directions').",
    "3. Plan briefly, then build the artifact as a real file.",
    "4. Before delivery: design_lint the file (fix P0), design_audit it (aim for >= 85), then design_preview once.",
    "5. On refinement: design_diff against the previous revision; honour project memory (design_memory list).",
  ].join("\n")

const CRITIQUE = (target: string) =>
  [
    "Design critique.",
    "",
    target.trim() ? "Target: " + target.trim() : "Target: the most recently created or modified HTML artifact in this workspace.",
    "",
    "Read the artifact and judge it as a senior product designer:",
    "- hierarchy and composition; typography scale, tracking, and line length; colour roles and accent budget;",
    "- interaction states, contrast, focus rings, empty/loading/error states;",
    "- overflow, clipping, overlap, orphaned words; content specificity and honesty.",
    "Run design_lint on it. Report findings ordered by impact, each with a concrete fix and the exact selector or line.",
    "Do not edit unless the user asked for fixes.",
  ].join("\n")

const REDESIGN = (target: string) =>
  [
    "Redesign task.",
    "",
    target.trim() ? "Target: " + target.trim() : "Target: ask the user which file or URL to redesign.",
    "",
    "Work in two passes:",
    "1. Audit — what works, what is generic, what breaks. Preserve content, brand, and any confirmed constraint.",
    "2. Rebuild — write the improved artifact to a new file (do not overwrite the original unless asked).",
    "Keep the existing information architecture unless it is the problem; then say why and change it deliberately.",
    "Finish with design_lint (fix P0) and one design_preview.",
  ].join("\n")

const SLIDES = (brief: string) =>
  [
    "Slide deck task.",
    "",
    "Brief:",
    brief.trim() || "(no brief supplied — ask for topic, audience, and slide count)",
    "",
    "Build a self-contained HTML deck:",
    "- 16:9 stage that scales to the viewport, one idea per slide, keyboard navigation (←/→/Space),",
    "- persist the current slide in localStorage, no scrollIntoView,",
    "- titles ≥36px and body ≥24px at 1920×1080, one accent used at most twice per slide,",
    "- real content and honest data; no filler slides.",
    "Finish with design_lint (fix P0) and one design_preview.",
  ].join("\n")

const DS_USAGE = [
  "Usage:",
  "  /ds list [query]     browse the 152 bundled design systems",
  "  /ds show <id>        print DESIGN.md + tokens.css",
  "  /ds use <id>         bind a system to this session (tokens injected every turn)",
  "  /ds clear            unbind",
].join("\n")

function dsList(query?: string): string {
  const needle = query?.toLowerCase()
  const rows = DESIGN_SYSTEMS.filter(
    (s) =>
      !needle ||
      s.id.includes(needle) ||
      s.name.toLowerCase().includes(needle) ||
      s.category.toLowerCase().includes(needle),
  )
  return rows.length
    ? rows.map((s) => s.id + " — " + s.name + "  [" + s.category + "]").join("\n")
    : "No design system matches " + query + "."
}

export async function registerCommands(ctx: PluginContext) {
  return ctx.command.transform((editor) => {
    editor.add({
      name: "design",
      description: "Start a design task with the design agent (brief → artifact → lint → preview)",
      execute: async ({ sessionID, prompt, delivery }) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({
          ...prompt,
          sessionID,
          text: DESIGN_BRIEF(prompt.text ?? ""),
          delivery,
        })
      },
    })

    editor.add({
      name: "critique",
      description: "Critique an artifact: hierarchy, type, colour, states, and lint findings",
      execute: async ({ sessionID, prompt, delivery }) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({
          ...prompt,
          sessionID,
          text: CRITIQUE(prompt.text ?? ""),
          delivery,
        })
      },
    })

    editor.add({
      name: "redesign",
      description: "Audit and rebuild an existing UI without losing its content or brand",
      execute: async ({ sessionID, prompt, delivery }) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({
          ...prompt,
          sessionID,
          text: REDESIGN(prompt.text ?? ""),
          delivery,
        })
      },
    })

    editor.add({
      name: "slides",
      description: "Build a self-contained HTML slide deck",
      execute: async ({ sessionID, prompt, delivery }) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({
          ...prompt,
          sessionID,
          text: SLIDES(prompt.text ?? ""),
          delivery,
        })
      },
    })

    editor.add({
      name: "ds",
      description: "Browse, inspect, and bind the bundled design systems",
      execute: async ({ sessionID, prompt }) => {
        const tokens = (prompt.text ?? "").trim().split(/\s+/).filter(Boolean)
        const [action, ...rest] = tokens
        const arg = rest.join(" ")

        if (!action) {
          const bound = await getBinding(ctx, sessionID)
          await ctx.session.synthetic({
            sessionID,
            text: (bound ? "Bound: " + bound.name + " (" + bound.id + ")\n\n" : "No design system bound.\n\n") + DS_USAGE,
          })
          return
        }

        if (action === "list") {
          await ctx.session.synthetic({ sessionID, text: dsList(arg) })
          return
        }

        if (action === "show") {
          const system = readDesignSystem(arg)
          if (!system) {
            await ctx.session.synthetic({ sessionID, text: "Unknown design system: " + arg + "\n\n" + DS_USAGE })
            return
          }
          await ctx.session.synthetic({
            sessionID,
            text: "# " + system.entry.name + " (" + system.entry.id + ")\n\n" + system.design.slice(0, 12000),
          })
          return
        }

        if (action === "use") {
          const system = findDesignSystem(arg)
          if (!system) {
            await ctx.session.synthetic({ sessionID, text: "Unknown design system: " + arg + "\n\n" + DS_USAGE })
            return
          }
          await ctx.storage.set("design-system:" + sessionID, { id: system.id })
          await ctx.session.synthetic({
            sessionID,
            text: "Bound " + system.name + " (" + system.id + "). Tokens are injected on every turn.",
          })
          return
        }

        if (action === "clear") {
          await ctx.storage.remove("design-system:" + sessionID)
          await ctx.session.synthetic({ sessionID, text: "Design-system binding cleared." })
          return
        }

        await ctx.session.synthetic({ sessionID, text: "Unknown /ds action: " + action + "\n\n" + DS_USAGE })
      },
    })
    editor.add({
      name: "audit",
      description: "Audit an artifact: accessibility (axe), contrast, overflow, tap targets, heading order",
      execute: async ({ sessionID, prompt, delivery }: any) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({ ...prompt, sessionID, text: "Audit task.\n\nTarget: " + (prompt.text?.trim() || "the most recently created or modified HTML artifact") + "\n\nRun design_audit on it, then design_lint. Report the score and the top fixes with selectors. Do not edit unless asked.", delivery })
      },
    })

    editor.add({
      name: "diff",
      description: "Pixel-diff two revisions of an artifact (or working tree vs HEAD)",
      execute: async ({ sessionID, prompt, delivery }: any) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({ ...prompt, sessionID, text: "Diff task.\n\n" + (prompt.text?.trim() || "Diff the most recently modified HTML file against HEAD using design_diff with base='HEAD'.") + "\n\nSummarise what changed, what regressed, and what improved.", delivery })
      },
    })

    editor.add({
      name: "remember",
      description: "Store a durable design rule/decision/preference in project memory",
      execute: async ({ sessionID, prompt }: any) => {
        const t = (prompt.text ?? "").trim()
        if (!t) { await ctx.session.synthetic({ sessionID, text: "Usage: /remember <rule or decision>" }); return }
        const kind = /^decide|decision/i.test(t) ? "decision" : /^reject|avoid/i.test(t) ? "rejected" : "rule"
        const rule = addMemory(kind as any, t)
        await ctx.session.synthetic({ sessionID, text: "Remembered (" + rule.id + "): " + rule.text })
      },
    })

    editor.add({
      name: "canvas",
      description: "Build a contact sheet of HTML artifacts for side-by-side review",
      execute: async ({ sessionID, prompt, delivery }: any) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({ ...prompt, sessionID, text: "Canvas task.\n\n" + (prompt.text?.trim() || "Build a canvas of all HTML files in the workspace with design_canvas, then open it with browser.preview.") + "\n\nReport the frame count and path.", delivery })
      },
    })

    editor.add({
      name: "brand",
      description: "Extract a brand system from a URL into .design/brand.json + brand-tokens.css",
      execute: async ({ sessionID, prompt, delivery }: any) => {
        await ctx.session.switchAgent({ sessionID, agent: "design" })
        await ctx.session.prompt({ ...prompt, sessionID, text: "Brand extraction task.\n\n" + (prompt.text?.trim() || "Ask the user for the URL, then run design_brand and summarise the palette, fonts, and radii.") + "\n\nSummarise the palette, fonts, and radii found.", delivery })
      },
    })

  })
}
