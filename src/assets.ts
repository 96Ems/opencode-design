import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

import { workspaceRoot } from "./tools/shared.js"
import { text, readFileSafe } from "./tools/shared.js"

const run = promisify(execFile)
const NL = String.fromCharCode(10)

const PLACEHOLDER = /https?:\/\/(images\.)?(unsplash\.com|placehold\.co|placekitten\.com|picsum\.photos|loremflickr\.com)/i

export interface AssetPlanItem {
  name: string
  role?: string
  prompt: string
  ratio?: string
  size?: string
}

export async function planAssets(items: AssetPlanItem[]): Promise<{ path: string; manifest: any; summary: string }> {
  const dir = join(workspaceRoot(), ".design")
  mkdirSync(dir, { recursive: true })
  const manifest = {
    version: 1,
    generated: new Date().toISOString(),
    assets: items.map((it) => ({
      name: it.name,
      role: it.role ?? "image",
      ratio: it.ratio ?? "16:9",
      size: it.size ?? "1600x900",
      prompt:
        it.prompt +
        " Photographic realism only if appropriate; otherwise a clean editorial illustration. " +
        "No watermarks, no text baked into the image, no look-alike of a real person or brand.",
      filename: it.name.replace(/[^a-z0-9._-]/gi, "-").toLowerCase() + ".webp",
    })),
  }
  const path = join(dir, "assets.json")
  writeFileSync(path, JSON.stringify(manifest, null, 2) + NL, "utf8")
  const summary = [
    "Planned " + manifest.assets.length + " assets in .design/assets.json.",
    "Generate each with the image tool, save into the project, reference with a relative path.",
    ...manifest.assets.map((a) => "- " + a.filename + " (" + a.ratio + "): " + a.prompt.slice(0, 120) + "..."),
  ].join(NL)
  return { path, manifest, summary }
}

export async function optimizeAssets(options: {
  files: string[]
  format?: "webp" | "avif" | "png" | "jpg"
  width?: number
  quality?: number
}): Promise<{ results: Array<{ input: string; output: string; before: number; after: number }>; summary: string }> {
  const format = options.format ?? "webp"
  const results: Array<{ input: string; output: string; before: number; after: number }> = []
  for (const f of options.files) {
    const src = resolve(f)
    if (!existsSync(src)) continue
    const out = src.replace(/\.[^.]+$/, "") + "-opt." + format
    const args = [src, "-strip"]
    if (options.width) args.push("-resize", options.width + "x>")
    if (options.quality) args.push("-quality", String(options.quality))
    args.push(out)
    try {
      await run("magick", args)
      const { statSync } = await import("node:fs")
      results.push({ input: src, output: out, before: statSync(src).size, after: statSync(out).size })
    } catch (e) {
      results.push({ input: src, output: out, before: 0, after: 0 })
    }
  }
  const summary = results.map((r) => r.input + " -> " + r.output + " (" + Math.round(r.before / 1024) + "KB -> " + Math.round(r.after / 1024) + "KB)").join(NL)
  return { results, summary }
}

export function checkAssets(html: string): { issues: string[] } {
  const issues: string[] = []
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? []
  for (const tag of imgTags) {
    if (!/\salt\s*=/.test(tag)) issues.push("img without alt: " + tag.slice(0, 80))
    const src = /\bsrc\s*=\s*["']([^"']+)["']/.exec(tag)?.[1]
    if (src && PLACEHOLDER.test(src)) issues.push("placeholder CDN: " + src)
  }
  const hotlinks = html.match(/https?:\/\/[^"')\s]+\.(png|jpe?g|webp|gif|svg)/gi) ?? []
  for (const u of hotlinks) {
    if (PLACEHOLDER.test(u)) issues.push("hotlinked image: " + u)
  }
  return { issues }
}


const NLA = String.fromCharCode(10)
export function registerAssetsTool(editor: any, ctx: any) {
  editor.add({
    name: "assets",
    description: "Plan an asset list with art-directed prompts, optimize images (ImageMagick), or check an HTML file for missing alt / placeholder CDNs.",
    input: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["plan", "optimize", "check"] },
        items: { type: "array", description: "For 'plan': array of {name, role, prompt, ratio, size}." },
        files: { type: "array", items: { type: "string" }, description: "For 'optimize': file paths." },
        format: { type: "string", enum: ["webp", "avif", "png", "jpg"] },
        width: { type: "number" },
        quality: { type: "number" },
        path: { type: "string", description: "For 'check': HTML file." },
        html: { type: "string", description: "For 'check': inline HTML." },
      },
      required: ["action"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as any
      if (input.action === "plan") {
        const items = Array.isArray(input.items) ? input.items : []
        const r = await planAssets(items)
        return text(r.summary)
      }
      if (input.action === "optimize") {
        const files = Array.isArray(input.files) ? input.files : []
        const r = await optimizeAssets({ files, format: input.format, width: input.width, quality: input.quality })
        return text(r.summary || "No files processed.")
      }
      const source = input.html ?? (input.path ? readFileSafe(input.path) : undefined)
      if (!source) return text("Provide 'path' or 'html'.")
      const r = checkAssets(source)
      return text(r.issues.length ? r.issues.join(NLA) : "No asset issues.")
    },
  })
}
