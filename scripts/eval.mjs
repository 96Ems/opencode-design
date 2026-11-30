import { readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { lintArtifact } from "../src/lint.ts"

const root = dirname(fileURLToPath(import.meta.url)) + "/.."
const cases = [
  { file: "eval/fixtures/bad.html", expectP0Min: 4 },
  { file: "eval/fixtures/clean.html", expectP0Min: 0 },
]
let failed = 0
for (const c of cases) {
  const html = readFileSync(join(root, c.file), "utf8")
  const findings = lintArtifact(html)
  const p0 = findings.filter((f) => f.severity === "P0").length
  const ok = p0 >= c.expectP0Min && (c.expectP0Min === 0 ? p0 === 0 : true)
  console.log((ok ? "PASS" : "FAIL") + " " + c.file + " P0=" + p0)
  if (!ok) failed++
}
console.log(failed === 0 ? "\nAll eval cases passed." : "\n" + failed + " case(s) failed.")
process.exit(failed === 0 ? 0 : 1)
