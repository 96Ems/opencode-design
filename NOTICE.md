# Notices and attribution

This plugin vendors and adapts content from third-party projects. Their licences
apply to the vendored material.

## OpenDesign — https://github.com/nexu-io/open-design

Copyright © the OpenDesign authors. Licensed under the Apache License, Version 2.0.

Vendored or adapted:

- `content/craft/*.md` — the craft rulebooks (typography, colour, anti-AI-slop,
  state coverage, motion, accessibility, RTL, forms, UX laws).
- `content/skills/*` — the SKILL.md bodies and their bundled references.
- `content/design-systems/*` — the brand packages (`DESIGN.md`, `tokens.css`,
  `manifest.json`), minus their component fixtures.
- `prompts/design-charter.md` — adapted from
  `apps/daemon/src/prompts/core-slim.ts`.
- `prompts/directions.md` — adapted from
  `apps/daemon/src/prompts/directions.ts`.
- `src/lint.ts` — a focused port of `apps/daemon/src/lint-artifact.ts`.

Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0

## refero_skill — craft rulebooks

The OpenDesign craft rulebooks are themselves adapted from `refero_skill`,
Copyright © Refero Design, licensed under the MIT License. The MIT text applies
to those files:

> Permission is hereby granted, free of charge, to any person obtaining a copy of
> this software and associated documentation files (the "Software"), to deal in
> the Software without restriction, including without limitation the rights to
> use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
> the Software, and to permit persons to whom the Software is furnished to do so,
> subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Design-system packages

The packages under `content/design-systems/` are **study documents**. Brand and
product names identify the reference each package analyses; they are not
affiliated with this plugin and no brand assets (logos, proprietary fonts, real
screenshots) are redistributed. Do not use them to reproduce another company's
distinctive interface; take craft principles, not identity.
