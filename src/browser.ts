import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import puppeteer, { type Browser, type Page } from "puppeteer-core"

const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.CHROMIUM_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/opt/google/chrome/chrome",
].filter(Boolean) as string[]

export function findBrowser(): string | undefined {
  return CANDIDATES.find((candidate) => existsSync(candidate))
}

export interface PageSession {
  browser: Browser
  page: Page
  close(): Promise<void>
}

export interface OpenPageOptions {
  url?: string
  file?: string
  width?: number
  height?: number
  scale?: number
  disableAnimations?: boolean
  waitUntil?: "load" | "domcontentloaded" | "networkidle0" | "networkidle2"
  timeoutMs?: number
}

export async function openPage(options: OpenPageOptions): Promise<PageSession> {
  const exe = findBrowser()
  if (!exe) throw new Error("No Chromium/Chrome binary found. Set CHROME_PATH or install chromium.")
  const width = Math.max(320, Math.min(3840, Math.round(options.width ?? 1440)))
  const height = Math.max(320, Math.min(6000, Math.round(options.height ?? 900)))
  const scale = Math.max(1, Math.min(2, options.scale ?? 1))
  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--font-render-hinting=none"],
  })
  const page = await browser.newPage()
  await page.setViewport({ width, height, deviceScaleFactor: scale })
  if (options.disableAnimations) {
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }])
  }
  const url = options.file ? pathToFileURL(resolve(options.file)).href : options.url
  if (!url) throw new Error("openPage requires either file or url.")
  await page.goto(url, { waitUntil: options.waitUntil ?? "load", timeout: options.timeoutMs ?? 30000 })
  return { browser, page, close: async () => { await browser.close() } }
}

export async function screenshotPage(session: PageSession, options: { fullPage?: boolean; path?: string } = {}): Promise<{ path: string; bytes: number }> {
  const dir = join(tmpdir(), "opencode-design")
  mkdirSync(dir, { recursive: true })
  const out = options.path ?? join(mkdtempSync(join(dir, "shot-")), "capture.png")
  const buf = await session.page.screenshot({ path: out, fullPage: options.fullPage ?? false, type: "png" })
  return { path: out, bytes: buf.length }
}

export function writeTempFile(name: string, contents: Buffer | string): string {
  const dir = join(tmpdir(), "opencode-design")
  mkdirSync(dir, { recursive: true })
  const out = join(mkdtempSync(join(dir, "tmp-")), name)
  writeFileSync(out, contents)
  return out
}
