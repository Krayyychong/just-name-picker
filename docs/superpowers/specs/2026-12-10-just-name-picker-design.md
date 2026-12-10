# just-name-picker — Design Spec

**Date:** 2026-12-10
**Status:** Approved (brainstorming)
**Base:** Forked from [wheel-of-names](https://github.com/Krayyychong/just-wheel-of-names)
**Target use:** Maybank live lucky-draw event (16:9 stage projection)

## 1. Overview

`just-name-picker` is a browser-based prize draw tool for live corporate events. It is a fork of `wheel-of-names` with the preset-winner mechanic stripped out, replaced with a flexible, operator-driven workflow built around Excel check-in sheets, dynamic batch draws, and mid-event edits.

### 1.1 What changes from wheel-of-names

**Removed:**
- Preset winners (`presets.js`, all "manual prize" logic, preset reservation math).
- Multi-entry-per-name logic — each imported row = exactly one entry.
- Event title field.
- Legacy `wheel.js` (unused since flash-grid replaced it in current wheel-of-names).

**Kept:**
- Flash-grid multi-winner animation + slot single-winner animation (`picker.js`).
- SFX (`sfx.js`) — ticks + chime + confetti burst (`burstConfetti`).
- JSON export/import of event setup.
- localStorage autosave, "Clear All" wipe, resume-event flow.
- Vitest + jsdom test harness.

**Added:**
- Multi-step Excel import wizard (sheet → eligibility column → eligible values → name/suffix/stored columns).
- Re-import flow mid-event to pick up late check-ins (merges, preserves drawn winners).
- Batch-size picker on the live stage: 1 / 2 / 3 / 4 / 5 / 10 / 20 (clamped to remaining qty).
- Flexible live prize selection via a discreet dropdown (audience does not see the full prize list).
- 16:9 live view with uploadable background wallpaper.
- Maybank-themed visual design (yellow + black).
- Manage-Prizes panel for mid-event edits (add / rename / change qty / retire / re-import check-ins) with safety rails.

### 1.2 Approach

Copy `wheel-of-names/` into `just-name-picker/`, then modify. Preserves tested code paths and isolates the diff. Not a fresh rewrite.

## 2. Data Model

Single source of truth stored in `localStorage` under key `jnp.state` (JSON-stringified).

```js
state = {
  schemaVersion: 2,
  wallpaperDataUrl: null,              // base64 data URL, or null
  importMeta: {                        // echoed back so re-import can match columns
    sheetName,
    eligibilityCol,
    eligibleValues,                    // e.g. ["Yes", "Y"]
    nameCol,
    displayCols,                       // ordered columns shown under name in picker
    storedCols,                        // all columns captured per entry
  },
  entries: [
    {
      id: "e_<hash>",                  // stable hash of ALL original row cells (not just selected storedCols), so re-import matching survives column-mapping changes
      name: "Alice Tan",
      fields: { dept: "Retail", staffId: "123" },  // storedCols payload
      eligible: true,
      drawnFor: null | "p_<id>",       // prize id that drew this entry (never cleared once set)
    }
  ],
  prizes: [
    {
      id: "p_<rand>",
      name: "Grand Prize",
      quantity: 5,                     // can change mid-event (≥ drawn count)
      retired: false,                  // true after remove-but-has-winners
    }
  ],
  draws: [                             // history, append-only
    {
      drawId: "d_<rand>",
      prizeId: "p_...",
      timestamp: ISO8601,
      winnerIds: ["e_...", "e_..."],
    }
  ],
  live: {
    currentPrizeId: null,              // currently activated on stage
    phase: "idle" | "animating" | "revealed",
  }
}
```

### 2.1 Invariants

- `entries[].eligible` reflects current truth — re-import may flip late check-ins to eligible.
- `entries[].drawnFor` is set exactly once and never cleared (winners are final).
- Eligible pool for a draw = `entries.filter(e => e.eligible && e.drawnFor === null)`.
- `prizes[].quantity ≥ count(winners drawn for that prize)` — enforced on every edit.
- `retired` prizes are hidden from the live dropdown but preserved in history, exports, and the Manage panel.

### 2.2 Re-import merge rule

- Match existing entries by `id` (stable hash of name + stored fields).
  - If eligibility changed → update the flag.
- New rows → appended as new entries.
- Rows that disappear from the new import → kept as-is (do not auto-remove; operator uses the Manage panel if they truly need to drop someone).

## 3. Import Wizard

Triggered by: "Import Excel" button in Setup (first import), or "Re-import check-ins" in the Manage Prizes panel in Live.

### 3.1 Flow (modal, step-by-step)

1. **File picker** — accept `.xlsx`, `.xls`, `.csv`. Parse via SheetJS (existing dependency).
2. **Step 1: Pick sheet** — if workbook has >1 sheet, dropdown lists all sheet names. Single-sheet files auto-advance.
3. **Step 2: Pick eligibility column** — show detected header row with all column titles as radio buttons. Operator picks the one meaning "checked in".
4. **Step 3: Pick eligible values** — show every distinct value found in that column with counts (e.g. `Yes (42)`, `No (8)`, `(empty) (3)`). Checkboxes let operator mark which values count as eligible. Default: pre-check anything matching `Y` / `YES` / `Yes` / `yes` / `TRUE` / `1` / `✓` (heuristic hint only).
5. **Step 4: Pick name column** — radio buttons over remaining columns.
6. **Step 5: Pick stored + displayed columns** — two-column checklist:
   - Left: "Store" (captured per entry, kept for export).
   - Right: "Display in picker" (shown under name during animation). Must be a subset of "Store".
   - Preview card at the bottom shows a sample entry formatted as it will appear on stage.
7. **Step 6: Review & confirm** — summary line, e.g. *"Importing 42 eligible of 53 total. Name = 'Full Name'. Display = 'Dept'."* → Confirm button.

### 3.2 On confirm

- **First import:** write entries to state, close modal, Setup view updates.
- **Re-import:** diff against existing — show *"+3 new eligible, 5 late check-ins now eligible, 1 entry disappeared (kept as-is)"* → Confirm Merge. Wizard remembers prior column mappings from `importMeta` and pre-selects them to speed re-imports.

### 3.3 Header-row detection

Auto-detect by picking the row with the most non-empty cells (same heuristic as current wheel-of-names). If the result looks wrong, operator can manually override via a "header is row N" input in Step 2.

## 4. Setup View

Laptop-oriented. NOT 16:9-forced — this is the planner's control surface.

**Layout:**

- **Header:** app name only. No event title field.
- **Left column — Entries panel:**
  - "Import Excel" button (or "Re-import" once entries exist).
  - Summary: *"42 eligible / 53 total imported from `staff.xlsx`, sheet `Attendees`"*.
  - Scrollable list of entries: name + display fields + eligibility badge (`✓ eligible` / `✗ not checked in` / `★ drawn`). Search box on top.
  - No manual add/edit of entries — Excel is the source of truth.
- **Right column — Prizes panel:**
  - Prize rows: `[Name text input] [Qty number input] [× remove]`.
  - "+ Add Prize" appends a blank row.
  - Inline validation: name required, qty ≥ 1.
- **Footer bar:**
  - "Clear All" (confirm dialog → wipes localStorage including wallpaper).
  - "Export JSON" / "Import JSON" (backup/transfer between machines).
  - "Upload Wallpaper" (file input, previews thumbnail, "Remove" button).
  - **"Start Live Event →"** (enabled when ≥1 eligible entry AND ≥1 prize).

**Autosave:** every change writes state to localStorage (debounced ~300ms).

## 5. Live View (16:9)

Audience-facing. Projected onto a stage screen at 16:9.

### 5.1 Viewport

Force 16:9 aspect — black letterbox bars if the window isn't 16:9 (e.g. operator laptop during rehearsal). Wallpaper fills the 16:9 stage; UI overlays on top.

### 5.2 Z-layers (bottom → top)

1. Wallpaper image, OR Maybank-themed yellow/black gradient fallback.
2. Dark scrim (~40% black, radial) for text contrast.
3. Stage content (prize name, batch picker, winner tiles, confetti).
4. Operator controls (discreet, corner-tucked).

### 5.3 Operator controls

- **Top-left:** prize dropdown — `▼ Grand Prize — 2 of 5 drawn`. Shows all non-retired prizes with remaining qty > 0. A view-only toggle can also show fully-drawn prizes (for visual confirmation / reference); selecting one does not allow re-drawing its winners (invariant preserved).
- **Top-right:** `⚙ Manage Prizes` button → slides panel in from the right.
- **Bottom-right:** `← Back to Setup` (preserves state).

### 5.4 Stage states

- **Idle** (no prize selected): center shows Maybank logo / placeholder text *"Select a prize to begin"*.
- **Prize activated** (prize picked from dropdown): center shows prize name card + batch-size pills `[1] [2] [3] [4] [5] [10] [20]` (pills disabled when value > remaining qty) + large yellow **DRAW** button.
- **Animating** (3–4s): flash-grid (batch ≥ 2) or slot-strip (batch = 1). All controls locked.
- **Revealed:** winners stay on screen. Buttons appear:
  - **Re-draw** — only available in this pre-commit window. Returns the just-revealed winners to the pool, discards the uncommitted draw, re-runs animation. After `Confirm & Next` is pressed the draw is final (invariant: `drawnFor` is never cleared).
  - **Confirm & Next** — commits draw to `draws[]` history, sets `drawnFor` on each winner, returns to the "Prize activated" state for the same prize with updated remaining qty. Confetti bursts on reveal.

### 5.5 End-of-event

When every prize is either fully drawn or retired, an overlay appears:

> 🎉 Event Complete — [Export Winners CSV] [Back to Setup]

### 5.6 Manage Prizes panel (slide-in)

- Rows of existing prizes with inline editors (name, qty).
- `Retire` button when the prize has drawn winners; `Remove` button when it has none.
- `+ Add Prize` at the bottom — new prize immediately in the dropdown.
- `Re-import check-ins` button at the top → opens the import wizard in re-import mode.
- All changes autosave. Closing the panel resumes the event.

### 5.7 Mid-event safety rails

- Cannot reduce a prize's quantity below its drawn count.
- Cannot `Remove` a prize that has any drawn winners — only `Retire` it.
- Confirmation dialog on destructive actions (remove, big qty decrease).
- Already-drawn winners are never affected by prize edits.

## 6. Picker Animation (reused)

From `wheel-of-names/js/picker.js`:

- Batch size = 1 → `renderSlotPicker` (vertical slot-machine scroll, ~3.8s).
- Batch size ≥ 2 → `renderFlashGrid` (tile grid, cycles ~3s then lands, staggered 100ms per tile).
- Confetti burst (`burstConfetti`) + SFX (`sfx.js`) reused unchanged.

### 6.1 Changes

- Extend `gridShapeForBatchSize` for batch sizes 10 and 20:
  - 10 → 5 cols × 2 rows.
  - 20 → 5 cols × 4 rows. Tile font may need a small-screen tweak at this density.
- Remove all `displaySuffix` logic tied to the single-suffix assumption. New version accepts an **array** of display fields and renders them under the name (small font, comma-separated).

## 7. Storage

- Single key `jnp.state` in localStorage (JSON-stringified).
- `schemaVersion: 2`. On load, if an older/unknown schema is found (e.g. a stray wheel-of-names blob), show a clear reset-or-cancel dialog. No cross-app import compatibility is maintained.
- **Wallpaper** stored as base64 data URL inside the same blob. Compressed on upload via canvas re-encode to JPEG quality 0.85. Warn if the resulting data URL exceeds 3 MB (localStorage ceiling is ~5 MB across most browsers).
- **Resume event:** if `draws.length > 0` and prizes remain, landing on the page offers "Resume Event" (jump to Live) or "Back to Setup". Matches existing wheel-of-names behavior.

## 8. Export

- **Export Setup JSON** — full state blob. Toggle checkbox to include/exclude the wallpaper (so JSON stays small when wallpaper is only needed on the production machine).
- **Export Winners CSV** — columns: `timestamp, prize_name, winner_name, <each storedCol field>`. One row per winner. Available from Setup footer and the end-of-event overlay.

## 9. Testing

Vitest + jsdom. Follow existing file-per-module pattern.

- `state.test.js` — eligibility filtering; prize-quantity invariants (cannot go below drawn count); retire vs remove rules; re-import merge diff.
- `io.test.js` — JSON export/import roundtrip, with and without wallpaper.
- `xlsx-io.test.js` — header detection; column value enumeration; re-import diff computation.
- `picker.test.js` — `gridShapeForBatchSize` extended cases (10, 20); display-fields array renders correctly.
- `wizard.test.js` **(new)** — multi-step state machine for the import wizard (pure logic, no DOM).

Target: all applicable existing tests ported + new coverage for added features. Aim ≥ 30 tests total.

## 10. File Structure

```
just-name-picker/
├── index.html
├── css/
│   └── style.css              Maybank yellow+black theme, 16:9 stage, overlays
├── js/
│   ├── state.js               Schema v2, invariants, merge logic
│   ├── xlsx-io.js             Parsing + column enumeration helpers
│   ├── wizard.js              NEW — import wizard state machine
│   ├── picker.js              Flash-grid + slot, multi-display-field support
│   ├── sfx.js                 Unchanged
│   ├── io.js                  JSON/CSV export + import
│   ├── wallpaper.js           NEW — upload, compress, apply
│   ├── setup.js               Setup view controller
│   ├── live.js                Live view: dropdown, stage, Manage panel
│   └── app.js                 Entry point, view routing
├── tests/
│   ├── setup.js
│   ├── state.test.js
│   ├── xlsx-io.test.js
│   ├── wizard.test.js         NEW
│   ├── picker.test.js
│   └── io.test.js
├── docs/superpowers/specs/
├── package.json               Copied: vitest, xlsx, jsdom
└── README.md
```

## 11. Out of scope (YAGNI)

- Preset winners of any kind.
- Multiple entries per name (weighted draws).
- Event title / branding fields beyond the single uploadable wallpaper.
- Real-time multi-operator sync.
- Backend / server component.
- Printing physical tickets or badges.
- Internationalization.
