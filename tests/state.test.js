import { describe, it, expect, beforeEach } from 'vitest';
import {
  STORAGE_KEY, createEmptyState, loadState, saveState,
  eligiblePool, commitDraw, undoLastDraw,
  canReducePrizeQuantity, remainingForPrize, drawnCountForPrize,
  retirePrize, removePrize, isEventComplete, addPrize,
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

  it('excludes restricted entries when prize.excludeRestricted is true', () => {
    const s = createEmptyState();
    s.entries = [
      { id: 'e1', name: 'A', fields: {}, eligible: true, restricted: false, drawnFor: null },
      { id: 'e2', name: 'B', fields: {}, eligible: true, restricted: true,  drawnFor: null },
      { id: 'e3', name: 'C', fields: {}, eligible: true, restricted: true,  drawnFor: null },
    ];
    const grand = { id: 'p1', name: 'Grand #1', quantity: 1, excludeRestricted: true };
    const regular = { id: 'p2', name: 'Normal', quantity: 1, excludeRestricted: false };
    expect(eligiblePool(s, grand).map(e => e.id)).toEqual(['e1']);
    expect(eligiblePool(s, regular).map(e => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(eligiblePool(s).map(e => e.id)).toEqual(['e1', 'e2', 'e3']);
  });
});

describe('drawnCountForPrize / remainingForPrize', () => {
  it('counts winners per prize across draws[]', () => {
    const s = fx();
    expect(drawnCountForPrize(s, 'p1')).toBe(1);
    expect(remainingForPrize(s, 'p1')).toBe(2);
  });
});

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

describe('canReducePrizeQuantity', () => {
  it('false if new qty < drawn count', () => {
    const s = fx();
    commitDraw(s, 'p1', s.entries.filter(e => e.id === 'e1'));
    expect(canReducePrizeQuantity(s, 'p1', 1)).toBe(false);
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

describe('addPrize', () => {
  it('appends and returns the new prize with generated id', () => {
    const s = createEmptyState();
    const p = addPrize(s, 'Silver', 5);
    expect(p.id).toMatch(/^p_/);
    expect(s.prizes).toHaveLength(1);
    expect(p.quantity).toBe(5);
    expect(p.retired).toBe(false);
    expect(p.excludeRestricted).toBe(false);
  });
});

describe('loadState / saveState', () => {
  it('roundtrips schema v2', () => {
    const s = createEmptyState();
    s.entries = [{ id: 'e1', name: 'X', fields: {}, eligible: true, drawnFor: null }];
    saveState(s);
    const loaded = loadState();
    expect(loaded.entries).toHaveLength(1);
  });
  it('returns fresh state if schema mismatch', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 1 }));
    expect(loadState().schemaVersion).toBe(2);
  });
});
