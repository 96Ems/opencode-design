import { test } from "node:test"
import assert from "node:assert/strict"
import { lintArtifact } from "../src/lint.ts"

const slop = `<!doctype html><html><head><meta charset="utf-8"><style>
:root{--bg:#fff;--fg:#111;--accent:#c2410c}
body{font-family:Georgia,serif;margin:0}
.hero{background:linear-gradient(90deg,#8b5cf6,#3b82f6);padding:80px 40px}
h1{font-size:56px;letter-spacing:-0.02em;margin:0}
.card{border-left:4px solid #6366f1;border-radius:12px;padding:16px;background:#fafafa}
.kicker{text-transform:uppercase;font-size:12px}
</style></head><body>
<section class="hero"><h1>Ship 10x faster</h1><p>🚀 Amazing product</p></section>
<section class="card"><span class="kicker">features</span><p>Lorem ipsum dolor sit amet.</p></section>
</body></html>`

test("detects the canonical P0 tells", () => {
  const f = lintArtifact(slop)
  const rules = f.map((x) => x.rule)
  for (const r of ["ai-indigo", "purple-gradient", "left-border-card", "invented-metric", "filler-copy"]) {
    assert.ok(rules.includes(r), "missing " + r)
  }
  assert.ok(f.some((x) => x.severity === "P0"))
})

test("a clean artifact has no P0", () => {
  const clean = `<!doctype html><html><head><meta charset="utf-8"><style>:root{--bg:#fff;--fg:#111;--accent:#c2410c} h1{font-family:Georgia,serif;font-size:48px;letter-spacing:-0.02em} .kicker{text-transform:uppercase;letter-spacing:0.08em}</style></head><body><section data-od-id="hero"><h1>Hello</h1></section></body></html>`
  const f = lintArtifact(clean)
  assert.equal(f.filter((x) => x.severity === "P0").length, 0)
})

test("flags scrollIntoView", () => {
  const f = lintArtifact("<script>el.scrollIntoView()</script>")
  assert.ok(f.some((x) => x.rule === "scroll-into-view"))
})
