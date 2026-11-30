/**
 * A small, dependency-free port of OpenDesign's artifact linter
 * (apps/daemon/src/lint-artifact.ts, Apache-2.0). It keeps the checks that
 * catch the most common AI-design tells, not every upstream rule.
 */

export type Severity = "P0" | "P1" | "P2"

export interface Finding {
  rule: string
  severity: Severity
  message: string
  fix: string
  sample?: string
}

const INDIGO = ["#6366f1", "#4f46e5", "#4338ca", "#3730a3", "#8b5cf6", "#7c3aed", "#a855f7"]

const SLOP_EMOJI = ["✨", "🚀", "🎯", "⚡", "🔥", "💡", "🌟", "✅", "💯", "🎨", "📈", "🧠"]

const INVENTED_METRIC = [
  /\b\d{1,3}(\.\d+)?\s?[x×]\s?(faster|better|more|cheaper|stronger|higher|lower)\b/i,
  /\b99(\.9+)?\s?%\s?(uptime|reliability|accuracy|satisfaction)\b/i,
  /\b10\s?x\s?(developer|team|productivity)/i,
]

const FILLER = [
  /\blorem ipsum\b/i,
  /\bfeature\s+(one|two|three)\b/i,
  /\bplaceholder\s+(text|content|copy)\b/i,
  /\bsample\s+(content|copy|text)\b/i,
]

const PLACEHOLDER_CDN =
  /https?:\/\/(images\.)?(unsplash\.com|placehold\.co|placekitten\.com|picsum\.photos|loremflickr\.com)/i

const DISPLAY_SANS =
  /(?:^|[,{}])\s*(h1|h2|\.display|\.hero[^,{]*)\s*(?:,[^{]*)?\{[^{}]*font-family\s*:\s*[^;}]*(?:Inter|Roboto|Arial|system-ui|-apple-system)/i

function clip(value: string, max = 120): string {
  const one = value.replace(/\s+/g, " ").trim()
  return one.length > max ? one.slice(0, max) + "…" : one
}

function stripComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "")
}

function stripRoot(css: string): string {
  return css.replace(/:root\s*\{[^}]*\}/g, "")
}

