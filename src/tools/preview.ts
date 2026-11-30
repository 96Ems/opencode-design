import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { text } from "./shared.js"
import { renderPreview } from "../preview.js"

export function registerPreviewTool(editor: any, ctx: any) {
  editor.add({
    name: "preview",
    description: "Render an HTML file to a PNG with headless Chromium and return the image so you can inspect the real result. Use once at the end of a build, not in a loop.",
    input: {
      type: "object",
      properties: {
        path: { type: "string", description: "HTML file to render, relative to the working directory." },
        width: { type: "number", description: "Viewport width in CSS px (default 1440)." },
        height: { type: "number", description: "Viewport height in CSS px (default 900; raise for long pages)." },
        scale: { type: "number", description: "Device scale factor, 1-2 (default 1)." },
      },
      required: ["path"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown, context: any) => {
      const input = raw as { path: string; width?: number; height?: number; scale?: number }
      if (context.signal?.aborted) throw new Error("Preview cancelled.")
      const shot = await renderPreview({ file: resolve(input.path), width: input.width, height: input.height, scale: input.scale })
      return {
        content: [
          { type: "text" as const, text: "Rendered " + input.path + " at " + shot.width + "×" + shot.height + " (" + Math.round(shot.bytes / 1024) + " KB)." },
          { type: "file" as const, uri: pathToFileURL(shot.path).href, mime: "image/png", name: "design-preview.png" },
        ],
        metadata: { path: shot.path, width: shot.width, height: shot.height },
      }
    },
  })
}
