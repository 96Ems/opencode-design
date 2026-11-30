import { execFile } from "node:child_process"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { promisify } from "node:util"

import { PNG } from "pngjs"
import pixelmatch from "pixelmatch"

import { openPage, screenshotPage } from "./browser.js"
import { workspaceRoot, text } from "./tools/shared.js"

const run = promisify(execFile)

export interface DiffRegion {
  x: number
  y: number
  w: number
  h: number
  changedPixels: number
}

export interface DiffResult {
  diffPath: string
  beforePath: string
  afterPath: string
  width: number
  height: number
  beforeSize: { width: number; height: number }
  afterSize: { width: number; height: number }
  changedPixels: number
  totalPixels: number
  percent: number
  regions: DiffRegion[]
  threshold: number
}

async function renderPng(file: string, width: number, height: number): Promise<Buffer> {
  const session = await openPage({ file: resolve(file), width, height, disableAnimations: true })
  try {
    const shot = await screenshotPage(session, { fullPage: false })
    const { readFileSync } = await import("node:fs")
    return readFileSync(shot.path)
  } finally {
    await session.close()
  }
}

async function gitShow(spec: string): Promise<string> {
  const { stdout } = await run("git", ["show", spec], { cwd: workspaceRoot(), encoding: "buffer", maxBuffer: 10 * 1024 * 1024 } as any)
  const dir = join(tmpdir(), "opencode-design")
  mkdirSync(dir, { recursive: true })
  const { mkdtempSync } = await import("node:fs")
  const out = join(mkdtempSync(join(dir, "rev-")), "revision.html")
  writeFileSync(out, stdout as Buffer)
  return out
}

function decodePng(buf: Buffer): PNG {
  return PNG.sync.read(buf)
}

function padTo(png: PNG, w: number, h: number): PNG {
  if (png.width === w && png.height === h) return png
  const out = new PNG({ width: w, height: h })
  for (let i = 0; i < out.data.length; i++) out.data[i] = 0
  PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0)
  return out
}

function regionsFromDiff(diff: PNG, blockSize = 32): DiffRegion[] {
  const blocks = new Map<string, { x: number; y: number; count: number }>()
  for (let y = 0; y < diff.height; y++) {
    for (let x = 0; x < diff.width; x++) {
      const idx = (y * diff.width + x) * 4
      // pixelmatch writes red-ish diff; treat any non-zero alpha pixel as changed
      if (diff.data[idx + 3] > 0 && (diff.data[idx] > 0 || diff.data[idx + 1] > 0 || diff.data[idx + 2] > 0)) {
        const bx = Math.floor(x / blockSize)
        const by = Math.floor(y / blockSize)
        const key = bx + "," + by
        const b = blocks.get(key) ?? { x: bx * blockSize, y: by * blockSize, count: 0 }
        b.count++
        blocks.set(key, b)
      }
    }
  }
  return [...blocks.values()]
    .filter((b) => b.count > blockSize * blockSize * 0.05)
    .map((b) => ({ x: b.x, y: b.y, w: blockSize, h: blockSize, changedPixels: b.count }))
    .sort((a, b) => b.changedPixels - a.changedPixels)
    .slice(0, 24)
}

export async function renderDiff(options: {
  before?: string
  after?: string
  path?: string
  base?: string
  width?: number
  height?: number
  threshold?: number
  includeAA?: boolean
}): Promise<DiffResult> {
  const width = options.width ?? 1440
  const height = options.height ?? 900
  const threshold = options.threshold ?? 0.1

  let beforeFile = options.before
  let afterFile = options.after
  if (options.path && options.base) {
    beforeFile = await gitShow(options.base + ":" + options.path)
    afterFile = resolve(options.path)
  }
  if (!beforeFile || !afterFile) throw new Error("Provide 'before' and 'after' paths, or 'path' plus 'base' (git ref).")

  const beforeBuf = await renderPng(beforeFile, width, height)
  const afterBuf = await renderPng(afterFile, width, height)
  const beforeImg = decodePng(beforeBuf)
  const afterImg = decodePng(afterBuf)

  const w = Math.max(beforeImg.width, afterImg.width)
  const h = Math.max(beforeImg.height, afterImg.height)
  const a = padTo(beforeImg, w, h)
  const b = padTo(afterImg, w, h)
  const diff = new PNG({ width: w, height: h })
  const changedPixels = pixelmatch(a.data, b.data, diff.data, w, h, {
    threshold,
    includeAA: options.includeAA ?? false,
    alpha: 0.15,
    diffColor: [255, 50, 50],
    diffColorAlt: [255, 200, 0],
  })
  const totalPixels = w * h
  const percent = (changedPixels / totalPixels) * 100

  const { mkdtempSync } = await import("node:fs")
  const dir = join(tmpdir(), "opencode-design")
  mkdirSync(dir, { recursive: true })
  const outDir = mkdtempSync(join(dir, "diff-"))
  const diffPath = join(outDir, "diff.png")
  const beforePath = join(outDir, "before.png")
  const afterPath = join(outDir, "after.png")
  writeFileSync(diffPath, PNG.sync.write(diff))
  writeFileSync(beforePath, beforeBuf)
  writeFileSync(afterPath, afterBuf)

  const regions = regionsFromDiff(diff)

  return {
    diffPath,
    beforePath,
    afterPath,
    width: w,
    height: h,
    beforeSize: { width: beforeImg.width, height: beforeImg.height },
    afterSize: { width: afterImg.width, height: afterImg.height },
    changedPixels,
    totalPixels,
    percent,
    regions,
    threshold,
  }
}


import type { PluginContext } from "./tools/shared.js"

export function registerDiffTool(editor: any, ctx: PluginContext) {
  editor.add({
    name: "diff",
    description: "Pixel-diff two rendered HTML revisions. Returns a diff image, changed-pixel percentage, and changed regions. Use 'path' + 'base' (git ref) to diff working tree against HEAD.",
    input: {
      type: "object",
      properties: {
        before: { type: "string", description: "Path to the 'before' HTML file." },
        after: { type: "string", description: "Path to the 'after' HTML file." },
        path: { type: "string", description: "Single file to diff against 'base'." },
        base: { type: "string", description: "Git ref for the 'before' side (e.g. HEAD, HEAD~1)." },
        width: { type: "number", description: "Viewport width (default 1440)." },
        height: { type: "number", description: "Viewport height (default 900)." },
        threshold: { type: "number", description: "Pixelmatch sensitivity 0-1 (default 0.1)." },
      },
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as any
      const result = await renderDiff(input)
      const lines = [
        "Changed pixels: " + result.changedPixels + " / " + result.totalPixels + " (" + result.percent.toFixed(2) + "%)",
        "Threshold: " + result.threshold,
        "Before size: " + result.beforeSize.width + "x" + result.beforeSize.height,
        "After size: " + result.afterSize.width + "x" + result.afterSize.height,
        "Regions (top changed blocks): " + result.regions.length,
        ...result.regions.map((r) => "  - " + r.x + "," + r.y + " " + r.w + "x" + r.h + " (" + r.changedPixels + " px)"),
      ]
      return {
        content: [
          { type: "text" as const, text: lines.join("\n") },
          { type: "file" as const, uri: (await import("node:url")).pathToFileURL(result.diffPath).href, mime: "image/png", name: "design-diff.png" },
        ],
        metadata: { diffPath: result.diffPath, beforePath: result.beforePath, afterPath: result.afterPath, changedPixels: result.changedPixels, percent: result.percent },
      }
    },
  })
}
