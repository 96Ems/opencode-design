import { execFile } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { promisify } from "node:util"
import { pathToFileURL } from "node:url"

const run = promisify(execFile)

const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.CHROMIUM_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/opt/google/chrome/chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean) as string[]

export function findBrowser(): string | undefined {
  return CANDIDATES.find((candidate) => existsSync(candidate))
}

export interface PreviewResult {
  path: string
  width: number
  height: number
  bytes: number
}

export async function renderPreview(options: {
  file: string
  width?: number
  height?: number
  scale?: number
}): Promise<PreviewResult> {
  const browser = findBrowser()
  if (!browser) {
    throw new Error(
      "No Chromium/Chrome binary found. Set CHROME_PATH or install chromium to use design_preview.",
    )
  }
  const file = resolve(options.file)
  if (!existsSync(file)) throw new Error(`File not found: ${file}`)

  const width = clamp(options.width ?? 1440, 320, 3840)
  const height = clamp(options.height ?? 900, 320, 6000)
  const scale = clamp(options.scale ?? 1, 1, 2)

  const dir = join(tmpdir(), "opencode-design")
  mkdirSync(dir, { recursive: true })
  const out = join(mkdtempSync(join(dir, "shot-")), "preview.png")

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    "--force-device-scale-factor=" + scale,
    "--virtual-time-budget=3000",
    "--run-all-compositor-stages-before-draw",
    `--window-size=${width},${height}`,
    `--screenshot=${out}`,
    pathToFileURL(file).href,
  ]

  await run(browser, args, { timeout: 45_000, maxBuffer: 4 * 1024 * 1024 })
  if (!existsSync(out)) throw new Error("Chromium did not write a screenshot.")
  return { path: out, width, height, bytes: statSync(out).size }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}
