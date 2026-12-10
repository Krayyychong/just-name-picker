# just-name-picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Maybank live lucky-draw web app by forking `wheel-of-names`, stripping preset-winner logic, and adding an Excel import wizard, batch draws (1/2/3/4/5/10/20), a 16:9 live stage with wallpaper upload, and mid-event prize edits.

**Architecture:** Vanilla ES-module JS + localStorage + SheetJS. Single-page app with Setup + Live views. Pure-logic modules (state, wizard, io, picker) are unit-tested with Vitest + jsdom; view controllers wire logic to the DOM. Flash-grid / slot-strip picker animations reused from wheel-of-names.

**Tech Stack:** HTML + CSS + ES modules, Vitest (test), jsdom (test DOM), SheetJS/xlsx (Excel parsing), localStorage.

**Spec:** `docs/superpowers/specs/2026-12-10-just-name-picker-design.md`
**Source of fork:** `/Users/krayyychong/Documents/Personal/wheel-of-names/`

---

## File Structure (target)

```
just-name-picker/
├── index.html
├── css/style.css
├── js/
│   ├── app.js             entry + view routing + resume flow
│   ├── state.js           schema v2, invariants, pool, draw commit, retire
│   ├── xlsx-io.js         workbook parsing + column value enumeration
│   ├── wizard.js          import wizard state machine (pure logic)
│   ├── merge.js           re-import diff + merge logic
│   ├── picker.js          flash-grid + slot, multi-display-field support
│   ├── sfx.js             ticks + chime (unchanged)
│   ├── io.js              JSON export/import + Winners CSV
│   ├── wallpaper.js       upload, canvas-compress, apply to live stage
│   ├── setup.js           Setup view controller
│   └── live.js            Live view controller + Manage panel
├── tests/
│   ├── setup.js
│   ├── state.test.js
│   ├── xlsx-io.test.js
│   ├── wizard.test.js
│   ├── merge.test.js
│   ├── picker.test.js
│   ├── io.test.js
│   └── wallpaper.test.js
├── docs/superpowers/
│   ├── specs/2026-12-10-just-name-picker-design.md
│   └── plans/2026-12-10-just-name-picker.md
├── package.json
├── vitest.config.js
├── sample.xlsx            (optional; add during manual QA)
└── README.md
```

---

## Conventions

- **Working dir for all commands:** `/Users/krayyychong/Documents/Personal/just-name-picker/`
- **Test command:** `npm test` (runs `vitest run`). Watch mode: `npm run test:watch`.
- **Run locally:** `python3 -m http.server 8765` → `http://localhost:8765`.
- **Commit after each task.** TDD: write failing test → see it fail → implement → see it pass → commit.
- When copying a file from `wheel-of-names`, use: `cp ../wheel-of-names/<path> ./<path>` from the project root.
- Do NOT copy `js/presets.js`, `js/wheel.js`, or any import of them — they are explicitly removed.

---

## Task 1: Scaffold project (copy harness, strip presets)

**Files:**
- Copy: `package.json`, `vitest.config.js`, `tests/setup.js`, `js/sfx.js`, `js/picker.js` from `../wheel-of-names/`
- Create: `README.md`, `.gitignore`
- Modify: `package.json` (rename to `just-name-picker`)

- [ ] **Step 1: Copy harness files from wheel-of-names**

```bash
cd /Users/krayyychong/Documents/Personal/just-name-picker
cp ../wheel-of-names/package.json .
cp ../wheel-of-names/vitest.config.js .
mkdir -p tests js css
cp ../wheel-of-names/tests/setup.js tests/setup.js
cp ../wheel-of-names/js/sfx.js js/sfx.js
cp ../wheel-of-names/js/picker.js js/picker.js
```

- [ ] **Step 2: Rename package & add gitignore**

Edit `package.json` — change `"name"` to `"just-name-picker"`, keep version `1.0.0`. Keep scripts/deps as-is.

Create `.gitignore`:
```
node_modules/
.DS_Store
*.log
```

- [ ] **Step 3: Install deps**

```bash
npm install
```
Expected: installs `xlsx`, `vitest`, `jsdom` into `node_modules/`.

- [ ] **Step 4: Verify test harness runs on empty suite**

Create `tests/smoke.test.js`:
```js
import { describe, it, expect } from 'vitest';
describe('smoke', () => { it('runs', () => expect(1 + 1).toBe(2)); });
```
Run: `npm test`
Expected: PASS (1 test).

Delete `tests/smoke.test.js` after it passes.

- [ ] **Step 5: Write README**

Create `README.md` with: project name, one-paragraph description from spec §1, `Running locally` section, `Tests` section, link to spec file.

- [ ] **Step 6: Commit**

```bash
git add .
git commit -m "chore: scaffold project — copy harness, add package & gitignore"
```

---

## Task 2: Core state module (schema v2, no presets)

**Files:**
- Create: `js/state.js`
- Create: `tests/state.test.js`

The new `state.js` is NOT a copy of wheel-of-names — it has a different schema. Write fresh with TDD.

- [ ] **Step 1: Write failing tests for `createEmptyState` and `STORAGE_KEY`**

Create `tests/state.test.js`:
```js
import { describe, it, expect, beforeEach } from 'vitest';
import {
  STORAGE_KEY, createEmptyState, loadState, saveState,
  eligiblePool, commitDraw, undoLastDraw,
  canReducePrizeQuantity, remainingForPrize, drawnCountForPrize,
  retirePrize, removePrize, isEventComplete,
} from '../js/state.js';

beforeEach(() => localStorage.clear());

describe('createEmptyState', () => {
  it('returns schemaVersion 2 skeleton', () => {
    const s = createEmptyState();
    expect(s.schemaVersion).toBe(2);
    expect(s.entries).toEqual([]);
    expect(s.prizes).toEqual([]);
    expect(s.draws).toEqual([]);
    expect(s.wallpaperDataUrl).toBeNull();
    expect(s.importMeta).toBeNull();
    expect(s.live).toEqual({ currentPrizeId: null, phase: 'idle' });
  });
});

describe('STORAGE_KEY', () => {
  it('is jnp.state', () => expect(STORAGE_KEY).toBe('jnp.state'));
});
```

Run: `npm test`
Expected: FAIL (cannot resolve `../js/state.js`).

- [ ] **Step 2: Implement minimal state.js to make Step 1 tests pass**

Create `js/state.js`:
```js
export const STORAGE_KEY = 'jnp.state';

export function createEmptyState() {
  return {
    schemaVersion: 2,
    wallpaperDataUrl: null,
    importMeta: null,
    entries: [],
    prizes: [],
    draws: [],
    live: { currentPrizeId: null, phase: 'idle' },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion !== 2) return createEmptyState();
    return parsed;
  } catch {
    return createEmptyState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
```

Run: `npm test` → Expected: PASS.

- [ ] **Step 3: Write failing tests for `eligiblePool`, `drawnCountForPrize`, `remainingForPrize`**

Append to `tests/state.test.js`:
```js
function fx() {
  return {
    ...createEmptyState(),
    entries: [
      { id: 'e1', name: 'A', fields: {}, eligible: true,  drawnFor: null },
      { id: 'e2', name: 'B', fields: {}, eligible: true,  drawnFor: null },
      { id: 'e3', name: 'C', fields: {}, eligible: false, drawnFor: null },
      { id: 'e4', name: 'D', fields: {}, eligible: true,  drawnFor: 'p1' },
    ],
    prizes: [{ id: 'p1', name: 'Grand', quantity: 3, retired: false }],
    draws: [{ drawId: 'd1', prizeId: 'p1', timestamp: '2026-12-10', winnerIds: ['e4'] }],
  };
}

describe('eligiblePool', () => {
  it('includes only eligible, undrawn entries', () => {
    const pool = eligiblePool(fx());
    expect(pool.map(e => e.id)).toEqual(['e1', 'e2']);
  });
});

describe('drawnCountForPrize / remainingForPrize', () => {
  it('counts winners per prize across draws[]', () => {
    const s = fx();
    expect(drawnCountForPrize(s, 'p1')).toBe(1);
    expect(remainingForPrize(s, 'p1')).toBe(2);
  });
});
```

Run: `npm test` → Expected: FAIL (functions missing).

- [ ] **Step 4: Implement `eligiblePool`, `drawnCountForPrize`, `remainingForPrize`**

Append to `js/state.js`:
```js
export function eligiblePool(state) {
  return state.entries.filter(e => e.eligible && e.drawnFor === null);
}

export function drawnCountForPrize(state, prizeId) {
  return state.draws
    .filter(d => d.prizeId === prizeId)
    .reduce((sum, d) => sum + d.winnerIds.length, 0);
}

export function remainingForPrize(state, prizeId) {
  const prize = state.prizes.find(p => p.id === prizeId);
  if (!prize) return 0;
  return prize.quantity - drawnCountForPrize(state, prizeId);
}
```
Run: `npm test` → PASS.

