import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { text } from "./shared.js"
import { formatFindings, lintArtifact } from "../lint.js"

export function registerLintTool(editor: any, ctx: any) {
  editor.add({
    name: "lint",
    description: "Lint an HTML artifact for AI-design tells (P0 regressions: indigo accent, trust gradients, emoji icons, left-border cards, invented metrics, filler copy, scrollIntoView). Returns findings with fixes.",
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
        try { source = readFileSync(resolve(path), "utf8") }
        catch (error) { return text("Cannot read " + path + ": " + (error instanceof Error ? error.message : String(error))) }
      }
      return text(formatFindings(lintArtifact(source!)))
    },
  })
}
