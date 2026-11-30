import { craftSections } from "../content.js"
import { registerCraftTool } from "./craft.js"
import { registerSystemTool, BINDING_PREFIX, bindingKey, getBinding, bindingBlock } from "./system.js"
import { registerLintTool } from "./lint.js"
import { registerPreviewTool } from "./preview.js"
import { registerMemoryTool } from "../memory.js"
import { registerTokensTool } from "../tokens.js"
import { registerAuditTool } from "../audit.js"
import { registerDiffTool } from "../diff.js"
import { registerBrandTool } from "../brand.js"
import { registerAssetsTool } from "../assets.js"
import { registerCanvasTool } from "../canvas.js"

export { BINDING_PREFIX, bindingKey, getBinding, bindingBlock }

export async function registerTools(ctx: any) {
  const sections = [...craftSections(), "directions"]
  return ctx.tool.transform((editor: any) => {
    editor.namespace({
      name: "design",
      description: "Design craft, brand systems, artifact linting, rendered previews, accessibility audit, visual diff, tokens, brand extraction, assets, canvas and project memory.",
    })
    registerCraftTool(editor, ctx, sections)
    registerSystemTool(editor, ctx)
    registerLintTool(editor, ctx)
    registerPreviewTool(editor, ctx)
    registerMemoryTool(editor, ctx)
    registerTokensTool(editor, ctx)
    registerAuditTool(editor, ctx)
    registerDiffTool(editor, ctx)
    registerBrandTool(editor, ctx)
    registerAssetsTool(editor, ctx)
    registerCanvasTool(editor, ctx)
  })
}