- [ ] **Step 5: Write failing tests for `commitDraw` and `undoLastDraw`**

Append:
```js
describe('commitDraw', () => {
  it('appends draw, marks winners drawnFor, respects remaining', () => {
    const s = fx();
    const winners = s.entries.filter(e => e.id === 'e1' || e.id === 'e2');
    commitDraw(s, 'p1', winners);
    expect(s.draws).toHaveLength(2);
    expect(s.draws[1].winnerIds).toEqual(['e1', 'e2']);
    expect(s.entries.find(e => e.id === 'e1').drawnFor).toBe('p1');
    expect(s.entries.find(e => e.id === 'e2').drawnFor).toBe('p1');
    expect(remainingForPrize(s, 'p1')).toBe(0);
  });

  it('throws if committing more than remaining', () => {
    const s = fx();
    const winners = s.entries.filter(e => ['e1','e2','e3'].includes(e.id));
    expect(() => commitDraw(s, 'p1', winners)).toThrow(/exceeds remaining/);
  });
});

describe('undoLastDraw', () => {
  it('pops last draw and clears drawnFor for those winners', () => {
    const s = fx();
    const winners = s.entries.filter(e => e.id === 'e1');
    commitDraw(s, 'p1', winners);
    undoLastDraw(s);
    expect(s.draws).toHaveLength(1);
    expect(s.entries.find(e => e.id === 'e1').drawnFor).toBeNull();
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 6: Implement `commitDraw` and `undoLastDraw`**

Append to `js/state.js`:
```js
function randId(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 10);
}

export function commitDraw(state, prizeId, winnerEntries) {
  const remaining = remainingForPrize(state, prizeId);
  if (winnerEntries.length > remaining) {
    throw new Error(`Draw size ${winnerEntries.length} exceeds remaining ${remaining} for prize ${prizeId}`);
  }
  const draw = {
    drawId: randId('d'),
    prizeId,
    timestamp: new Date().toISOString(),
    winnerIds: winnerEntries.map(w => w.id),
  };
  state.draws.push(draw);
  for (const w of winnerEntries) {
    const e = state.entries.find(x => x.id === w.id);
    if (e) e.drawnFor = prizeId;
  }
  return draw;
}

export function undoLastDraw(state) {
  const last = state.draws.pop();
  if (!last) return;
  for (const id of last.winnerIds) {
    const e = state.entries.find(x => x.id === id);
    if (e) e.drawnFor = null;
  }
}
```

Run: `npm test` → PASS.

- [ ] **Step 7: Write failing tests for prize edit invariants (retire/remove/reduce qty)**

Append:
```js
describe('canReducePrizeQuantity', () => {
  it('false if new qty < drawn count', () => {
    const s = fx();
    commitDraw(s, 'p1', s.entries.filter(e => e.id === 'e1'));
    expect(canReducePrizeQuantity(s, 'p1', 1)).toBe(false); // 2 drawn now, min is 2
    expect(canReducePrizeQuantity(s, 'p1', 2)).toBe(true);
  });
});

describe('retirePrize / removePrize', () => {
  it('retire flips flag; remove throws if any drawn', () => {
    const s = fx();
    retirePrize(s, 'p1');
    expect(s.prizes.find(p => p.id === 'p1').retired).toBe(true);
    expect(() => removePrize(s, 'p1')).toThrow(/drawn winners/);
  });

  it('remove succeeds if no draws', () => {
    const s = createEmptyState();
    s.prizes.push({ id: 'p9', name: 'X', quantity: 1, retired: false });
    removePrize(s, 'p9');
    expect(s.prizes).toHaveLength(0);
  });
});

