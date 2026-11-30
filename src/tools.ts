import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import type { Plugin as PluginNamespace } from "@opencode/plugin"

type PluginDefinition = Parameters<typeof PluginNamespace.define>[0]
export type PluginContext = Parameters<PluginDefinition["setup"]>[0]

/** The subset of the tool context these tools use. */
interface ExecuteContext {
  sessionID: string
  signal: AbortSignal
  progress: (update: Record<string, unknown>) => Promise<void>
}

import {
  craftSections,
  DESIGN_SYSTEMS,
  findDesignSystem,
  readCraft,
  readDesignSystem,
  readDirections,
  rootTokens,
} from "./content.js"
import { formatFindings, lintArtifact } from "./lint.js"
import { renderPreview } from "./preview.js"

export const BINDING_PREFIX = "design-system:"

function text(value: string) {
  return { content: [{ type: "text" as const, text: value }] }
}

function bindingKey(sessionID: string) {
  return BINDING_PREFIX + sessionID
}

export async function getBinding(ctx: PluginContext, sessionID: string) {
  const value = await ctx.storage.get(bindingKey(sessionID))
  if (!value || typeof value !== "object") return undefined
  const id = (value as { id?: unknown }).id
  return typeof id === "string" ? findDesignSystem(id) : undefined
}

export function bindingBlock(id: string): string | undefined {
  const system = readDesignSystem(id)
  if (!system) return undefined
  const tokens = system.tokens ? rootTokens(system.tokens) : ""
  return [
    '<active-design-system id="' + system.entry.id + '">',
    "Brand: " + system.entry.name + " — " + system.entry.category + ".",
    "These tokens are a persistent visual contract. Bind them in :root on every turn,",
    "do not introduce raw hex outside :root, and do not swap the palette on a later turn.",
    "",
    "```css",
    tokens,
    "```",
    "</active-design-system>",
  ].join("\n")
}

