import { describe, it, expect } from 'vitest';
import { createEmptyState, commitDraw, addPrize } from '../js/state.js';
import { exportStateJson, importStateJson, buildWinnersCsv } from '../js/io.js';

function seeded() {
  const s = createEmptyState();
  s.wallpaperDataUrl = 'data:image/jpeg;base64,AAA';
  s.importMeta = {
    sheetName: 'S', eligibilityCol: 'c', eligibleValues: ['Yes'],
    nameCol: 'Name', displayCols: ['Dept'], storedCols: ['Dept', 'Email'],
  };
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
