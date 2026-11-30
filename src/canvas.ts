import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"

import { workspaceRoot } from "./tools/shared.js"
import { text } from "./tools/shared.js"

const NL = String.fromCharCode(10)

export interface CanvasFrame {
  path: string
  label?: string
  width?: number
  height?: number
}

export function discoverHtml(root: string): string[] {
  const out: string[] = []
  function walk(dir: string) {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry === ".git" || entry === ".design") continue
      const full = join(dir, entry)
      const st = statSync(full)
      if (st.isDirectory()) walk(full)
      else if (entry.endsWith(".html")) out.push(full)
    }
  }
  walk(root)
  return out
}

export function buildCanvas(options: { files?: string[]; dir?: string; title?: string; width?: number; height?: number }): { path: string; count: number } {
  const root = workspaceRoot()
  const files = options.files?.length
    ? options.files.map((f) => resolve(f))
    : discoverHtml(options.dir ? resolve(options.dir) : root)
  const frameW = options.width ?? 1280
  const frameH = options.height ?? 800
  const cardW = 420
  const scale = cardW / frameW
  const title = options.title ?? "Design canvas"
  const frames = files.map((f, i) => {
    const rel = relative(root, f)
    return { path: rel, label: rel }
  })
  const html = [
    "<!doctype html>",
    "<html><head><meta charset=\"utf-8\"><title>" + title + "</title>",
    "<style>",
    "body{margin:0;font-family:system-ui,sans-serif;background:#0b0d10;color:#e6e8eb}",
    "header{padding:24px 32px;border-bottom:1px solid #1f2329;display:flex;align-items:center;justify-content:space-between}",
    "h1{margin:0;font-size:20px;font-weight:600}",
    ".meta{color:#8a9099;font-size:13px}",
    "main{padding:32px;display:grid;grid-template-columns:repeat(auto-fill,minmax(" + cardW + "px,1fr));gap:24px}",
    ".card{background:#14181e;border:1px solid #1f2329;border-radius:12px;overflow:hidden}",
    ".card h2{margin:0;padding:12px 16px;font-size:13px;font-weight:500;border-bottom:1px solid #1f2329;display:flex;justify-content:space-between;gap:8px}",
    ".card h2 span{color:#8a9099;font-weight:400}",
    ".frame{position:relative;height:" + Math.round(frameH * scale) + "px;overflow:hidden;background:#fff}",
    ".frame iframe{position:absolute;top:0;left:0;width:" + frameW + "px;height:" + frameH + "px;border:0;transform:scale(" + scale.toFixed(4) + ");transform-origin:top left}",
    ".actions{padding:10px 16px;display:flex;gap:8px}",
    ".actions a{color:#8ab4ff;font-size:12px;text-decoration:none}",
    "</style></head><body>",
    "<header><h1>" + title + "</h1><span class=\"meta\">" + frames.length + " frames - " + frameW + "x" + frameH + "</span></header>",
    "<main>",
    ...frames.map((f) => [
      "<article class=\"card\">",
      "<h2>" + f.label + " <span>" + f.path + "</span></h2>",
      "<div class=\"frame\"><iframe src=\"" + f.path + "\" loading=\"lazy\" sandbox=\"allow-scripts allow-same-origin\"></iframe></div>",
      "<div class=\"actions\"><a href=\"" + f.path + "\" target=\"_blank\">open</a></div>",
      "</article>",
    ].join("")),
    "</main></body></html>",
  ].join(NL)
  const outDir = join(workspaceRoot(), ".design")
  mkdirSync(outDir, { recursive: true })
  const out = join(outDir, "canvas.html")
  writeFileSync(out, html, "utf8")
  writeFileSync(join(outDir, "canvas.json"), JSON.stringify({ title, frameW, frameH, frames }, null, 2) + NL, "utf8")
  return { path: out, count: frames.length }
}


const NLC = String.fromCharCode(10)
export function registerCanvasTool(editor: any, ctx: any) {
  editor.add({
    name: "canvas",
    description: "Build a contact-sheet HTML canvas of HTML artifacts (frames in a grid) for side-by-side review. Opens with browser.preview.",
    input: {
      type: "object",
      properties: {
        files: { type: "array", items: { type: "string" }, description: "HTML files to include." },
        dir: { type: "string", description: "Directory to scan for *.html (default: workspace)." },
        title: { type: "string" },
        width: { type: "number", description: "Frame width (default 1280)." },
        height: { type: "number", description: "Frame height (default 800)." },
      },
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as any
      const r = buildCanvas({ files: input.files, dir: input.dir, title: input.title, width: input.width, height: input.height })
      return text("Canvas with " + r.count + " frames written to " + r.path + ". Open it with browser.preview.")
    },
  })
}
