import { test } from "node:test"
import assert from "node:assert/strict"
import { parseTokens, auditTokens, parseRootBlock } from "../src/tokens.ts"

test("parses :root variables", () => {
  const css = ":root { --bg: #fff; --fg: #111; --accent: oklch(60% 0.2 25); }"
  const t = parseTokens(css)
  assert.equal(t["--bg"], "#fff")
  assert.equal(t["--accent"], "oklch(60% 0.2 25)")
})

test("parseRootBlock extracts the block", () => {
  const css = "body{color:red}:root{--x:1} .a{color:blue}"
  const b = parseRootBlock(css)
  assert.equal(b, ":root{--x:1}")
})

test("flags hue-based names and missing core tokens", () => {
  const css = ":root { --blue-500: #3b82f6; }"
  const t = parseTokens(css)
  const a = auditTokens(t, css)
  assert.ok(a.findings.some((f) => /Hue-based/.test(f)))
  assert.ok(a.findings.some((f) => /Missing core token/.test(f)))
  assert.ok(a.score < 100)
})

test("accepts a clean token set", () => {
  const css = ":root { --bg: #ffffff; --fg: #111111; --surface: #ffffff; --muted: #555555; --border: #dddddd; --accent: #2563eb; }"
  const t = parseTokens(css)
  const a = auditTokens(t, css)
  assert.equal(a.findings.length, 0)
  assert.equal(a.score, 100)
})
