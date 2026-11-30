import { existsSync } from "node:fs"
import { resolve } from "node:path"

import { findBrowser, openPage, screenshotPage } from "./browser.js"

export function findBrowserExport() {
  return findBrowser()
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
  const file = resolve(options.file)
  if (!existsSync(file)) throw new Error("File not found: " + file)
  const width = Math.max(320, Math.min(3840, Math.round(options.width ?? 1440)))
  const height = Math.max(320, Math.min(6000, Math.round(options.height ?? 900)))
  const scale = Math.max(1, Math.min(2, options.scale ?? 1))
  const session = await openPage({ file, width, height, scale, disableAnimations: true })
  try {
    const shot = await screenshotPage(session, { fullPage: false })
    return { path: shot.path, width, height, bytes: shot.bytes }
  } finally {
    await session.close()
  }
}