export function lintArtifact(raw: string): Finding[] {
  const findings: Finding[] = []
  const html = stripComments(raw)

  // ── P0: AI-default indigo used as a solid colour outside :root ──────────
  const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1] ?? "")
  const cssOutsideRoot = styleBlocks.map(stripRoot).join("\n")
  const searchable = cssOutsideRoot + "\n" + html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
  for (const hex of INDIGO) {
    const at = searchable.toLowerCase().indexOf(hex)
    if (at >= 0) {
      findings.push({
        rule: "ai-indigo",
        severity: "P0",
        message: "Tailwind indigo/violet used as a solid colour — the most reliable AI-slop tell.",
        fix: "Use the design system's --accent, or derive a brand-appropriate accent in oklch().",
        sample: clip(searchable.slice(Math.max(0, at - 40), at + 40)),
      })
      break
    }
  }

  // ── P0: purple/violet gradient ──────────────────────────────────────────
  const purpleGradient =
    /linear-gradient\([^)]*\b(purple|violet)\b[^)]*\)/i.exec(html) ??
    /linear-gradient\([^)]*(#(?:7c3aed|8b5cf6|a855f7|6366f1|4f46e5))[^)]*\)/i.exec(html)
  if (purpleGradient) {
    findings.push({
      rule: "purple-gradient",
      severity: "P0",
      message: "Purple/violet gradient background — the classic AI hero.",
      fix: "Use a flat surface and let type hierarchy carry the hero.",
      sample: clip(purpleGradient[0]),
    })
  } else if (/linear-gradient\([^)]*\b(blue|cyan)\b[^)]*\)/i.test(html)) {
    const gradient = /linear-gradient\([^)]*\)/gi
    let match: RegExpExecArray | null
    while ((match = gradient.exec(html))) {
      const value = match[0].toLowerCase()
      if (/blue/.test(value) && /cyan/.test(value)) {
        findings.push({
          rule: "trust-gradient",
          severity: "P0",
          message: "Blue→cyan 'trust' gradient — the second most common AI tell.",
          fix: "Use a flat surface, or a gradient that separates real hierarchy levels.",
          sample: clip(match[0]),
        })
        break
      }
    }
  }

  // ── P0: emoji as icons ──────────────────────────────────────────────────
  for (const emoji of SLOP_EMOJI) {
    const re = new RegExp(
      `<(h[1-6]|button|li)[^>]*>[^<]{0,40}${emoji}|<[^>]+class=["'][^"']*icon[^"']*["'][^>]*>[^<]{0,20}${emoji}`,
      "i",
    )
    const match = re.exec(html)
    if (match) {
      findings.push({
        rule: "emoji-icon",
        severity: "P0",
        message: `Emoji "${emoji}" used as a UI or feature icon.`,
        fix: "Use a 1.6–1.8px stroke monoline SVG with currentColor.",
        sample: clip(match[0]),
      })
      break
    }
  }

  // ── P0: rounded card + coloured left border ─────────────────────────────
  const leftAccent = /border-left\s*:\s*[^;{}]*(?:px|em)[^;{}]*;?[^}]*border-radius\s*:\s*(?:[1-9]|0\.[1-9])/i.exec(html) ??
    /border-radius\s*:\s*(?:[1-9]|0\.[1-9])[^;{}]*;[^}]*border-left\s*:\s*[^;{}]*(?:px|em)/i.exec(html)
  if (leftAccent) {
    findings.push({
      rule: "left-border-card",
      severity: "P0",
      message: "Rounded card with a coloured left-border accent — the canonical AI dashboard tile.",
      fix: "Drop either the radius or the left border, and use spacing for grouping.",
      sample: clip(leftAccent[0]),
    })
  }

  // ── P0: sans display face ───────────────────────────────────────────────
  const displaySans = DISPLAY_SANS.exec(html)
  if (displaySans) {
    findings.push({
      rule: "display-sans",
      severity: "P0",
      message: "A heading/display rule uses Inter / Roboto / Arial / system-ui as the display face.",
      fix: "Bind the design system's --font-display, or choose a deliberate display face.",
      sample: clip(displaySans[0]),
    })
  }

  // ── P0: invented metrics ────────────────────────────────────────────────
  const textOnly = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  for (const re of INVENTED_METRIC) {
    const match = re.exec(textOnly)
    if (match) {
      findings.push({
        rule: "invented-metric",
        severity: "P0",
        message: `Invented metric "${clip(match[0], 60)}" with no source.`,
        fix: "Cite a real source, or label the number as a sample/placeholder.",
        sample: clip(match[0]),
      })
      break
    }
  }

  // ── P0: filler copy ─────────────────────────────────────────────────────
  for (const re of FILLER) {
    const match = re.exec(textOnly)
    if (match) {
      findings.push({
        rule: "filler-copy",
        severity: "P0",
        message: `Filler copy "${clip(match[0], 60)}" shipped in the artifact.`,
        fix: "Write real content or a labelled placeholder; an empty section is a composition problem.",
        sample: clip(match[0]),
      })
      break
    }
  }

  // ── P0: scrollIntoView breaks embedded previews ────────────────────────
  if (/scrollIntoView\s*\(/.test(html)) {
    findings.push({
      rule: "scroll-into-view",
      severity: "P0",
      message: "scrollIntoView() breaks embedded/iframe previews.",
      fix: "Use scrollTo() on the scroll container, or set scrollTop directly.",
    })
  }

  // ── P1: ALL CAPS without tracking ──────────────────────────────────────
  const rules = /([^{}]*)\{([^{}]*text-transform\s*:\s*uppercase[^{}]*)\}/gi
  let rule: RegExpExecArray | null
  while ((rule = rules.exec(html))) {
    const body = rule[2] ?? ""
    if (!/letter-spacing\s*:/.test(body)) {
      findings.push({
        rule: "caps-tracking",
        severity: "P1",
        message: "text-transform: uppercase without letter-spacing.",
        fix: "Add letter-spacing: 0.08em to the same rule.",
        sample: clip(rule[1] + " { … }", 90),
      })
      break
    }
    const value = /letter-spacing\s*:\s*(-?[\d.]+)\s*em/i.exec(body)
    if (value && Math.abs(parseFloat(value[1])) < 0.06) {
      findings.push({
        rule: "caps-tracking",
        severity: "P1",
        message: `Uppercase tracking ${value[1]}em is below the 0.06em floor.`,
        fix: "Use 0.06em–0.1em for ALL CAPS.",
        sample: clip(rule[1] + " { … }", 90),
      })
      break
    }
  }

  // ── P1: external placeholder image CDNs ────────────────────────────────
  const cdn = PLACEHOLDER_CDN.exec(html)
  if (cdn) {
    findings.push({
      rule: "placeholder-cdn",
      severity: "P1",
      message: "Placeholder image CDN hotlinked.",
      fix: "Use a project-local asset or an intentional labelled placeholder.",
      sample: clip(cdn[0]),
    })
  }

  // ── P1: too many raw hex values outside :root ──────────────────────────
  const hexes = cssOutsideRoot.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
  if (hexes.length > 12) {
    findings.push({
      rule: "raw-hex",
      severity: "P1",
      message: `${hexes.length} raw hex values outside :root — tokens are not being honoured.`,
      fix: "Move values into :root and reference them with var(--token).",
    })
  }

  // ── P1: accent overuse ─────────────────────────────────────────────────
  const bodyOnly = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
  const accentUses = (bodyOnly.match(/var\(--accent\)/g) ?? []).length
  if (accentUses > 5) {
    findings.push({
      rule: "accent-overuse",
      severity: "P1",
      message: `--accent is used ${accentUses} times in the rendered body.`,
      fix: "Cap at two visible accent uses per screen.",
    })
  }

  // ── P2: sections without a stable anchor ───────────────────────────────
  const sections = html.match(/<section\b[^>]*>/gi) ?? []
  const untagged = sections.filter((tag) => !/data-od-id\s*=/.test(tag)).length
  if (untagged > 0) {
    findings.push({
      rule: "section-anchor",
      severity: "P2",
      message: `${untagged}/${sections.length} <section> elements have no data-od-id.`,
      fix: 'Add data-od-id="kebab-case-id" so regions can be referenced and refined.',
    })
  }

  return findings
}

export function formatFindings(findings: Finding[]): string {
  if (findings.length === 0) {
    return "No findings. The artifact passes the anti-AI-slop lint."
  }
  const count = (severity: Severity) => findings.filter((f) => f.severity === severity).length
  const order: Record<Severity, number> = { P0: 0, P1: 1, P2: 2 }
  const sorted = [...findings].sort((a, b) => order[a.severity] - order[b.severity])
  const lines = [
    `${count("P0")} P0 (must fix), ${count("P1")} P1 (should fix), ${count("P2")} P2 (nice to have).`,
    "",
  ]
  for (const finding of sorted) {
    lines.push(`[${finding.severity}] ${finding.rule} — ${finding.message}`)
    lines.push(`  fix: ${finding.fix}`)
    if (finding.sample) lines.push(`  at:  ${finding.sample}`)
    lines.push("")
  }
  return lines.join("\n").trim()
}