describe('isEventComplete', () => {
  it('true when every non-retired prize fully drawn', () => {
    const s = fx();
    commitDraw(s, 'p1', s.entries.filter(e => ['e1','e2'].includes(e.id)));
    expect(isEventComplete(s)).toBe(true);
  });
  it('false when prizes empty', () => {
    expect(isEventComplete(createEmptyState())).toBe(false);
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 8: Implement prize edit invariants**

Append to `js/state.js`:
```js
export function canReducePrizeQuantity(state, prizeId, newQty) {
  return newQty >= drawnCountForPrize(state, prizeId);
}

export function retirePrize(state, prizeId) {
  const prize = state.prizes.find(p => p.id === prizeId);
  if (prize) prize.retired = true;
}

export function removePrize(state, prizeId) {
  if (drawnCountForPrize(state, prizeId) > 0) {
    throw new Error('Cannot remove prize with drawn winners — retire it instead');
  }
  state.prizes = state.prizes.filter(p => p.id !== prizeId);
}

export function isEventComplete(state) {
  const active = state.prizes.filter(p => !p.retired);
  if (active.length === 0) return false;
  return active.every(p => remainingForPrize(state, p.id) === 0);
}

export function addPrize(state, name, quantity) {
  const prize = { id: randId('p'), name, quantity, retired: false };
  state.prizes.push(prize);
  return prize;
}

let _saveTimer = null, _pending = null;
export function debouncedSave(state, delay = 300) {
  _pending = state;
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { saveState(_pending); _saveTimer = null; _pending = null; }, delay);
}
```

Run: `npm test` → PASS.

- [ ] **Step 9: Commit**

```bash
git add js/state.js tests/state.test.js
git commit -m "feat: core state module with schema v2 and invariants"
```

---

## Task 3: XLSX parsing — sheet list + column value enumeration

**Files:**
- Create: `js/xlsx-io.js`
- Create: `tests/xlsx-io.test.js`

New parser is sheet-aware and exposes column metadata the wizard needs.

- [ ] **Step 1: Write failing tests**

Create `tests/xlsx-io.test.js`:
```js
import { describe, it, expect, beforeAll } from 'vitest';
import { listSheets, parseSheet, enumerateColumnValues, buildEntryHash } from '../js/xlsx-io.js';

let XLSX;
beforeAll(async () => {
  XLSX = (await import('xlsx')).default ?? await import('xlsx');
  globalThis.XLSX = XLSX;
});

function makeWorkbook(sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

describe('listSheets', () => {
  it('returns sheet names in order', () => {
    const bytes = makeWorkbook({
      Attendees: [['Name', 'Check-in'], ['A', 'Yes']],
      Backup: [['x']],
    });
    expect(listSheets(bytes)).toEqual(['Attendees', 'Backup']);
  });
});

describe('parseSheet', () => {
  it('auto-detects header row and returns headers + rows', () => {
    const bytes = makeWorkbook({
      S: [
        ['Internal notes'],
        [],
        ['Name', 'Dept', 'Check-in'],
        ['Alice', 'Retail', 'Yes'],
        ['Bob', 'Tech', 'No'],
      ],
    });
    const { headers, rows } = parseSheet(bytes, 'S');
    expect(headers).toEqual(['Name', 'Dept', 'Check-in']);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ Name: 'Alice', Dept: 'Retail', 'Check-in': 'Yes' });
  });
});

describe('enumerateColumnValues', () => {
  it('returns distinct values with counts', () => {
    const rows = [
      { c: 'Yes' }, { c: 'Yes' }, { c: 'No' }, { c: '' }, { c: 'Yes' },
    ];
    const result = enumerateColumnValues(rows, 'c');
    expect(result).toEqual([
      { value: 'Yes', count: 3 },
      { value: 'No',  count: 1 },
      { value: '',    count: 1 },
    ]);
  });
});

describe('buildEntryHash', () => {
  it('is deterministic over original row cells, not column choice', () => {
    const row = { Name: 'A', Dept: 'X', Email: 'a@x', Extra: '1' };
    const h1 = buildEntryHash(row);
    const h2 = buildEntryHash({ ...row });   // same cells, different insertion
    expect(h1).toBe(h2);
    const h3 = buildEntryHash({ ...row, Email: 'b@x' });
    expect(h3).not.toBe(h1);
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 2: Implement `xlsx-io.js`**

Create `js/xlsx-io.js`:
```js
function getXLSX() {
  if (typeof globalThis.XLSX !== 'undefined') return globalThis.XLSX;
  throw new Error('XLSX library not loaded');
}

export function listSheets(bytes) {
  const XLSX = getXLSX();
  const wb = XLSX.read(bytes, { type: 'array' });
  return wb.SheetNames.slice();
}

function detectHeaderRow(aoa) {
  for (let i = 0; i < Math.min(20, aoa.length); i++) {
    const nonEmpty = aoa[i].filter(c => String(c ?? '').trim() !== '');
    if (nonEmpty.length >= 2) return i;
  }
  return 0;
}

export function parseSheet(bytes, sheetName, headerRowOverride = null) {
  const XLSX = getXLSX();
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (aoa.length === 0) return { headers: [], rows: [] };

  const headerIdx = headerRowOverride ?? detectHeaderRow(aoa);
  const headers = (aoa[headerIdx] || []).map(h => String(h ?? '').trim()).filter(h => h !== '');
  const rows = aoa.slice(headerIdx + 1)
    .filter(row => row.some(c => String(c ?? '').trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
      return obj;
    });
  return { headers, rows };
}

export function enumerateColumnValues(rows, column) {
  const counts = new Map();
  for (const r of rows) {
    const v = String(r[column] ?? '').trim();
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, count }));
}

// Stable hash over ALL cells (sorted keys) so re-import matching survives mapping changes.
export function buildEntryHash(row) {
  const keys = Object.keys(row).sort();
  const serialized = keys.map(k => `${k}=${String(row[k] ?? '').trim()}`).join('|');
  let hash = 0;
  for (let i = 0; i < serialized.length; i++) {
    hash = ((hash << 5) - hash + serialized.charCodeAt(i)) | 0;
  }
  return 'e_' + (hash >>> 0).toString(36);
}
```

Run: `npm test` → PASS.

- [ ] **Step 3: Commit**

```bash
git add js/xlsx-io.js tests/xlsx-io.test.js
git commit -m "feat: sheet-aware XLSX parser with column enumeration"
```

---

## Task 4: Import wizard state machine (pure logic)

**Files:**
- Create: `js/wizard.js`
- Create: `tests/wizard.test.js`

The wizard is a pure state machine — DOM is attached by the view controller later.

- [ ] **Step 1: Write failing tests**

Create `tests/wizard.test.js`:
```js
import { describe, it, expect } from 'vitest';
import {
  createWizard, setSheet, setEligibilityCol, setEligibleValues,
  setNameCol, setStoredCols, setDisplayCols, buildEntries,
  isReadyToConfirm, DEFAULT_YES_VALUES,
} from '../js/wizard.js';

const SHEETS = { Attendees: 10, Backup: 5 };
const HEADERS = ['Name', 'Dept', 'Check-in', 'Email'];
const ROWS = [
  { Name: 'A', Dept: 'R', 'Check-in': 'Yes', Email: 'a@x' },
  { Name: 'B', Dept: 'T', 'Check-in': 'No',  Email: 'b@x' },
  { Name: 'C', Dept: 'R', 'Check-in': 'Y',   Email: 'c@x' },
];

describe('wizard flow', () => {
  it('walks through steps and builds eligible entries', () => {
    const w = createWizard({ sheets: Object.keys(SHEETS) });
    expect(w.step).toBe('sheet');
    setSheet(w, 'Attendees', { headers: HEADERS, rows: ROWS });
    expect(w.step).toBe('eligibility-col');

    setEligibilityCol(w, 'Check-in');
    // Default yes-value prediction
    expect(w.eligibleValues).toEqual(expect.arrayContaining(['Yes', 'Y']));

    setEligibleValues(w, ['Yes', 'Y']);
    setNameCol(w, 'Name');
    setStoredCols(w, ['Dept', 'Email']);
    setDisplayCols(w, ['Dept']);
    expect(isReadyToConfirm(w)).toBe(true);

    const { entries, totalCount, eligibleCount } = buildEntries(w);
    expect(totalCount).toBe(3);
    expect(eligibleCount).toBe(2);
    expect(entries.map(e => e.name)).toEqual(['A', 'C']);
    expect(entries[0].fields).toEqual({ Dept: 'R', Email: 'a@x' });
    expect(entries[0].eligible).toBe(true);
    expect(entries[0].drawnFor).toBeNull();
  });

  it('display cols must be subset of stored', () => {
    const w = createWizard({ sheets: ['S'] });
    setSheet(w, 'S', { headers: HEADERS, rows: ROWS });
    setEligibilityCol(w, 'Check-in');
    setEligibleValues(w, ['Yes']);
    setNameCol(w, 'Name');
    setStoredCols(w, ['Dept']);
    expect(() => setDisplayCols(w, ['Email'])).toThrow(/stored/);
  });

  it('DEFAULT_YES_VALUES includes expected variants', () => {
    expect(DEFAULT_YES_VALUES).toEqual(expect.arrayContaining(['Y', 'y', 'YES', 'Yes', 'yes', 'TRUE', '1', '✓']));
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 2: Implement `wizard.js`**

Create `js/wizard.js`:
```js
import { buildEntryHash } from './xlsx-io.js';

export const DEFAULT_YES_VALUES = ['Y', 'y', 'YES', 'Yes', 'yes', 'TRUE', 'True', 'true', '1', '✓'];

export function createWizard({ sheets, mode = 'first', prior = null } = {}) {
  return {
    mode,            // 'first' | 'reimport'
    prior,           // importMeta from previous run (prefills choices)
    step: sheets.length === 1 ? 'eligibility-col' : 'sheet',
    sheets,
    sheet: sheets.length === 1 ? sheets[0] : null,
    headers: [],
    rows: [],
    eligibilityCol: null,
    eligibleValues: [],
    nameCol: null,
    storedCols: [],
    displayCols: [],
  };
}

export function setSheet(w, name, parsed) {
  if (!w.sheets.includes(name)) throw new Error(`Unknown sheet: ${name}`);
  w.sheet = name;
  w.headers = parsed.headers;
  w.rows = parsed.rows;
  w.step = 'eligibility-col';
  if (w.prior) applyPriorHints(w);
}

function applyPriorHints(w) {
  const p = w.prior;
  if (p.eligibilityCol && w.headers.includes(p.eligibilityCol)) w.eligibilityCol = p.eligibilityCol;
  if (p.eligibleValues) w.eligibleValues = p.eligibleValues.slice();
  if (p.nameCol && w.headers.includes(p.nameCol)) w.nameCol = p.nameCol;
  if (p.storedCols) w.storedCols = p.storedCols.filter(c => w.headers.includes(c));
  if (p.displayCols) w.displayCols = p.displayCols.filter(c => w.storedCols.includes(c));
}

export function setEligibilityCol(w, col) {
  if (!w.headers.includes(col)) throw new Error(`Column not in sheet: ${col}`);
  w.eligibilityCol = col;
  // Pre-select yes-ish values seen in that column
  const distinct = new Set(w.rows.map(r => String(r[col] ?? '').trim()));
  w.eligibleValues = [...distinct].filter(v => DEFAULT_YES_VALUES.includes(v));
  w.step = 'eligible-values';
}

export function setEligibleValues(w, values) {
  w.eligibleValues = values.slice();
  w.step = 'name-col';
}

export function setNameCol(w, col) {
  if (!w.headers.includes(col)) throw new Error(`Column not in sheet: ${col}`);
  w.nameCol = col;
  w.step = 'columns';
}

export function setStoredCols(w, cols) {
  const bad = cols.find(c => !w.headers.includes(c));
  if (bad) throw new Error(`Column not in sheet: ${bad}`);
  w.storedCols = cols.slice();
  // Trim displayCols to remain a subset
  w.displayCols = w.displayCols.filter(c => w.storedCols.includes(c));
}

export function setDisplayCols(w, cols) {
  for (const c of cols) {
    if (!w.storedCols.includes(c)) throw new Error(`Display column "${c}" must be in stored cols`);
  }
  w.displayCols = cols.slice();
  w.step = 'review';
}

export function isReadyToConfirm(w) {
  return !!(w.sheet && w.eligibilityCol && w.eligibleValues.length > 0 && w.nameCol && w.storedCols.length >= 0);
}

export function buildEntries(w) {
  const eligibleSet = new Set(w.eligibleValues.map(v => String(v)));
  const entries = [];
  let eligibleCount = 0;
  for (const row of w.rows) {
    const name = String(row[w.nameCol] ?? '').trim();
    if (!name) continue;
    const eligibleVal = String(row[w.eligibilityCol] ?? '').trim();
    const eligible = eligibleSet.has(eligibleVal);
    const fields = {};
    for (const c of w.storedCols) fields[c] = String(row[c] ?? '').trim();
    entries.push({
      id: buildEntryHash(row),
      name,
      fields,
      eligible,
      drawnFor: null,
    });
    if (eligible) eligibleCount += 1;
  }
  return { entries, totalCount: entries.length, eligibleCount };
}

export function buildImportMeta(w) {
  return {
    sheetName: w.sheet,
    eligibilityCol: w.eligibilityCol,
    eligibleValues: w.eligibleValues.slice(),
    nameCol: w.nameCol,
    displayCols: w.displayCols.slice(),
    storedCols: w.storedCols.slice(),
  };
}
```

Run: `npm test` → PASS.

- [ ] **Step 3: Commit**

```bash
git add js/wizard.js tests/wizard.test.js
git commit -m "feat: import wizard state machine"
```

---

## Task 5: Re-import merge logic

**Files:**
- Create: `js/merge.js`
- Create: `tests/merge.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/merge.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { mergeEntries, diffEntries } from '../js/merge.js';

function existing() {
  return [
    { id: 'e1', name: 'A', fields: {}, eligible: false, drawnFor: null },     // late check-in
    { id: 'e2', name: 'B', fields: {}, eligible: true,  drawnFor: 'p1' },      // already drawn
    { id: 'e3', name: 'C', fields: {}, eligible: true,  drawnFor: null },      // stays
    { id: 'e4', name: 'D', fields: {}, eligible: true,  drawnFor: null },      // disappears from new import
  ];
}

const incoming = [
  { id: 'e1', name: 'A', fields: {}, eligible: true,  drawnFor: null },   // A now checked in
  { id: 'e2', name: 'B', fields: {}, eligible: true,  drawnFor: null },   // same (drawnFor preserved)
  { id: 'e3', name: 'C', fields: {}, eligible: true,  drawnFor: null },
  { id: 'e5', name: 'E', fields: {}, eligible: true,  drawnFor: null },   // new entry
];

describe('mergeEntries', () => {
  it('preserves drawnFor, flips eligibility, adds new, keeps disappeared', () => {
    const merged = mergeEntries(existing(), incoming);
    const byId = Object.fromEntries(merged.map(e => [e.id, e]));
    expect(byId.e1.eligible).toBe(true);           // flipped
    expect(byId.e2.drawnFor).toBe('p1');            // preserved
    expect(byId.e4).toBeTruthy();                   // still there
    expect(byId.e5).toBeTruthy();                   // new
    expect(merged).toHaveLength(5);
  });
});

describe('diffEntries', () => {
  it('reports new, newly-eligible, disappeared counts', () => {
    const d = diffEntries(existing(), incoming);
    expect(d.newCount).toBe(1);
    expect(d.lateCheckinCount).toBe(1);
    expect(d.disappearedCount).toBe(1);
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 2: Implement `merge.js`**

Create `js/merge.js`:
```js
export function mergeEntries(existing, incoming) {
  const existingById = new Map(existing.map(e => [e.id, e]));
  const incomingIds = new Set(incoming.map(e => e.id));
  const merged = [];

  for (const inc of incoming) {
    const prev = existingById.get(inc.id);
    if (prev) {
      merged.push({ ...prev, eligible: inc.eligible, name: inc.name, fields: inc.fields });
    } else {
      merged.push({ ...inc });
    }
  }
  for (const prev of existing) {
    if (!incomingIds.has(prev.id)) merged.push(prev);
  }
  return merged;
}

export function diffEntries(existing, incoming) {
  const existingById = new Map(existing.map(e => [e.id, e]));
  const incomingIds = new Set(incoming.map(e => e.id));
  let newCount = 0, lateCheckinCount = 0;
  for (const inc of incoming) {
    const prev = existingById.get(inc.id);
    if (!prev) {
      if (inc.eligible) newCount += 1;
    } else if (!prev.eligible && inc.eligible) {
      lateCheckinCount += 1;
    }
  }
  const disappearedCount = existing.filter(e => !incomingIds.has(e.id)).length;
  return { newCount, lateCheckinCount, disappearedCount };
}
```

Run: `npm test` → PASS.

- [ ] **Step 3: Commit**

```bash
git add js/merge.js tests/merge.test.js
git commit -m "feat: re-import merge and diff logic"
```

---

## Task 6: Wallpaper module

**Files:**
- Create: `js/wallpaper.js`
- Create: `tests/wallpaper.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/wallpaper.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { estimateDataUrlBytes, isTooLarge, WALLPAPER_SOFT_LIMIT_BYTES } from '../js/wallpaper.js';

describe('estimateDataUrlBytes', () => {
  it('estimates base64 payload byte length', () => {
    const url = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
    expect(estimateDataUrlBytes(url)).toBeCloseTo(3000, -2);
  });
});

describe('isTooLarge', () => {
  it('true above soft limit', () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(5_000_000);
    expect(isTooLarge(big)).toBe(true);
  });
  it('WALLPAPER_SOFT_LIMIT_BYTES defined', () => {
    expect(WALLPAPER_SOFT_LIMIT_BYTES).toBeGreaterThan(1_000_000);
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 2: Implement `wallpaper.js`**

Create `js/wallpaper.js`:
```js
export const WALLPAPER_SOFT_LIMIT_BYTES = 3_000_000; // ~3 MB

export function estimateDataUrlBytes(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor(b64.length * 0.75);
}

export function isTooLarge(dataUrl) {
  return estimateDataUrlBytes(dataUrl) > WALLPAPER_SOFT_LIMIT_BYTES;
}

export async function fileToCompressedDataUrl(file, { maxWidth = 1920, quality = 0.85 } = {}) {
  const img = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const scale = Math.min(1, maxWidth / img.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function applyWallpaperToStage(stageEl, dataUrl) {
  if (!dataUrl) {
    stageEl.style.backgroundImage = '';
    stageEl.classList.add('wallpaper-fallback');
    return;
  }
  stageEl.style.backgroundImage = `url("${dataUrl}")`;
  stageEl.classList.remove('wallpaper-fallback');
}
```

Run: `npm test` → PASS. (Compression function tested manually; canvas needed.)

- [ ] **Step 3: Commit**

```bash
git add js/wallpaper.js tests/wallpaper.test.js
git commit -m "feat: wallpaper compress + apply, size-limit helpers"
```

---

## Task 7: IO — JSON export/import + Winners CSV

**Files:**
- Create: `js/io.js`
- Create: `tests/io.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/io.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { createEmptyState, commitDraw, addPrize } from '../js/state.js';
import { exportStateJson, importStateJson, buildWinnersCsv } from '../js/io.js';

function seeded() {
  const s = createEmptyState();
  s.wallpaperDataUrl = 'data:image/jpeg;base64,AAA';
  s.importMeta = { sheetName: 'S', eligibilityCol: 'c', eligibleValues: ['Yes'], nameCol: 'Name', displayCols: ['Dept'], storedCols: ['Dept', 'Email'] };
  s.entries = [
    { id: 'e1', name: 'Alice', fields: { Dept: 'R', Email: 'a@x' }, eligible: true, drawnFor: null },
    { id: 'e2', name: 'Bob',   fields: { Dept: 'T', Email: 'b@x' }, eligible: true, drawnFor: null },
  ];
  const p = addPrize(s, 'Grand', 1);
  commitDraw(s, p.id, [s.entries[0]]);
  return s;
}

describe('exportStateJson / importStateJson', () => {
  it('roundtrips without wallpaper when toggle=false', () => {
    const s = seeded();
    const json = exportStateJson(s, { includeWallpaper: false });
    const restored = importStateJson(json);
    expect(restored.wallpaperDataUrl).toBeNull();
    expect(restored.entries).toHaveLength(2);
    expect(restored.draws).toHaveLength(1);
  });

  it('roundtrips with wallpaper when toggle=true', () => {
    const s = seeded();
    const json = exportStateJson(s, { includeWallpaper: true });
    const restored = importStateJson(json);
    expect(restored.wallpaperDataUrl).toBe('data:image/jpeg;base64,AAA');
  });

  it('rejects schema mismatch', () => {
    expect(() => importStateJson('{"schemaVersion":1}')).toThrow(/schema/);
  });
});

describe('buildWinnersCsv', () => {
  it('produces one row per winner with stored fields as columns', () => {
    const csv = buildWinnersCsv(seeded());
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('timestamp,prize_name,winner_name,Dept,Email');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/,Grand,Alice,R,a@x$/);
  });

  it('quotes fields with commas', () => {
    const s = seeded();
    s.entries[0].name = 'Last, First';
    const csv = buildWinnersCsv(s);
    expect(csv).toContain('"Last, First"');
  });
});
```

Run: `npm test` → FAIL.

- [ ] **Step 2: Implement `io.js`**

Create `js/io.js`:
```js
export function exportStateJson(state, { includeWallpaper = true } = {}) {
  const copy = JSON.parse(JSON.stringify(state));
  if (!includeWallpaper) copy.wallpaperDataUrl = null;
  return JSON.stringify(copy, null, 2);
}

export function importStateJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (parsed?.schemaVersion !== 2) {
    throw new Error('Incompatible schema (expected v2)');
  }
  return parsed;
}

function csvEscape(v) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function buildWinnersCsv(state) {
  const storedCols = state.importMeta?.storedCols ?? [];
  const header = ['timestamp', 'prize_name', 'winner_name', ...storedCols].map(csvEscape).join(',');
  const lines = [header];
  const prizeById = new Map(state.prizes.map(p => [p.id, p]));
  const entryById = new Map(state.entries.map(e => [e.id, e]));
  for (const d of state.draws) {
    const prize = prizeById.get(d.prizeId);
    for (const wid of d.winnerIds) {
      const e = entryById.get(wid);
      const row = [
        d.timestamp,
        prize?.name ?? '',
        e?.name ?? '',
        ...storedCols.map(c => e?.fields?.[c] ?? ''),
      ].map(csvEscape).join(',');
      lines.push(row);
    }
  }
  return lines.join('\n') + '\n';
}

export function downloadTextFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
```

Run: `npm test` → PASS.

- [ ] **Step 3: Commit**

```bash
git add js/io.js tests/io.test.js
git commit -m "feat: JSON state export/import and winners CSV"
```

---

## Task 8: Picker updates — array display fields + larger batch sizes

**Files:**
- Modify: `js/picker.js`
- Create: `tests/picker.test.js`

Current `picker.js` uses `displayName` + `displaySuffix` (single string). Change to `displayFields` (array of strings).

- [ ] **Step 1: Write failing tests**

Create `tests/picker.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { gridShapeForBatchSize, formatDisplayFields } from '../js/picker.js';

describe('gridShapeForBatchSize', () => {
  it('up to 5 wide, 1 row', () => {
    expect(gridShapeForBatchSize(1)).toEqual({ cols: 1, rows: 1 });
    expect(gridShapeForBatchSize(5)).toEqual({ cols: 5, rows: 1 });
  });
  it('10 → 5x2', () => expect(gridShapeForBatchSize(10)).toEqual({ cols: 5, rows: 2 }));
  it('20 → 5x4', () => expect(gridShapeForBatchSize(20)).toEqual({ cols: 5, rows: 4 }));
  it('generic shape for in-between', () => {
    expect(gridShapeForBatchSize(7)).toEqual({ cols: 5, rows: 2 });
  });
});

describe('formatDisplayFields', () => {
  it('joins non-empty fields with · separator', () => {
    expect(formatDisplayFields({ Dept: 'Retail', Email: '' }, ['Dept', 'Email'])).toBe('Retail');
    expect(formatDisplayFields({ Dept: 'Retail', Team: 'A' }, ['Dept', 'Team'])).toBe('Retail · A');
  });
  it('returns empty string if no display cols', () => {
    expect(formatDisplayFields({}, [])).toBe('');
  });
});
```

Run: `npm test` → FAIL (likely: `formatDisplayFields` not exported; gridShape behavior differs).

- [ ] **Step 2: Modify picker.js**

Edit `js/picker.js`:
- Replace existing `gridShapeForBatchSize` to handle 10 and 20 explicitly.
- Add `formatDisplayFields`.
- Change `renderSlotPicker` and `renderFlashGrid` callers' assumption: input winners are `{ name, fields, displayCols }` objects (or pre-formatted `{ displayName, displayExtra }` — the controller passes pre-formatted shape).

Replace `gridShapeForBatchSize`:
```js
export function gridShapeForBatchSize(n) {
  if (n <= 5) return { cols: n, rows: 1 };
  if (n <= 10) return { cols: 5, rows: 2 };
  if (n <= 15) return { cols: 5, rows: 3 };
  return { cols: 5, rows: 4 };
}
```

Add helper:
```js
export function formatDisplayFields(fields, displayCols) {
  if (!displayCols || displayCols.length === 0) return '';
  return displayCols.map(c => String(fields?.[c] ?? '').trim()).filter(Boolean).join(' · ');
}
```

Inside `renderSlotPicker` and `renderFlashGrid`, replace `c.displaySuffix`/`w.displaySuffix` references with `c.displayExtra`/`w.displayExtra` (semantic rename — same `(xxx)` subtitle, but computed upstream via `formatDisplayFields`). The parentheses suffix around the extra should be dropped — just show the extra line as-is.

Specifically in `renderSlotPicker` lines ~98-103 and `renderFlashGrid` lines ~160, 173, change:
```js
if (c.displaySuffix) { suf.textContent = `(${c.displaySuffix})`; ... }
```
to:
```js
if (c.displayExtra) { suf.textContent = c.displayExtra; ... }
```
(apply to all places referencing `displaySuffix` / `displayName`).

Note: `displayName` stays — rename to `displayName` already matches what the controller will supply.

Run: `npm test` → PASS for the two new tests.

- [ ] **Step 3: Commit**

```bash
git add js/picker.js tests/picker.test.js
git commit -m "feat: picker supports batch 10/20 grids and array display fields"
```

---

## Task 9: index.html + CSS scaffold (Maybank theme, 16:9 live stage)

**Files:**
- Create: `index.html`
- Create: `css/style.css`

- [ ] **Step 1: Write index.html**

Create `index.html`:
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Cache-Control" content="no-store">
  <title>Just Name Picker</title>
  <link rel="stylesheet" href="css/style.css">
  <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
</head>
<body class="view-setup">

  <!-- ============ SETUP VIEW ============ -->
  <main class="setup-view">
    <header class="top-bar">
      <div class="brand">JUST NAME PICKER</div>
      <div class="autosave" id="autosave">Autosaved ✓</div>
    </header>

    <div class="grid">
      <section class="panel entries-panel">
        <h4>Entries</h4>
        <button id="import-excel-btn" class="btn-primary">↑ Import Excel</button>
        <div class="import-summary" id="import-summary"></div>
        <input type="search" id="entries-search" placeholder="Search entries…" />
        <div id="entries-list" class="entries-list"></div>
      </section>

      <section class="panel prizes-panel">
        <h4>Prizes</h4>
        <div id="prize-list" class="prize-list"></div>
        <button id="add-prize-btn" class="btn-sm">+ Add Prize</button>
      </section>
    </div>

    <footer class="setup-footer">
      <div class="footer-left">
        <button id="export-json-btn" class="btn-sm">↓ Export JSON</button>
        <button id="import-json-btn" class="btn-sm">↑ Import JSON</button>
        <label class="btn-sm">
          🖼 Upload Wallpaper
          <input type="file" id="wallpaper-input" accept="image/*" hidden />
        </label>
        <button id="remove-wallpaper-btn" class="btn-sm" hidden>✕ Remove Wallpaper</button>
        <button id="clear-all-btn" class="btn-sm btn-danger">Clear All</button>
      </div>
      <div class="footer-right">
        <button id="start-live-btn" class="btn-primary" disabled>Start Live Event →</button>
      </div>
    </footer>
  </main>

  <!-- ============ LIVE VIEW ============ -->
  <main class="live-view">
    <div class="live-stage-frame">
      <div class="live-stage" id="live-stage">
        <div class="scrim"></div>
        <div class="stage-content" id="stage-content">
          <div class="idle-placeholder" id="idle-placeholder">Select a prize to begin</div>
        </div>

        <!-- Operator controls -->
        <div class="live-top-left">
          <select id="prize-dropdown" class="prize-dropdown"></select>
          <label class="tiny"><input type="checkbox" id="show-drawn-toggle"> Show fully-drawn</label>
        </div>
        <div class="live-top-right">
          <button id="manage-prizes-btn" class="btn-ghost">⚙ Manage Prizes</button>
        </div>
        <div class="live-bottom-right">
          <button id="back-to-setup-btn" class="btn-ghost">← Back to Setup</button>
        </div>
      </div>
    </div>

    <!-- Manage Prizes panel -->
    <aside class="manage-panel" id="manage-panel" hidden>
      <header><h3>Manage Prizes</h3><button id="close-manage-btn">✕</button></header>
      <button id="reimport-btn" class="btn-sm">↑ Re-import check-ins</button>
      <div id="manage-prize-list"></div>
      <button id="manage-add-prize-btn" class="btn-sm">+ Add Prize</button>
    </aside>

    <!-- End-of-event overlay -->
    <div class="eoe-overlay" id="eoe-overlay" hidden>
      <div class="eoe-card">
        <h1>🎉 Event Complete</h1>
        <button id="eoe-export-btn" class="btn-primary">📥 Export Winners CSV</button>
        <button id="eoe-setup-btn" class="btn-ghost">← Back to Setup</button>
      </div>
    </div>
  </main>

  <!-- Import Wizard modal (populated by js/setup.js & js/live.js) -->
  <div class="modal" id="wizard-modal" hidden>
    <div class="modal-card" id="wizard-card"></div>
  </div>

  <!-- Resume dialog -->
  <div class="modal" id="resume-modal" hidden>
    <div class="modal-card">
      <h2>Resume Event?</h2>
      <p id="resume-summary"></p>
      <button id="resume-yes" class="btn-primary">Resume</button>
      <button id="resume-no" class="btn-ghost">Back to Setup</button>
    </div>
  </div>

  <script type="module" src="js/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write Maybank-themed CSS**

Create `css/style.css` with:
- CSS vars `--mb-yellow: #ffcc00`, `--mb-black: #0a0a0a`, `--mb-dark: #1a1a1a`.
- Body: dark background, system font stack.
- `.view-setup .live-view { display: none; }` and `.view-live .setup-view { display: none; }` for view toggle.
- `.grid` → CSS grid, 2 columns, responsive.
- `.panel` → dark card with yellow accents, padding 24px, border-radius 12px.
- `.btn-primary` → yellow bg, black text, bold, 10px/18px padding.
- `.btn-sm` → smaller variant.
- `.btn-ghost` → transparent with yellow border.
- `.btn-danger` → red tint for Clear All.
- `.live-view` layout: full-viewport flex-center with letterbox.
- `.live-stage-frame` → aspect-ratio: 16/9; max-height: 100vh; max-width: calc(100vh * 16 / 9); margin: auto; position: relative; background: black.
- `.live-stage` → fills frame; background-size: cover; background-position: center; `&.wallpaper-fallback` has `linear-gradient(135deg, var(--mb-black), var(--mb-dark))`.
- `.scrim` → absolute inset-0, `background: radial-gradient(circle, transparent 20%, rgba(0,0,0,0.5) 90%)`, pointer-events: none.
- `.stage-content` → absolute, centered, z-index: 2.
- `.live-top-left`, `.live-top-right`, `.live-bottom-right` → absolute, z-index: 3, `opacity: 0.6`, hover `opacity: 1`.
- `.prize-dropdown` → dark bg, yellow border, compact.
- `.manage-panel` → fixed right, 400px wide, slide-in transition, dark bg.
- `.modal` → fixed inset-0 bg black@80%, flex-center; `.modal-card` is a yellow-bordered card.
- `.tile-grid`, `.tile`, `.nm`, `.suffix`, `.slot-stage`, `.slot-band`, `.slot-strip`, `.slot-row` → copy visual rules from wheel-of-names `css/style.css` (keep yellow landed state).
- `.confetti-layer`, `.confetti-piece.ribbon/.circle`, `@keyframes confetti` → copy from wheel-of-names.
- `.eoe-overlay`, `.eoe-card` → centered big card.

(The CSS file is lengthy — implement rules to satisfy the HTML structure above. Keep selectors simple; focus on function first, polish later.)

- [ ] **Step 3: Commit**

```bash
git add index.html css/style.css
git commit -m "feat: HTML scaffold + Maybank yellow/black 16:9 live stage styles"
```

---

## Task 10: app.js entry + view routing + resume flow

**Files:**
- Create: `js/app.js`

- [ ] **Step 1: Implement**

Create `js/app.js`:
```js
import { loadState, saveState, createEmptyState, isEventComplete } from './state.js';
import { initSetupView } from './setup.js';
import { initLiveView } from './live.js';
import { applyWallpaperToStage } from './wallpaper.js';

const state = loadState();

function setView(view) {
  document.body.classList.remove('view-setup', 'view-live');
  document.body.classList.add(`view-${view}`);
  state._view = view;
  saveState(state);
  if (view === 'live') {
    const stage = document.getElementById('live-stage');
    applyWallpaperToStage(stage, state.wallpaperDataUrl);
  }
}

function hasInProgressEvent() {
  return state.draws.length > 0 && !isEventComplete(state);
}

function showResumeDialog() {
  const modal = document.getElementById('resume-modal');
  const summary = document.getElementById('resume-summary');
  summary.textContent = `${state.draws.length} draws recorded. Resume where you left off?`;
  modal.hidden = false;
  document.getElementById('resume-yes').onclick = () => { modal.hidden = true; setView('live'); };
  document.getElementById('resume-no').onclick = () => { modal.hidden = true; setView('setup'); };
}

initSetupView(state, { onStartLive: () => setView('live') });
initLiveView(state, { onBackToSetup: () => setView('setup') });

if (hasInProgressEvent()) {
  showResumeDialog();
} else {
  setView('setup');
}
```

- [ ] **Step 2: Commit**

```bash
git add js/app.js
git commit -m "feat: app entry, view router, resume dialog"
```

Note: `setup.js` and `live.js` are stubbed in Tasks 11–13.

---

## Task 11: Setup view controller

**Files:**
- Create: `js/setup.js`

Scope kept to this view only — wizard UI is in Task 12.

- [ ] **Step 1: Implement**

Create `js/setup.js`:
```js
import { debouncedSave, addPrize, removePrize } from './state.js';
import { exportStateJson, importStateJson, downloadTextFile } from './io.js';
import { fileToCompressedDataUrl, isTooLarge } from './wallpaper.js';
import { openImportWizard } from './wizard-ui.js';

export function initSetupView(state, { onStartLive }) {
  const $ = id => document.getElementById(id);

  function renderEntries() {
    const q = ($('entries-search').value || '').trim().toLowerCase();
    const list = $('entries-list');
    const filtered = state.entries.filter(e => !q || e.name.toLowerCase().includes(q));
    list.innerHTML = filtered.map(e => {
      const badge = e.drawnFor ? '★ drawn' : e.eligible ? '✓ eligible' : '✗ not checked in';
      const badgeClass = e.drawnFor ? 'badge-drawn' : e.eligible ? 'badge-eligible' : 'badge-ineligible';
      const extra = (state.importMeta?.displayCols ?? [])
        .map(c => e.fields?.[c]).filter(Boolean).join(' · ');
      return `<div class="entry-row"><span class="nm">${escapeHtml(e.name)}</span>
        ${extra ? `<span class="extra">${escapeHtml(extra)}</span>` : ''}
        <span class="badge ${badgeClass}">${badge}</span></div>`;
    }).join('');
    const total = state.entries.length;
    const elig = state.entries.filter(e => e.eligible).length;
    $('import-summary').textContent = total
      ? `${elig} eligible / ${total} total${state.importMeta?.sheetName ? ` — sheet "${state.importMeta.sheetName}"` : ''}`
      : '';
    refreshStartEnabled();
  }

  function renderPrizes() {
    const list = $('prize-list');
    list.innerHTML = state.prizes.map((p, i) => `
      <div class="prize-row" data-pid="${p.id}">
        <input class="p-name" type="text" value="${escapeAttr(p.name)}" placeholder="Prize name" />
        <input class="p-qty" type="number" min="1" value="${p.quantity}" />
        <button class="p-del" title="Remove">✕</button>
      </div>
    `).join('');
    list.querySelectorAll('.prize-row').forEach(row => {
      const pid = row.dataset.pid;
      row.querySelector('.p-name').oninput = e => {
        const pr = state.prizes.find(x => x.id === pid);
        if (pr) { pr.name = e.target.value; debouncedSave(state); refreshStartEnabled(); }
      };
      row.querySelector('.p-qty').oninput = e => {
        const pr = state.prizes.find(x => x.id === pid);
        if (pr) { pr.quantity = Math.max(1, Number(e.target.value) || 1); debouncedSave(state); refreshStartEnabled(); }
      };
      row.querySelector('.p-del').onclick = () => {
        try { removePrize(state, pid); renderPrizes(); refreshStartEnabled(); debouncedSave(state); }
        catch (err) { alert(err.message); }
      };
    });
  }

  function refreshStartEnabled() {
    const canStart = state.entries.some(e => e.eligible) && state.prizes.length > 0 &&
      state.prizes.every(p => p.name.trim() && p.quantity >= 1);
    $('start-live-btn').disabled = !canStart;
  }

  $('import-excel-btn').onclick = () => openImportWizard(state, { mode: 'first', onDone: () => { renderEntries(); } });
  $('add-prize-btn').onclick = () => { addPrize(state, '', 1); renderPrizes(); debouncedSave(state); };
  $('entries-search').oninput = renderEntries;

  $('export-json-btn').onclick = () => {
    const includeWallpaper = confirm('Include wallpaper in export? (Larger file)');
    downloadTextFile('just-name-picker-state.json', exportStateJson(state, { includeWallpaper }), 'application/json');
  };
  $('import-json-btn').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json';
    input.onchange = async () => {
      const text = await input.files[0].text();
      try {
        const restored = importStateJson(text);
        Object.assign(state, restored);
        renderEntries(); renderPrizes(); updateWallpaperUI();
        debouncedSave(state);
      } catch (e) { alert(e.message); }
    };
    input.click();
  };

  $('wallpaper-input').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await fileToCompressedDataUrl(file);
      if (isTooLarge(url)) {
        if (!confirm('Wallpaper is large and may fail to save. Continue?')) return;
      }
      state.wallpaperDataUrl = url;
      updateWallpaperUI();
      debouncedSave(state);
    } catch (err) { alert('Upload failed: ' + err.message); }
  };
  $('remove-wallpaper-btn').onclick = () => {
    state.wallpaperDataUrl = null;
    updateWallpaperUI();
    debouncedSave(state);
  };

  function updateWallpaperUI() {
    $('remove-wallpaper-btn').hidden = !state.wallpaperDataUrl;
  }

  $('clear-all-btn').onclick = () => {
    if (!confirm('Clear ALL data including wallpaper? This cannot be undone.')) return;
    localStorage.clear();
    location.reload();
  };

  $('start-live-btn').onclick = onStartLive;

  // Initial render
  renderEntries(); renderPrizes(); updateWallpaperUI();
}

function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]); }
function escapeAttr(s) { return escapeHtml(s); }
```

- [ ] **Step 2: Commit**

```bash
git add js/setup.js
git commit -m "feat: setup view controller — entries, prizes, wallpaper, io"
```

---

## Task 12: Import wizard UI

**Files:**
- Create: `js/wizard-ui.js`

Attaches the pure wizard state machine to the modal DOM.

- [ ] **Step 1: Implement**

Create `js/wizard-ui.js`:
```js
import {
  createWizard, setSheet, setEligibilityCol, setEligibleValues,
  setNameCol, setStoredCols, setDisplayCols, buildEntries, buildImportMeta,
} from './wizard.js';
import { listSheets, parseSheet, enumerateColumnValues } from './xlsx-io.js';
import { mergeEntries, diffEntries } from './merge.js';
import { debouncedSave } from './state.js';

export function openImportWizard(state, { mode = 'first', onDone }) {
  const modal = document.getElementById('wizard-modal');
  const card  = document.getElementById('wizard-card');
  modal.hidden = false;

  pickFile(bytes => {
    const sheets = listSheets(bytes);
    const w = createWizard({ sheets, mode, prior: state.importMeta });
    if (w.sheet) {
      const parsed = parseSheet(bytes, w.sheet);
      setSheet(w, w.sheet, parsed);
    }
    renderStep();

    function renderStep() {
      switch (w.step) {
        case 'sheet':             renderSheet(); break;
        case 'eligibility-col':   renderEligibilityCol(); break;
        case 'eligible-values':   renderEligibleValues(); break;
        case 'name-col':          renderNameCol(); break;
        case 'columns':           renderColumns(); break;
        case 'review':            renderReview(); break;
      }
    }

    function renderSheet() {
      card.innerHTML = `<h2>Step 1 — Pick sheet</h2>
        <select id="sheet-sel">${sheets.map(s => `<option>${s}</option>`).join('')}</select>
        <button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button>`;
      card.querySelector('#wiz-next').onclick = () => {
        const name = card.querySelector('#sheet-sel').value;
        setSheet(w, name, parseSheet(bytes, name));
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderEligibilityCol() {
      card.innerHTML = `<h2>Step 2 — Which column is the check-in column?</h2>
        ${w.headers.map(h => `<label><input type="radio" name="col" value="${h}" ${w.eligibilityCol===h?'checked':''}> ${h}</label>`).join('<br>')}
        <br><button id="wiz-next" class="btn-primary">Next →</button>`;
      card.querySelector('#wiz-next').onclick = () => {
        const chosen = card.querySelector('input[name=col]:checked')?.value;
        if (!chosen) return alert('Pick a column');
        setEligibilityCol(w, chosen);
        renderStep();
      };
    }

    function renderEligibleValues() {
      const values = enumerateColumnValues(w.rows, w.eligibilityCol);
      card.innerHTML = `<h2>Step 3 — Which values mean "eligible"?</h2>
        ${values.map(v => `<label><input type="checkbox" value="${v.value}" ${w.eligibleValues.includes(v.value)?'checked':''}> <code>${v.value || '(empty)'}</code> — ${v.count} rows</label>`).join('<br>')}
        <br><button id="wiz-next" class="btn-primary">Next →</button>`;
      card.querySelector('#wiz-next').onclick = () => {
        const chosen = [...card.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value);
        if (chosen.length === 0) return alert('Pick at least one value');
        setEligibleValues(w, chosen);
        renderStep();
      };
    }

    function renderNameCol() {
      const opts = w.headers.filter(h => h !== w.eligibilityCol);
      card.innerHTML = `<h2>Step 4 — Which column is the name?</h2>
        ${opts.map(h => `<label><input type="radio" name="nc" value="${h}" ${w.nameCol===h?'checked':''}> ${h}</label>`).join('<br>')}
        <br><button id="wiz-next" class="btn-primary">Next →</button>`;
      card.querySelector('#wiz-next').onclick = () => {
        const chosen = card.querySelector('input[name=nc]:checked')?.value;
        if (!chosen) return alert('Pick a column');
        setNameCol(w, chosen);
        renderStep();
      };
    }

    function renderColumns() {
      const other = w.headers.filter(h => h !== w.eligibilityCol && h !== w.nameCol);
      card.innerHTML = `<h2>Step 5 — Columns to store / display</h2>
        <table><tr><th>Column</th><th>Store</th><th>Display</th></tr>
        ${other.map(h => `<tr><td>${h}</td>
          <td><input type="checkbox" data-store="${h}" ${w.storedCols.includes(h)?'checked':''}></td>
          <td><input type="checkbox" data-display="${h}" ${w.displayCols.includes(h)?'checked':''}></td>
        </tr>`).join('')}</table>
        <button id="wiz-next" class="btn-primary">Next →</button>`;
      card.querySelector('#wiz-next').onclick = () => {
        const stored = [...card.querySelectorAll('[data-store]:checked')].map(i => i.dataset.store);
        const display = [...card.querySelectorAll('[data-display]:checked')].map(i => i.dataset.display);
        const invalid = display.filter(d => !stored.includes(d));
        if (invalid.length) return alert('Display columns must also be stored: ' + invalid.join(', '));
        setStoredCols(w, stored);
        setDisplayCols(w, display);
        renderStep();
      };
    }

    function renderReview() {
      const { entries, totalCount, eligibleCount } = buildEntries(w);
      let diff = null;
      if (mode === 'reimport') diff = diffEntries(state.entries, entries);
      card.innerHTML = `<h2>Step 6 — Review</h2>
        <p>${eligibleCount} eligible of ${totalCount} total from sheet "${w.sheet}".</p>
        <p>Name = "${w.nameCol}". Display = ${w.displayCols.map(c=>`"${c}"`).join(', ') || '(none)'}.</p>
        ${diff ? `<p>Changes: +${diff.newCount} new eligible, ${diff.lateCheckinCount} late check-ins, ${diff.disappearedCount} disappeared (kept as-is).</p>` : ''}
        <button id="wiz-confirm" class="btn-primary">${mode==='reimport'?'Confirm Merge':'Confirm Import'}</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button>`;
      card.querySelector('#wiz-confirm').onclick = () => {
        if (mode === 'first') {
          state.entries = entries;
        } else {
          state.entries = mergeEntries(state.entries, entries);
        }
        state.importMeta = buildImportMeta(w);
        debouncedSave(state);
        close();
        onDone?.();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function close() { modal.hidden = true; card.innerHTML = ''; }
  });
}

function pickFile(cb) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.xls,.csv';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    cb(new Uint8Array(buf));
  };
  input.click();
}
```

- [ ] **Step 2: Manual smoke test**

Run `python3 -m http.server 8765`, open `http://localhost:8765`, click Import Excel, step through the wizard with a hand-crafted `.xlsx`. Verify entries show up in the Setup view.

- [ ] **Step 3: Commit**

```bash
git add js/wizard-ui.js
git commit -m "feat: multi-step import wizard UI"
```

---

## Task 13: Live view — dropdown, stage, batch picker, draw loop

**Files:**
- Create: `js/live.js`

- [ ] **Step 1: Implement**

Create `js/live.js`:
```js
import {
  eligiblePool, remainingForPrize, drawnCountForPrize, commitDraw, undoLastDraw,
  isEventComplete, debouncedSave, addPrize, retirePrize, removePrize, canReducePrizeQuantity,
} from './state.js';
import { renderSlotPicker, renderFlashGrid, burstConfetti, formatDisplayFields } from './picker.js';
import { openImportWizard } from './wizard-ui.js';
import { buildWinnersCsv, downloadTextFile } from './io.js';

const BATCH_SIZES = [1, 2, 3, 4, 5, 10, 20];

export function initLiveView(state, { onBackToSetup }) {
  const $ = id => document.getElementById(id);

  let activePrizeId = state.live?.currentPrizeId ?? null;
  let pendingDraw = null;  // { prize, winners } — uncommitted

  function renderPrizeDropdown() {
    const showDrawn = $('show-drawn-toggle').checked;
    const list = state.prizes.filter(p => !p.retired && (showDrawn || remainingForPrize(state, p.id) > 0));
    $('prize-dropdown').innerHTML = `<option value="">— Select prize —</option>` + list.map(p => {
      const drawn = drawnCountForPrize(state, p.id);
      return `<option value="${p.id}" ${activePrizeId===p.id?'selected':''}>${p.name} — ${drawn}/${p.quantity} drawn</option>`;
    }).join('');
  }

  function renderStage() {
    const sc = $('stage-content');
    if (!activePrizeId) {
      sc.innerHTML = `<div class="idle-placeholder">Select a prize to begin</div>`;
      return;
    }
    const prize = state.prizes.find(p => p.id === activePrizeId);
    const remaining = remainingForPrize(state, prize.id);
    const availableSizes = BATCH_SIZES.map(n => Math.min(n, remaining)).filter((v,i,a) => v > 0 && a.indexOf(v) === i);
    sc.innerHTML = `
      <div class="prize-card">${escapeHtml(prize.name)}</div>
      <div class="batch-picker">
        ${BATCH_SIZES.map(n => `<button class="batch-pill ${n>remaining?'disabled':''}" data-n="${n}" ${n>remaining?'disabled':''}>${n}</button>`).join('')}
      </div>
      <button id="draw-btn" class="btn-primary big">DRAW</button>
    `;
    let chosen = Math.min(1, remaining);
    sc.querySelectorAll('.batch-pill').forEach(b => {
      if (Number(b.dataset.n) === chosen) b.classList.add('active');
      b.onclick = () => {
        chosen = Number(b.dataset.n);
        sc.querySelectorAll('.batch-pill').forEach(x => x.classList.toggle('active', x === b));
      };
    });
    $('draw-btn').onclick = () => runDraw(prize, chosen);
  }

  async function runDraw(prize, batchSize) {
    const pool = eligiblePool(state);
    if (pool.length < batchSize) return alert('Not enough eligible entries in the pool');
    // Random selection without replacement
    const shuffled = pool.slice().sort(() => Math.random() - 0.5);
    const winners = shuffled.slice(0, batchSize);
    pendingDraw = { prize, winners };

    const sc = $('stage-content');
    sc.innerHTML = '';
    const winnersForPicker = winners.map(w => ({
      displayName: w.name,
      displayExtra: formatDisplayFields(w.fields, state.importMeta?.displayCols ?? []),
    }));
    const poolForPicker = pool.map(e => ({
      displayName: e.name,
      displayExtra: formatDisplayFields(e.fields, state.importMeta?.displayCols ?? []),
    }));
    state.live.phase = 'animating';

    if (batchSize === 1) {
      await renderSlotPicker(sc, poolForPicker, winnersForPicker[0]);
    } else {
      await renderFlashGrid(sc, poolForPicker, winnersForPicker);
    }
    state.live.phase = 'revealed';
    burstConfetti($('live-stage'), 100);
    renderPostDrawControls();
  }

  function renderPostDrawControls() {
    const sc = $('stage-content');
    const bar = document.createElement('div');
    bar.className = 'post-draw-bar';
    bar.innerHTML = `
      <button id="redraw-btn" class="btn-ghost">↺ Re-draw</button>
      <button id="confirm-btn" class="btn-primary">Confirm & Next →</button>
    `;
    sc.appendChild(bar);
    bar.querySelector('#redraw-btn').onclick = () => {
      pendingDraw = null;
      state.live.phase = 'idle';
      renderStage();
    };
    bar.querySelector('#confirm-btn').onclick = () => {
      if (!pendingDraw) return;
      commitDraw(state, pendingDraw.prize.id, pendingDraw.winners);
      pendingDraw = null;
      state.live.phase = 'idle';
      debouncedSave(state);
      renderPrizeDropdown();
      if (isEventComplete(state)) {
        showEoE();
      } else {
        renderStage();
      }
    };
  }

  function showEoE() {
    $('eoe-overlay').hidden = false;
  }

  $('prize-dropdown').onchange = e => {
    activePrizeId = e.target.value || null;
    state.live.currentPrizeId = activePrizeId;
    debouncedSave(state);
    renderStage();
  };
  $('show-drawn-toggle').onchange = renderPrizeDropdown;
  $('back-to-setup-btn').onclick = onBackToSetup;
  $('eoe-export-btn').onclick = () => downloadTextFile('winners.csv', buildWinnersCsv(state), 'text/csv');
  $('eoe-setup-btn').onclick = () => { $('eoe-overlay').hidden = true; onBackToSetup(); };

  $('manage-prizes-btn').onclick = () => openManagePanel();
  $('close-manage-btn').onclick = () => $('manage-panel').hidden = true;

  function openManagePanel() {
    const panel = $('manage-panel');
    panel.hidden = false;
    renderManageList();
  }

  function renderManageList() {
    const container = $('manage-prize-list');
    container.innerHTML = state.prizes.map(p => {
      const drawn = drawnCountForPrize(state, p.id);
      const canRemove = drawn === 0;
      return `<div class="manage-row" data-pid="${p.id}">
        <input class="mp-name" value="${escapeAttr(p.name)}">
        <input class="mp-qty" type="number" value="${p.quantity}" min="${drawn}">
        <span class="mp-drawn">${drawn} drawn</span>
        ${p.retired ? '<span class="tag">retired</span>' :
          canRemove ? '<button class="mp-remove">Remove</button>' : '<button class="mp-retire">Retire</button>'}
      </div>`;
    }).join('');
    container.querySelectorAll('.manage-row').forEach(row => {
      const pid = row.dataset.pid;
      const prize = state.prizes.find(p => p.id === pid);
      row.querySelector('.mp-name').oninput = e => { prize.name = e.target.value; debouncedSave(state); renderPrizeDropdown(); };
      row.querySelector('.mp-qty').oninput = e => {
        const newQty = Math.max(1, Number(e.target.value));
        if (!canReducePrizeQuantity(state, pid, newQty)) { alert('Cannot go below drawn count'); return; }
        prize.quantity = newQty; debouncedSave(state); renderPrizeDropdown();
      };
      row.querySelector('.mp-remove')?.addEventListener('click', () => {
        if (!confirm('Remove this prize?')) return;
        removePrize(state, pid); debouncedSave(state); renderManageList(); renderPrizeDropdown();
      });
      row.querySelector('.mp-retire')?.addEventListener('click', () => {
        if (!confirm('Retire this prize? It will be hidden from the dropdown but kept in history.')) return;
        retirePrize(state, pid); debouncedSave(state); renderManageList(); renderPrizeDropdown();
      });
    });
  }

  $('manage-add-prize-btn').onclick = () => {
    const name = prompt('Prize name?'); if (!name) return;
    const qty = Math.max(1, Number(prompt('Quantity?') || 1));
    addPrize(state, name, qty); debouncedSave(state); renderManageList(); renderPrizeDropdown();
  };

  $('reimport-btn').onclick = () => {
    openImportWizard(state, { mode: 'reimport', onDone: () => { renderPrizeDropdown(); renderManageList(); renderStage(); } });
  };

  // Initial render
  renderPrizeDropdown();
  renderStage();
}

function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]); }
function escapeAttr(s) { return escapeHtml(s); }
```

- [ ] **Step 2: Manual smoke test**

Load page, import a sample sheet, add 2 prizes, click Start Live Event. Verify:
- Dropdown shows prizes with "0/N drawn".
- Selecting a prize activates stage with batch pills + DRAW button.
- Click DRAW — flash-grid plays, winners revealed, Re-draw + Confirm buttons appear.
- Re-draw returns to pre-draw state.
- Confirm commits and updates the dropdown "1/N drawn".
- When all prizes exhausted, EoE overlay appears.

- [ ] **Step 3: Commit**

```bash
git add js/live.js
git commit -m "feat: live view — prize dropdown, draw loop, manage panel, EoE"
```

---

## Task 14: QA pass — resume + late check-in flow + edge cases

**Files:**
- Modify: whatever surfaces during manual QA.

- [ ] **Step 1: Walk through the full-event rehearsal**

Scenario:
1. Clear localStorage.
2. Import a 10-row Excel with Check-in column (6 Yes, 4 No).
3. Add 3 prizes: Grand ×1, Silver ×2, Door ×5. Note: 5+2+1 = 8 > 6 eligible — intentional for testing re-import.
4. Start Live. Draw Grand ×1, Silver ×2. Remaining eligible: 3.
5. Try to draw Door ×5 → should block with "Not enough entries".
6. Open Manage Prizes → Re-import check-ins with 4 additional Yes entries → eligible pool now 7 (3 + 4).
7. Draw Door ×5 → success.
8. EoE overlay appears → export CSV → verify 8 rows.
9. Reload page mid-event (before EoE), verify Resume dialog works.

- [ ] **Step 2: Fix anything that breaks**

Create a scratch commit per fix.

- [ ] **Step 3: Update README with full feature list and the QA checklist from §4**

- [ ] **Step 4: Final commit**

```bash
git add README.md <any fixed files>
git commit -m "docs: QA checklist and README feature list"
```

---

## Task 15: Full test run + lint sweep

- [ ] **Step 1: Run all tests**

```bash
npm test
```
Expected: all suites pass, ≥ 30 tests total.

- [ ] **Step 2: Scan for leftover wheel-of-names-isms**

```bash
grep -rn "preset\|pickwheel\|wheel-of-names" js/ css/ index.html || true
```
Expected: no matches (except any intentional reference in README to the fork origin).

- [ ] **Step 3: If anything found, remove and recommit**

- [ ] **Step 4: Tag ready-for-event**

```bash
git tag v1.0.0-rc1
```
(No push unless user asks.)

---

## Done

All 15 tasks complete. App is ready for a live Maybank lucky-draw event.