export async function registerTools(ctx: PluginContext) {
  const sections = [...craftSections(), "directions"]

  return ctx.tool.transform((editor) => {
    editor.namespace({
      name: "design",
      description: "Design craft, brand systems, artifact linting, and rendered previews.",
    })

    editor.add({
      name: "craft",
      description:
        "Read a universal design-craft rulebook (typography, color, anti-ai-slop, state coverage, motion, accessibility, RTL, forms, UX laws) or the visual direction library. Read the section before designing that dimension.",
      input: {
        type: "object",
        properties: {
          section: {
            type: "string",
            enum: [...sections, "all"],
            description: "Craft section to read. Use 'all' only when you need the full rulebook.",
          },
        },
        required: ["section"],
        additionalProperties: false,
      },
      options: { namespace: "design", codemode: true },
      execute: async (raw: unknown) => {
        const { section } = raw as { section: string }
        if (section === "directions") return text(readDirections())
        if (section === "all") {
          const parts = ["# Complete craft rulebook", ""]
          for (const name of craftSections()) parts.push(readCraft(name) ?? "", "")
          return text(parts.join("\n"))
        }
        const body = readCraft(section)
        if (!body) return text('Unknown craft section "' + section + '". Available: ' + sections.join(", "))
        return text(body)
      },
    })

    editor.add({
      name: "system",
      description:
        "Browse, inspect, and bind the bundled brand design systems (152 packages with DESIGN.md + tokens.css). 'use' binds a system to this session so its tokens are injected on every turn.",
      input: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "show", "use", "clear"],
            description: "list = catalogue, show = DESIGN.md + tokens, use = bind to this session, clear = unbind.",
          },
          id: { type: "string", description: "Design system id, e.g. linear-app, stripe, editorial." },
          query: { type: "string", description: "Optional filter for 'list' (matches id, name, category)." },
        },
        required: ["action"],
        additionalProperties: false,
      },
      options: { namespace: "design", codemode: true },
      execute: async (raw: unknown, context: ExecuteContext) => {
        const input = raw as { action: string; id?: string; query?: string }
        if (input.action === "list") {
          const query = input.query?.toLowerCase()
          const rows = DESIGN_SYSTEMS.filter(
            (s) =>
              !query ||
              s.id.includes(query) ||
              s.name.toLowerCase().includes(query) ||
              s.category.toLowerCase().includes(query),
          )
          const byCategory = new Map<string, typeof rows>()
          for (const row of rows) {
            const list = byCategory.get(row.category) ?? []
            list.push(row)
            byCategory.set(row.category, list)
          }
          const lines = [rows.length + " design systems.", ""]
          for (const [category, list] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
            lines.push("## " + category)
            lines.push(list.map((s) => "- " + s.id + " — " + s.name).join("\n"))
            lines.push("")
          }
          return text(lines.join("\n"))
        }

        if (input.action === "show") {
          if (!input.id) return text("Provide an id. Use action 'list' to browse.")
          const system = readDesignSystem(input.id)
          if (!system) return text('Unknown design system "' + input.id + '". Use action \'list\'.')
          return text(
            [
              "# " + system.entry.name + " (" + system.entry.id + ")",
              "Category: " + system.entry.category,
              "",
              system.design,
              "",
              "## tokens.css",
              "",
              "```css",
              system.tokens ?? "/* no tokens.css in this package */",
              "```",
            ].join("\n"),
          )
        }

        if (input.action === "use") {
          if (!input.id) return text("Provide an id. Use action 'list' to browse.")
          const system = findDesignSystem(input.id)
          if (!system) return text('Unknown design system "' + input.id + '". Use action \'list\'.')
          await ctx.storage.set(bindingKey(context.sessionID), { id: system.id })
          const block = bindingBlock(system.id)
          return text(
            'Bound "' + system.name + '" (' + system.id + ") to this session. Its tokens will be injected on every turn.\n\n" + (block ?? ""),
          )
        }

        await ctx.storage.remove(bindingKey(context.sessionID))
        return text("Design-system binding cleared for this session.")
      },
    })

    editor.add({
      name: "lint",
      description:
        "Lint an HTML artifact for AI-design tells (P0 regressions: indigo accent, trust gradients, emoji icons, left-border cards, invented metrics, filler copy). Returns findings with fixes.",
      input: {
        type: "object",
        properties: {
          path: { type: "string", description: "HTML file to lint, relative to the working directory." },
          html: { type: "string", description: "Inline HTML to lint instead of a file." },
        },
        additionalProperties: false,
      },
      options: { namespace: "design", codemode: true },
      execute: async (raw: unknown) => {
        const { path, html } = raw as { path?: string; html?: string }
        let source = html
        if (!source) {
          if (!path) return text("Provide either 'path' or 'html'.")
          try {
            source = readFileSync(resolve(path), "utf8")
          } catch (error) {
            return text("Cannot read " + path + ": " + (error instanceof Error ? error.message : String(error)))
          }
        }
        return text(formatFindings(lintArtifact(source)))
      },
    })

    editor.add({
      name: "preview",
      description:
        "Render an HTML file to a PNG with headless Chromium and return the image so you can inspect the real result. Use once at the end of a build, not in a loop.",
      input: {
        type: "object",
        properties: {
          path: { type: "string", description: "HTML file to render, relative to the working directory." },
          width: { type: "number", description: "Viewport width in CSS px (default 1440)." },
          height: { type: "number", description: "Viewport height in CSS px (default 900; raise it for long pages)." },
          scale: { type: "number", description: "Device scale factor, 1–2 (default 1)." },
        },
        required: ["path"],
        additionalProperties: false,
      },
      options: { namespace: "design", codemode: true },
      execute: async (raw: unknown, context: ExecuteContext) => {
        const input = raw as { path: string; width?: number; height?: number; scale?: number }
        if (context.signal?.aborted) throw new Error("Preview cancelled.")
        const shot = await renderPreview({
          file: resolve(input.path),
          width: input.width,
          height: input.height,
          scale: input.scale,
        })
        return {
          content: [
            {
              type: "text" as const,
              text: "Rendered " + input.path + " at " + shot.width + "×" + shot.height + " (" + Math.round(shot.bytes / 1024) + " KB).",
            },
            {
              type: "file" as const,
              uri: pathToFileURL(shot.path).href,
              mime: "image/png",
              name: "design-preview.png",
            },
          ],
          metadata: { path: shot.path, width: shot.width, height: shot.height },
        }
      },
    })
  })
}
