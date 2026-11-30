import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { openPage, screenshotPage } from "./browser.js"
import { workspaceRoot } from "./tools/shared.js"
import { text } from "./tools/shared.js"

const NL = String.fromCharCode(10)

export interface BrandResult {
  url: string
  title: string | null
  colors: Array<{ value: string; count: number }>
  fonts: Array<{ value: string; count: number }>
  radii: Array<{ value: string; count: number }>
  logoSnippet: string | null
  metaDescription: string | null
  tokens: string
  screenshots: { desktop: string; mobile: string }
  summary: string
}

export async function extractBrand(options: { url: string; width?: number; height?: number }): Promise<BrandResult> {
  const width = options.width ?? 1440
  const height = options.height ?? 900
  const session = await openPage({ url: options.url, width, height, disableAnimations: true })
  try {
    const data = await session.page.evaluate(() => {
      const add = (m: Map<string, number>, v: string | null) => {
        if (!v || v === "rgba(0, 0, 0, 0)" || v === "transparent") return
        m.set(v, (m.get(v) ?? 0) + 1)
      }
      const colors = new Map<string, number>()
      const fonts = new Map<string, number>()
      const radii = new Map<string, number>()
      const els = Array.from(document.querySelectorAll("*")).slice(0, 1200)
      for (const el of els) {
        const cs = getComputedStyle(el as Element)
        add(colors, cs.backgroundColor)
        add(colors, cs.color)
        add(colors, cs.borderColor)
        add(fonts, cs.fontFamily)
        add(radii, cs.borderRadius)
      }
      const top = (m: Map<string, number>, n: number) =>
        [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([value, count]) => ({ value, count }))
      const logoEl =
        document.querySelector("header img, header svg, [class*='logo'] img, [class*='logo'] svg, a[href='/'] img, a[href='/'] svg") ||
        null
      return {
        title: document.title || null,
        lang: document.documentElement.lang || null,
        metaDescription: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
        colors: top(colors, 12),
        fonts: top(fonts, 6),
        radii: top(radii, 6),
        logoSnippet: logoEl ? (logoEl as Element).outerHTML.slice(0, 600) : null,
      }
    })

    await session.page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 })
    const mobileShot = await screenshotPage(session, { fullPage: false })
    await session.page.setViewport({ width, height, deviceScaleFactor: 1 })
    const desktopShot = await screenshotPage(session, { fullPage: false })

    const outDir = join(workspaceRoot(), ".design")
    mkdirSync(outDir, { recursive: true })
    const brand = {
      url: options.url,
      extractedAt: new Date().toISOString(),
      ...data,
      screenshots: { desktop: desktopShot.path, mobile: mobileShot.path },
    }
    writeFileSync(join(outDir, "brand.json"), JSON.stringify(brand, null, 2) + NL, "utf8")

    const topColor = data.colors[0]?.value ?? "#ffffff"
    const topText = data.colors.find((c) => c.value !== topColor)?.value ?? "#111111"
    const accentCandidate =
      data.colors.find((c) => /rgb\((?!0, 0, 0|255, 255, 255)/.test(c.value) && c.value !== topColor && c.value !== topText)?.value ?? "#2563eb"
    const topFont = data.fonts[0]?.value ?? "system-ui, sans-serif"
    const topRadius = data.radii[0]?.value ?? "8px"
    const tokens = [
      ":root {",
      "  --bg: " + topColor + ";",
      "  --surface: " + topColor + ";",
      "  --fg: " + topText + ";",
      "  --muted: " + topText + ";",
      "  --border: " + topText + ";",
      "  --accent: " + accentCandidate + ";",
      "  --font-display: " + topFont + ";",
      "  --font-body: " + topFont + ";",
      "  --radius: " + topRadius + ";",
      "}",
      "",
      "/* Extracted heuristically. Refine against the real brand guidelines. */",
    ].join(NL)
    writeFileSync(join(outDir, "brand-tokens.css"), tokens + NL, "utf8")

    const summary = [
      "Brand extracted from " + options.url,
      "Title: " + (data.title ?? "(none)"),
      "Top colours: " + data.colors.slice(0, 6).map((c) => c.value).join(", "),
      "Top fonts: " + data.fonts.slice(0, 3).map((f) => f.value).join(" | "),
      "Top radii: " + data.radii.slice(0, 4).map((r) => r.value).join(", "),
      "Screenshots: " + desktopShot.path + ", " + mobileShot.path,
      "Tokens written to .design/brand-tokens.css",
    ].join(NL)

    return {
      url: options.url,
      title: data.title,
      colors: data.colors,
      fonts: data.fonts,
      radii: data.radii,
      logoSnippet: data.logoSnippet,
      metaDescription: data.metaDescription,
      tokens,
      screenshots: { desktop: desktopShot.path, mobile: mobileShot.path },
      summary,
    }
  } finally {
    await session.close()
  }
}


const NLB = String.fromCharCode(10)
export function registerBrandTool(editor: any, ctx: any) {
  editor.add({
    name: "brand",
    description: "Extract a brand system (colours, fonts, radii, logo, screenshots, suggested tokens) from a live URL and write .design/brand.json + brand-tokens.css.",
    input: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL of the reference site." },
        width: { type: "number", description: "Viewport width (default 1440)." },
        height: { type: "number", description: "Viewport height (default 900)." },
      },
      required: ["url"],
      additionalProperties: false,
    },
    options: { namespace: "design", codemode: true },
    execute: async (raw: unknown) => {
      const input = raw as { url: string; width?: number; height?: number }
      const result = await extractBrand(input)
      return text(result.summary + NLB + NLB + result.tokens)
    },
  })
}
