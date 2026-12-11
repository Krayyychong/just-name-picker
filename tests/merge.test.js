import { describe, it, expect } from 'vitest';
import { mergeEntries, diffEntries } from '../js/merge.js';

function existing() {
  return [
    { id: 'e1', name: 'A', fields: {}, eligible: false, drawnFor: null },
    { id: 'e2', name: 'B', fields: {}, eligible: true,  drawnFor: 'p1' },
    { id: 'e3', name: 'C', fields: {}, eligible: true,  drawnFor: null },
    { id: 'e4', name: 'D', fields: {}, eligible: true,  drawnFor: null },
  ];
}

const incoming = [
  { id: 'e1', name: 'A', fields: {}, eligible: true,  drawnFor: null },
  { id: 'e2', name: 'B', fields: {}, eligible: true,  drawnFor: null },
  { id: 'e3', name: 'C', fields: {}, eligible: true,  drawnFor: null },
  { id: 'e5', name: 'E', fields: {}, eligible: true,  drawnFor: null },
];

describe('mergeEntries', () => {
  it('preserves drawnFor, flips eligibility, adds new, keeps disappeared', () => {
    const merged = mergeEntries(existing(), incoming);
    const byId = Object.fromEntries(merged.map(e => [e.id, e]));
    expect(byId.e1.eligible).toBe(true);
    expect(byId.e2.drawnFor).toBe('p1');
    expect(byId.e4).toBeTruthy();
    expect(byId.e5).toBeTruthy();
    expect(merged).toHaveLength(5);
  });

  it('updates restricted from incoming while preserving drawnFor', () => {
    const prev = [
      { id: 'e1', name: 'A', fields: {}, eligible: true, restricted: false, drawnFor: 'p1' },
      { id: 'e2', name: 'B', fields: {}, eligible: true, restricted: true,  drawnFor: null },
    ];
    const inc = [
      { id: 'e1', name: 'A', fields: {}, eligible: true, restricted: true,  drawnFor: null },
      { id: 'e2', name: 'B', fields: {}, eligible: true, restricted: false, drawnFor: null },
    ];
    const merged = mergeEntries(prev, inc);
    const byId = Object.fromEntries(merged.map(e => [e.id, e]));
    expect(byId.e1.restricted).toBe(true);
    expect(byId.e1.drawnFor).toBe('p1'); // preserved!
    expect(byId.e2.restricted).toBe(false);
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
