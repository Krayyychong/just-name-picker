import { buildEntryHash } from './xlsx-io.js';

export const DEFAULT_YES_VALUES = ['Y', 'y', 'YES', 'Yes', 'yes', 'TRUE', 'True', 'true', '1', '✓'];

export function createWizard({ sheets, mode = 'first', prior = null } = {}) {
  return {
    mode,
    prior,
    step: sheets.length === 1 ? 'eligibility-col' : 'sheet',
    sheets,
    sheet: sheets.length === 1 ? sheets[0] : null,
    headers: [],
    rows: [],
    eligibilityCol: null,
    eligibleValues: [],
    restrictedValues: [],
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
  if (p.restrictedValues) w.restrictedValues = p.restrictedValues.slice();
  if (p.nameCol && w.headers.includes(p.nameCol)) w.nameCol = p.nameCol;
  if (p.storedCols) w.storedCols = p.storedCols.filter(c => w.headers.includes(c));
  if (p.displayCols) w.displayCols = p.displayCols.filter(c => w.storedCols.includes(c));
}

export function setEligibilityCol(w, col) {
  if (!w.headers.includes(col)) throw new Error(`Column not in sheet: ${col}`);
  w.eligibilityCol = col;
  const distinct = new Set(w.rows.map(r => String(r[col] ?? '').trim()));
  w.eligibleValues = [...distinct].filter(v => DEFAULT_YES_VALUES.includes(v));
  w.step = 'eligible-values';
}

export function setEligibleValues(w, values) {
  w.eligibleValues = values.slice();
  // Restricted must be a subset of eligible; drop anything no longer eligible.
  w.restrictedValues = w.restrictedValues.filter(v => w.eligibleValues.includes(v));
  w.step = 'name-col';
}

export function setRestrictedValues(w, values) {
  const invalid = values.find(v => !w.eligibleValues.includes(v));
  if (invalid !== undefined) throw new Error(`Restricted value "${invalid}" is not in eligible values`);
  w.restrictedValues = values.slice();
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
  return !!(w.sheet && w.eligibilityCol && w.eligibleValues.length > 0 && w.nameCol);
}

export function buildEntries(w) {
  const eligibleSet = new Set(w.eligibleValues.map(v => String(v)));
  const restrictedSet = new Set(w.restrictedValues.map(v => String(v)));
  const entries = [];
  let eligibleCount = 0;
  let restrictedCount = 0;
  for (const row of w.rows) {
    const name = String(row[w.nameCol] ?? '').trim();
    if (!name) continue;
    const eligibleVal = String(row[w.eligibilityCol] ?? '').trim();
    const eligible = eligibleSet.has(eligibleVal);
    const restricted = eligible && restrictedSet.has(eligibleVal);
    const fields = {};
    for (const c of w.storedCols) fields[c] = String(row[c] ?? '').trim();
    entries.push({
      id: buildEntryHash(row),
      name,
      fields,
      eligible,
      restricted,
      drawnFor: null,
    });
    if (eligible) eligibleCount += 1;
    if (restricted) restrictedCount += 1;
  }
  return { entries, totalCount: entries.length, eligibleCount, restrictedCount };
}

export function buildImportMeta(w) {
  return {
    sheetName: w.sheet,
    eligibilityCol: w.eligibilityCol,
    eligibleValues: w.eligibleValues.slice(),
    restrictedValues: w.restrictedValues.slice(),
    nameCol: w.nameCol,
    displayCols: w.displayCols.slice(),
    storedCols: w.storedCols.slice(),
  };
}
