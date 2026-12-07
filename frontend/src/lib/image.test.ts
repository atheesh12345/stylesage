import { describe, expect, it } from 'vitest';
import { kmeansPalette } from './image';

describe('kmeansPalette', () => {
  it('finds the main colours and their shares', () => {
    const navy: [number, number, number] = [31, 42, 68];
    const white: [number, number, number] = [245, 245, 245];
    const pts = [...Array(75).fill(navy), ...Array(25).fill(white)];
    const pal = kmeansPalette(pts);
    expect(pal.map((c) => c.hex)).toEqual(['#1f2a44', '#f5f5f5']);
    expect(pal[0]!.share).toBeCloseTo(0.75, 2);
  });

  it('merges near-identical shades and drops specks', () => {
    const pts: [number, number, number][] = [
      ...Array(50).fill([200, 30, 30]),
      ...Array(46).fill([205, 35, 32]),
      ...Array(4).fill([0, 200, 0]),
    ];
    const pal = kmeansPalette(pts);
    expect(pal).toHaveLength(1);
    expect(pal[0]!.share).toBe(1);
  });
});

import { cleanMask } from './image';

describe('cleanMask', () => {
  /** Build an RGBA buffer from an ASCII alpha map: '#' opaque, '.' faint, ' ' empty. */
  const fromMap = (rows: string[]) => {
    const w = rows[0]!.length, h = rows.length;
    const px = new Uint8ClampedArray(w * h * 4);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { px[(y * w + x) * 4 + 3] = ch === '#' ? 255 : ch === '.' ? 30 : 0; }));
    return { px, w, h, alpha: () => rows.map((_, y) => [...rows[0]!].map((__, x) => (px[(y * w + x) * 4 + 3]! > 0 ? '#' : ' ')).join('')) };
  };

  it('removes faint ghosts and small islands but keeps a second large piece', () => {
    const m = fromMap([
      '####   ###  #',
      '####   ###   ',
      '####...###   ',
      '####   ###  .',
    ]);
    cleanMask(m.px, m.w, m.h, { cell: 1 });
    expect(m.alpha()).toEqual([
      '####   ###   ',
      '####   ###   ',
      '####   ###   ',
      '####   ###   ',
    ]);
  });
});

describe('cleanMask on a striped garment', () => {
  it('keeps bands separated by small gaps together', () => {
    const rows = Array.from({ length: 30 }, (_, y) => (y % 3 === 2 ? ' '.repeat(20) : ' ' + '#'.repeat(18) + ' '));
    rows.push('                   #'); // a 1-px speck far away
    const w = 20, h = rows.length;
    const px = new Uint8ClampedArray(w * h * 4);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { px[(y * w + x) * 4 + 3] = ch === '#' ? 255 : 0; }));
    cleanMask(px, w, h, { cell: 2 });
    const kept = rows.slice(0, 30).every((r, y) => [...r].every((ch, x) => (ch === '#') === (px[(y * w + x) * 4 + 3]! > 0)));
    expect(kept).toBe(true);
  });
});
