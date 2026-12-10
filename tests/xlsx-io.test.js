import { describe, it, expect, beforeAll } from 'vitest';
import { listSheets, parseSheet, enumerateColumnValues, buildEntryHash } from '../js/xlsx-io.js';

let XLSX;
beforeAll(async () => {
  const mod = await import('xlsx');
  XLSX = mod.default ?? mod;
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
  it('is deterministic over original row cells, independent of insertion order', () => {
    const row = { Name: 'A', Dept: 'X', Email: 'a@x', Extra: '1' };
    const h1 = buildEntryHash(row);
    const h2 = buildEntryHash({ Extra: '1', Email: 'a@x', Dept: 'X', Name: 'A' });
    expect(h1).toBe(h2);
    const h3 = buildEntryHash({ ...row, Email: 'b@x' });
    expect(h3).not.toBe(h1);
  });
});
