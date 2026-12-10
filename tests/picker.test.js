import { describe, it, expect } from 'vitest';
import { gridShapeForBatchSize, formatDisplayFields } from '../js/picker.js';

describe('gridShapeForBatchSize', () => {
  it('up to 5 wide, 1 row', () => {
    expect(gridShapeForBatchSize(1)).toEqual({ cols: 1, rows: 1 });
    expect(gridShapeForBatchSize(5)).toEqual({ cols: 5, rows: 1 });
  });
  it('10 → 5x2', () => expect(gridShapeForBatchSize(10)).toEqual({ cols: 5, rows: 2 }));
  it('20 → 5x4', () => expect(gridShapeForBatchSize(20)).toEqual({ cols: 5, rows: 4 }));
  it('intermediate 7 → 5x2', () => {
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
    expect(formatDisplayFields({}, null)).toBe('');
  });
});
