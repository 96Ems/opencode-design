import { text } from "./shared.js"
import { craftSections, readCraft, readDirections } from "../content.js"

export function registerCraftTool(editor: any, ctx: any, sections: string[]) {
  editor.add({
    name: "craft",
    description: "Read a universal design-craft rulebook (typography, color, anti-ai-slop, state coverage, motion, accessibility, RTL, forms, UX laws) or the visual direction library. Read the section before designing that dimension.",
    input: {
      type: "object",
      properties: {
        section: { type: "string", enum: [...sections, "all"], description: "Craft section to read. Use 'all' for the full rulebook." },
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
}
