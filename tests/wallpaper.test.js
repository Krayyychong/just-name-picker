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
  it('false for small url', () => {
    expect(isTooLarge('data:image/jpeg;base64,AAA')).toBe(false);
  });
  it('WALLPAPER_SOFT_LIMIT_BYTES defined', () => {
    expect(WALLPAPER_SOFT_LIMIT_BYTES).toBeGreaterThan(1_000_000);
  });
});
