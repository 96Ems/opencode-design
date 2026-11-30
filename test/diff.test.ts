import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { PNG } from "pngjs"

const hasChrome = !!process.env.CHROME_PATH || existsSync("/usr/bin/chromium")
const maybe = hasChrome ? test : test.skip

maybe("renders a pixel diff between two files", async () => {
  const { renderDiff } = await import("../src/diff.ts")
  const r = await renderDiff({
    before: "/tmp/opencode/design-test/card.html",
    after: "/tmp/opencode/design-test/card.html",
    width: 400,
    height: 300,
  })
  assert.equal(r.percent, 0)
  assert.ok(r.diffPath.endsWith(".png"))
  // decode to ensure valid png
  const { readFileSync } = await import("node:fs")
  const png = PNG.sync.read(readFileSync(r.diffPath))
  assert.equal(png.width, r.width)
})
