import { text } from "./shared.js"
import { DESIGN_SYSTEMS, findDesignSystem, readDesignSystem, rootTokens } from "../content.js"

export const BINDING_PREFIX = "design-system:"

export function bindingKey(sessionID: string) { return BINDING_PREFIX + sessionID }

export async function getBinding(ctx: any, sessionID: string) {
  const value = await ctx.storage.get(bindingKey(sessionID))
  if (!value || typeof value !== "object") return undefined
  const id = (value as { id?: unknown }).id
  return typeof id === "string" ? findDesignSystem(id) : undefined
}

const NL = String.fromCharCode(10)
const BT = String.fromCharCode(96)

export function bindingBlock(id: string): string | undefined {
  const system = readDesignSystem(id)
  if (!system) return undefined
  const tokens = system.tokens ? rootTokens(system.tokens) : ""
  return [
    '<active-design-system id="' + system.entry.id + '">',
    "Brand: " + system.entry.name + " - " + system.entry.category + ".",
    "These tokens are a persistent visual contract. Bind them in :root on every turn,",
    "do not introduce raw hex outside :root, and do not swap the palette on a later turn.",
    "",
    BT + BT + BT + "css",
    tokens,
    BT + BT + BT,
    "</active-design-system>",
  ].join(NL)
}

export function registerSystemTool(editor: any, ctx: any) {
  editor.add({
    name: "system",
    description: "Browse, inspect, and bind the bundled brand design systems (152 packages with DESIGN.md + tokens.css). 'use' binds a system to this session so its tokens are injected on every turn.",
    input: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "show", "use", "clear"] },
        id: { type: "string", description: "Design system id, e.g. linear-app, stripe, editorial." },
        query: { type: "string", description: "Optional filter for 'list'." },
      },
      required: ["action"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown, context: any) => {
      const input = raw as { action: string; id?: string; query?: string }
      if (input.action === "list") {
        const query = input.query?.toLowerCase()
        const rows = DESIGN_SYSTEMS.filter((s) => !query || s.id.includes(query) || s.name.toLowerCase().includes(query) || s.category.toLowerCase().includes(query))
        const byCategory = new Map<string, typeof rows>()
        for (const row of rows) { const list = byCategory.get(row.category) ?? []; list.push(row); byCategory.set(row.category, list) }
        const lines = [rows.length + " design systems.", ""]
        for (const [category, list] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
          lines.push("## " + category)
          lines.push(list.map((s) => "- " + s.id + " - " + s.name).join(NL))
          lines.push("")
        }
        return text(lines.join(NL))
      }
      if (input.action === "show") {
        if (!input.id) return text("Provide an id. Use action 'list' to browse.")
        const system = readDesignSystem(input.id)
        if (!system) return text('Unknown design system "' + input.id + '". Use action list.')
        return text(["# " + system.entry.name + " (" + system.entry.id + ")", "Category: " + system.entry.category, "", system.design, "", "## tokens.css", "", BT + BT + BT + "css", system.tokens ?? "/* no tokens.css */", BT + BT + BT].join(NL))
      }
      if (input.action === "use") {
        if (!input.id) return text("Provide an id. Use action 'list' to browse.")
        const system = findDesignSystem(input.id)
        if (!system) return text('Unknown design system "' + input.id + '". Use action list.')
        await ctx.storage.set(bindingKey(context.sessionID), { id: system.id })
        const block = bindingBlock(system.id)
        return text('Bound "' + system.name + '" (' + system.id + ") to this session. Its tokens will be injected on every turn." + NL + NL + (block ?? ""))
      }
      await ctx.storage.remove(bindingKey(context.sessionID))
      return text("Design-system binding cleared for this session.")
    },
  })
}
