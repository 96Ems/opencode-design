import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { addMemory, clearMemory, loadMemory, memoryPath, saveMemory } from "../src/memory.ts"

test("round-trips memory in a temp workspace", () => {
  const dir = mkdtempSync(join(tmpdir(), "mem-"))
  const prev = process.cwd()
  process.chdir(dir)
  try {
    clearMemory()
    addMemory("rule", "never use gradients on cards")
    addMemory("preference", "radius: 8px")
    const m = loadMemory()
    assert.equal(m.rules.length, 1)
    assert.equal(m.preferences["radius"], "8px")
    assert.ok(m.rules[0].text.includes("gradients"))
  } finally {
    process.chdir(prev)
    rmSync(dir, { recursive: true, force: true })
  }
})
