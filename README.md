# opencode-design

A design agent for [OpenCode](https://opencode.ai): the reusable core of
[OpenDesign](https://github.com/nexu-io/open-design) — its design charter, craft
rulebooks, brand design systems, anti-AI-slop linter and rendered previews —
packaged as an OpenCode plugin, because the OpenDesign desktop app does not ship
for Linux yet.

It is not a reimplementation of the OpenDesign workspace (no canvas, no
collaboration, no media pipeline). It gives your terminal agent the part that
actually changes the output: the design knowledge and the verification loop.

## What you get

| Surface | Contents |
|---|---|
| `design` agent | Senior product designer charter: clarify → lock direction → build → lint → render → refine |
| 18 skills | `design-brief`, `taste-skill`, `frontend-design`, `image-to-code-skill`, `redesign-skill`, `brand-extract`, `minimalist-skill`, `brutalist-skill`, `soft-skill`, `emil-design-eng`, `deck-swiss-international`, `deck-open-slide-canvas`, `web-clone`, `motion-design`, `animate`, `impeccable-design-polish`, `web-design-guidelines`, `gpt-tasteskill` |
| 11 craft rulebooks | typography (+ hierarchy, editorial), colour, anti-AI-slop, state coverage, animation discipline, accessibility, RTL/bidi, form validation, laws of UX |
| 152 design systems | `DESIGN.md` + `tokens.css` for Linear, Stripe, Vercel, Notion, Apple, Claude, Raycast, Supabase, editorial, brutalist, glassmorphism, mission-control, trading-terminal… |
| 5 directions | A concrete palette + font stack + layout posture when there is no brand |
| 11 tools | `design_craft`, `design_system`, `design_lint`, `design_preview`, `design_audit`, `design_diff`, `design_tokens`, `design_brand`, `design_assets`, `design_canvas`, `design_memory` |
| 10 commands | `/design`, `/critique`, `/redesign`, `/slides`, `/ds`, `/audit`, `/diff`, `/remember`, `/canvas`, `/brand` |

Skills carry the craft sections their frontmatter opts into, so a skill that
only needs typography does not pay for colour and motion tokens.

## Install

```bash
git clone https://github.com/96Ems/opencode-design ~/src/opencode-design
cd ~/src/opencode-design && npm install
```

Register it in `~/.config/opencode/opencode.json` (global) or
`opencode.json` (project):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/home/you/src/opencode-design"]
}
```

Config reloads without a restart. Pick the **design** agent in the agent
picker, or start with `/design`.

Optional plugin options:

```jsonc
{
  "plugins": [
    {
      "package": "/home/you/src/opencode-design",
      "options": {
        "agent": "design",
        "registerAgent": true,
        "skills": ["taste-skill", "frontend-design", "design-brief"],
        "contextInjection": true
      }
    }
  ]
}
```

## Usage

```
/design a pricing page for a B2B observability tool, dark theme, technical buyers
/critique landing.html
/redesign src/pages/pricing.tsx
/slides quarterly review: revenue, churn, three bets for next quarter
/ds list fintech
/ds use stripe
/ds show linear-app
/ds clear
```

`/ds use <id>` binds a design system to the session. From then on, its
`:root` tokens are injected into every model call, so the palette survives
refinements instead of drifting back to defaults.

### Tools the agent calls

- `design_craft({ section })` — the full rulebook for one dimension.
- `design_system({ action: "list" | "show" | "use" | "clear", id? })`.
- `design_lint({ path })` — P0/P1/P2 findings with fixes.
- `design_preview({ path, width?, height?, scale? })` — headless Chromium
  screenshot returned as an image, so the agent can see the result.

`design_preview` needs Chromium/Chrome. It looks at `CHROME_PATH`,
`CHROMIUM_PATH`, then the usual Linux/macOS paths.

## How it maps to OpenDesign

| OpenDesign | Here |
|---|---|
| `apps/daemon/src/prompts/core-slim.ts` charter | `content/prompts/design-charter.md`, adapted to OpenCode tools |
| `craft/*.md` + `od.craft.requires` | `content/craft/`, appended per skill at registration |
| `design-systems/<brand>/` | `content/design-systems/`, `DESIGN.md` + `tokens.css` |
| `skills/<id>/SKILL.md` | `content/skills/`, registered as native OpenCode skills |
| `apps/daemon/src/lint-artifact.ts` | `src/lint.ts`, the high-signal P0/P1 rules |
| `od export --format image` | `design_preview` (headless Chromium) |
| direction library | `content/prompts/directions.md` |
| scenario pipeline, question-form, media CLI | replaced by the `question` tool, file writes, and your model provider |

## Updating the vendored content

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/nexu-io/open-design /tmp/open-design
cd /tmp/open-design && git sparse-checkout set craft skills design-systems
OD_SRC=/tmp/open-design node scripts/sync-content.mjs
```

The sync script regenerates `content/skills-index.json` and
`content/design-systems-index.json` from frontmatter and manifests.

## Project memory (self-improving)

The plugin keeps a .design/memory.json per workspace.

- `design_memory list|add|forget|set|clear` (or `/remember <rule>`).
- `design_audit` scores a page and returns fixes. `design_diff` pixel-diffs two revisions.

## Evaluation

```bash
npm test          # 9 unit tests (lint, tokens, memory, diff)
npm run eval      # lint fixtures with expected P0 counts
npm run typecheck
```

## Limits

- The linter is a focused port, not byte-for-byte parity with OpenDesign's.
- `design_preview` captures one viewport; pass a taller `height` for long pages.
- The canvas is a contact sheet, not a direct-manipulation editor.
- Design-system packages ship prose + tokens, not the original `components.html`
  fixtures, to keep the plugin small.
- Brand names in `content/design-systems/` identify the reference each package
  analyses. The packages are study documents, not brand assets; do not
  reproduce another company's distinctive UI.

## Licence

Apache-2.0, with attribution in [NOTICE.md](NOTICE.md).
