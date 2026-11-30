# Direction library

Use when there is no active design system and no user-supplied brand source.
Infer the best match from the brief, bind the palette and font stacks verbatim
into `:root`, and honour the posture. Do not improvise palette values from the
name alone, and do not ask the user to pick unless they asked to compare.

---

## editorial-monocle — Editorial / Monocle, FT Weekend

**Mood:** Print-magazine feel for explicitly editorial or publishing briefs.
Generous whitespace, large serif headlines, restrained palette of neutral paper +
ink + one brand-justified accent. Not a default for commerce, SaaS, dashboards,
or product utilities.

**References:** Monocle, The Financial Times Weekend, NYT Magazine, It's Nice That.

```css
:root {
  --bg:      oklch(98% 0.004 95);
  --surface: oklch(100% 0.002 95);
  --fg:      oklch(20% 0.018 70);
  --muted:   oklch(48% 0.012 70);
  --border:  oklch(90% 0.006 95);
  --accent:  oklch(52% 0.10 28);

  --font-display: 'Iowan Old Style', 'Charter', Georgia, serif;
  --font-body:    -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
}
```

**Posture**
- serif display, sans body, mono for metadata only
- no shadows, no rounded cards — borders and whitespace do the work
- one decisive image, cropped only at the bottom
- kicker/eyebrow in mono uppercase; one accent, used at most twice
- never a peach/pink/orange-beige page wash unless the brand requires it

---

## modern-minimal — Modern minimal / Linear, Vercel

**Mood:** Quiet, precise, software-native. System fonts, crisp neutral
foundations, a small but visible product palette so the interface feels shipped
rather than greyscale. Chrome stays restrained; interaction states, charts, and
product moments carry colour.

**References:** Linear, Vercel, Notion 2024, Stripe docs.

```css
:root {
  --bg:      oklch(99% 0.002 240);
  --surface: oklch(100% 0 0);
  --fg:      oklch(18% 0.012 250);
  --muted:   oklch(54% 0.012 250);
  --border:  oklch(92% 0.005 250);
  --accent:  oklch(58% 0.18 255);

  --font-display: -apple-system, BlinkMacSystemFont, 'SF Pro Display', system-ui, sans-serif;
  --font-body:    -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif;
  --font-mono:    ui-monospace, 'SF Mono', Menlo, monospace;
}
```

**Posture**
- tight letter-spacing on display sizes (−0.02em)
- hairline borders only; shadows reserved for dropdowns and modals
- tabular numerics for all figures
- sticky frosted nav; content-led layouts with one product visual when it clarifies
- primary action colour + one secondary signal + status colours; never flood cards with gradients

---

## human-approachable — Human / Airbnb, Duolingo

**Mood:** Friendly and tactile without the generic cozy canvas. Clean neutral
background, product-led colour, generous radii, clear hierarchy. Good for
consumer tools, marketplaces, wellness, education, assistants, indie SaaS.

**References:** Airbnb, Duolingo product surfaces, Miro, Mercury.

```css
:root {
  --bg:      oklch(98% 0.004 240);
  --surface: oklch(100% 0 0);
  --fg:      oklch(20% 0.02 240);
  --muted:   oklch(50% 0.018 240);
  --border:  oklch(90% 0.006 240);
  --accent:  oklch(56% 0.12 170);

  --font-display: 'Söhne', 'Avenir Next', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  --font-body:    -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif;
}
```

**Posture**
- sans display with strong weight contrast; system body for readability
- comfortable radii (12–18px) on a crisp grid
- primary action colour + secondary/domain accent + status colours
- subtle elevation only on interactive cards; gradients allowed for hero/product moments, never a full-page wash
- real product screenshots, data, or labelled placeholders — no generic pastel gradients

---

## tech-utility — Tech / Datadog, GitHub

**Mood:** Data-dense, monospace-friendly, dark or light + grid. For engineers and
operators who want information per square inch, not vibes.

**References:** Datadog, GitHub, Cloudflare dashboard, Sentry.

```css
:root {
  --bg:      oklch(98% 0.005 250);
  --surface: oklch(100% 0 0);
  --fg:      oklch(22% 0.02 240);
  --muted:   oklch(50% 0.018 240);
  --border:  oklch(90% 0.008 240);
  --accent:  oklch(58% 0.16 145);

  --font-display: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  --font-body:    -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  --font-mono:    'JetBrains Mono', 'IBM Plex Mono', ui-monospace, Menlo, monospace;
}
```

**Posture**
- one sans family is acceptable here — utility trumps editorial
- tabular numerics everywhere; mono for code, IDs, hashes
- dense tables with hairline borders, no row striping
- inline status pills with restrained tinted backgrounds
- no hero images, no oversized headlines, no marketing copy — show the product

---

## brutalist-experimental — Brutalist / Are.na, Yale

**Mood:** Loud type. Visible grid. System sans + one oversized serif. Deliberate
ugliness as confidence. For art, indie, agency, manifesto pages.

**References:** Are.na, Yale Center for British Art, mschf, Read.cv.

```css
:root {
  --bg:      oklch(98% 0.004 240);
  --surface: oklch(100% 0 0);
  --fg:      oklch(15% 0.02 100);
  --muted:   oklch(40% 0.02 100);
  --border:  oklch(15% 0.02 100);
  --accent:  oklch(60% 0.22 25);

  --font-display: 'Times New Roman', 'Iowan Old Style', Georgia, serif;
  --font-body:    ui-monospace, 'IBM Plex Mono', 'JetBrains Mono', Menlo, monospace;
}
```

**Posture**
- display serif at extreme sizes: clamp(80px, 12vw, 200px)
- monospace body, deliberately
- borders at full-strength fg (1.5–2px), not muted greys
- asymmetric layouts: one column 70%, the other 30%
- radius 0–2px. No shadows. No gradients.
- underlined links, no hover decoration — typography carries it
