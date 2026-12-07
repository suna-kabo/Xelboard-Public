---
name: visual-taste-check
description: Anti-slop art direction and mandatory real-browser visual verification gate. Keeps each project visually distinct while guaranteeing alignment, responsive layout, clean copy, and zero empty states. Inspired by Leonxlnx/taste-skill.
---

# Visual Taste & Browser Verification Gate

Style is chosen per project in `DESIGN.md` (via `refero-design` and `VoltAgent/awesome-design-md`), while `emil-design-eng` governs motion and tactile responsiveness. This skill prevents generic "AI template" UIs and verifies every interface in a real browser before shipping.

## 1. Anti-Slop Art Direction Rules
- **Respect `DESIGN.md` Exclusively:** Never revert to generic blue/indigo SaaS cards with heavy shadows unless `DESIGN.md` specifically asks for it.
- **Per-Surface Identity:** Multi-persona apps (e.g., customer studio vs admin ops console) should reflect their context intentionally rather than cloning identical grids.
- **No Unsolicited Copy Clutter:**
  - Zero uppercase micro-eyebrow labels (`SYSTEM`, `SECTION 01`, `ANALYTICS`) above headings.
  - Zero defensive explanations telling the user what you didn't fake or how awesome the architecture is.
  - Render missing numeric values explicitly as `—` (never `0` or `"N/A"` placeholders).
- **Tight Visual Hierarchy:** A card shows the 2–3 metrics that drive the user's decision first (`tabular-nums` for numbers); secondary metadata belongs in a detail view, modal, or popover.

## 2. Mandatory Browser Finish Check (Empirical Proof)
Never declare UI work done based on `tsc` or `vite build` alone. Verify the live running app in a real headless browser (Chromium / Playwright / browser subagent):
1. **Zero Console & Unhandled Network Errors:** Inspect browser console and network log across primary flows.
2. **Desktop + Narrow Viewport Check:** Verify at desktop (`~1280px–1440px`) and mobile (`~390px`) that long URLs/hashes wrap cleanly (`break-all`), tables scroll cleanly without breaking layout, and sticky headers/pills don't collide.
3. **Interactive Feedback Audit:** Click every primary mutation (save, filter, toggle, scale, schedule) and verify visible loading spinners and toast/status confirmation appear.
4. **Text & Asset Audit:** Verify no raw JSON dumps, placeholder lorem ipsum, broken images, or untranslated keys appear on visible screens.

> Optional full marketing-site asset pack (`Leonxlnx/taste-skill`): see `README.md` if building an editorial/brand marketing site that needs stock scene presets and Node Playwright gate scripts.
