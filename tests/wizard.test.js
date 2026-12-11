import { describe, it, expect } from 'vitest';
import {
  createWizard, setSheet, setEligibilityCol, setEligibleValues, setRestrictedValues,
  setNameCol, setStoredCols, setDisplayCols, buildEntries, buildImportMeta,
  isReadyToConfirm, DEFAULT_YES_VALUES,
} from '../js/wizard.js';

const HEADERS = ['Name', 'Dept', 'Check-in', 'Email'];
const ROWS = [
  { Name: 'A', Dept: 'R', 'Check-in': 'Yes', Email: 'a@x' },
  { Name: 'B', Dept: 'T', 'Check-in': 'No',  Email: 'b@x' },
  { Name: 'C', Dept: 'R', 'Check-in': 'Y',   Email: 'c@x' },
];

describe('wizard flow', () => {
  it('walks through steps and builds eligible entries', () => {
    const w = createWizard({ sheets: ['Attendees', 'Backup'] });
    expect(w.step).toBe('sheet');
    setSheet(w, 'Attendees', { headers: HEADERS, rows: ROWS });
    expect(w.step).toBe('eligibility-col');

    setEligibilityCol(w, 'Check-in');
    expect(w.eligibleValues).toEqual(expect.arrayContaining(['Yes', 'Y']));

    setEligibleValues(w, ['Yes', 'Y']);
    setNameCol(w, 'Name');
    setStoredCols(w, ['Dept', 'Email']);
    setDisplayCols(w, ['Dept']);
    expect(isReadyToConfirm(w)).toBe(true);

    const { entries, totalCount, eligibleCount } = buildEntries(w);
    expect(totalCount).toBe(3);
    expect(eligibleCount).toBe(2);
    expect(entries.map(e => e.name)).toEqual(['A', 'B', 'C']);
    expect(entries[0].fields).toEqual({ Dept: 'R', Email: 'a@x' });
    expect(entries[0].eligible).toBe(true);
    expect(entries[1].eligible).toBe(false);
    expect(entries[0].drawnFor).toBeNull();
  });

  it('auto-advances past sheet step when only one sheet', () => {
    const w = createWizard({ sheets: ['Only'] });
    expect(w.step).toBe('eligibility-col');
    expect(w.sheet).toBe('Only');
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

  it('buildImportMeta captures all mapping choices', () => {
    const w = createWizard({ sheets: ['S'] });
    setSheet(w, 'S', { headers: HEADERS, rows: ROWS });
    setEligibilityCol(w, 'Check-in');
    setEligibleValues(w, ['Yes']);
    setNameCol(w, 'Name');
    setStoredCols(w, ['Dept']);
    setDisplayCols(w, ['Dept']);
    const meta = buildImportMeta(w);
    expect(meta.sheetName).toBe('S');
    expect(meta.eligibilityCol).toBe('Check-in');
    expect(meta.eligibleValues).toEqual(['Yes']);
    expect(meta.nameCol).toBe('Name');
    expect(meta.storedCols).toEqual(['Dept']);
    expect(meta.displayCols).toEqual(['Dept']);
  });

  it('prior importMeta prefills choices on re-import', () => {
    const prior = {
      sheetName: 'S',
      eligibilityCol: 'Check-in',
      eligibleValues: ['Yes'],
      restrictedValues: [],
      nameCol: 'Name',
      storedCols: ['Dept'],
      displayCols: ['Dept'],
    };
    const w = createWizard({ sheets: ['S'], mode: 'reimport', prior });
    setSheet(w, 'S', { headers: HEADERS, rows: ROWS });
    expect(w.eligibilityCol).toBe('Check-in');
    expect(w.eligibleValues).toEqual(['Yes']);
    expect(w.restrictedValues).toEqual([]);
    expect(w.nameCol).toBe('Name');
    expect(w.storedCols).toEqual(['Dept']);
    expect(w.displayCols).toEqual(['Dept']);
  });

  it('restricted values flag entries and are subset of eligible', () => {
    const w = createWizard({ sheets: ['S'] });
    setSheet(w, 'S', { headers: HEADERS, rows: [
      { Name: 'A', Dept: 'R', 'Check-in': 'Yes',           Email: 'a@x' },
      { Name: 'B', Dept: 'T', 'Check-in': 'Yes-restricted', Email: 'b@x' },
      { Name: 'C', Dept: 'R', 'Check-in': 'No',            Email: 'c@x' },
    ]});
    setEligibilityCol(w, 'Check-in');
    setEligibleValues(w, ['Yes', 'Yes-restricted']);
    setRestrictedValues(w, ['Yes-restricted']);
    setNameCol(w, 'Name');
    setStoredCols(w, []);
    setDisplayCols(w, []);

    const { entries, eligibleCount, restrictedCount } = buildEntries(w);
    expect(eligibleCount).toBe(2);
    expect(restrictedCount).toBe(1);
    expect(entries.find(e => e.name === 'A').restricted).toBe(false);
    expect(entries.find(e => e.name === 'B').restricted).toBe(true);
    expect(entries.find(e => e.name === 'C').restricted).toBe(false);

    const meta = buildImportMeta(w);
    expect(meta.restrictedValues).toEqual(['Yes-restricted']);
  });

  it('setRestrictedValues rejects values not in eligible', () => {
    const w = createWizard({ sheets: ['S'] });
    setSheet(w, 'S', { headers: HEADERS, rows: ROWS });
    setEligibilityCol(w, 'Check-in');
    setEligibleValues(w, ['Yes']);
    expect(() => setRestrictedValues(w, ['Never'])).toThrow(/not in eligible/);
  });

  it('changing eligible values drops restricted values no longer eligible', () => {
    const w = createWizard({ sheets: ['S'] });
    setSheet(w, 'S', { headers: HEADERS, rows: ROWS });
    setEligibilityCol(w, 'Check-in');
    setEligibleValues(w, ['Yes', 'Y']);
    setRestrictedValues(w, ['Y']);
    expect(w.restrictedValues).toEqual(['Y']);
    setEligibleValues(w, ['Yes']); // Y removed
    expect(w.restrictedValues).toEqual([]);
  });
});
