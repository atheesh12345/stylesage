import { describe, expect, it } from 'vitest';
import { colorRule, formalityRule, freshnessRule, lastWornMap, pairHarmony, patternRule, targetWarmth, weatherRule } from './rules.js';
import { layerAllowed, recommend, ruleExplanation, scoreOutfit } from './recommend.js';
import type { EngineInput, EngineItem, WeatherSnapshot } from './types.js';

let n = 0;
const item = (o: Partial<EngineItem> & Pick<EngineItem, 'category'>): EngineItem => ({
  id: o.id ?? `i${++n}`, name: o.name ?? o.id ?? `Item ${n}`, subType: o.category, colors: [{ hex: '#ffffff', share: 1 }],
  pattern: 'solid', formality: 'casual', warmth: 3, ...o,
});
const hex = (h: string) => [{ hex: h, share: 1 }];

const weather = (feelsLikeC: number, precipProb = 0): WeatherSnapshot => ({
  feelsLikeC, tempC: feelsLikeC, minC: feelsLikeC - 4, maxC: feelsLikeC + 4, precipProb, windKmh: 5, code: 0, condition: 'Clear',
});

describe('colour harmony on the HSL wheel', () => {
  it('classifies classic pairings', () => {
    expect(pairHarmony('#1f2a44', '#ffffff').harmony).toBe('neutral'); // navy + white
    expect(pairHarmony('#1e88e5', '#f57c00').harmony).toBe('complementary'); // blue + orange
    expect(pairHarmony('#1e88e5', '#00acc1').harmony).toBe('analogous'); // blue + teal
    expect(pairHarmony('#d32f2f', '#9ccc65').harmony).toBe('clash'); // red + yellow-green
    expect(pairHarmony('#1565c0', '#90caf9')).toEqual({ harmony: 'monochrome', score: 0.9 }); // dark + light blue
  });

  it('scores a neutral pairing above a clash and flags the clash', () => {
    const good = colorRule({ top: item({ category: 'top', colors: hex('#b71c1c') }), bottom: item({ category: 'bottom', colors: hex('#1f2a44') }) });
    const bad = colorRule({ top: item({ category: 'top', colors: hex('#d32f2f') }), bottom: item({ category: 'bottom', colors: hex('#9ccc65') }) });
    expect(good.score).toBeGreaterThan(0.85);
    expect(bad.score).toBeLessThan(0.4);
    expect(bad.warnings).toContain('Top and bottom colours clash');
  });

  it('penalises three loud hues', () => {
    const r = colorRule({
      top: item({ category: 'top', colors: hex('#d32f2f') }),
      bottom: item({ category: 'bottom', colors: hex('#1e88e5') }),
      outerwear: item({ category: 'outerwear', colors: hex('#fbc02d') }),
    });
    expect(r.warnings).toContain('Three or more bold colours');
  });
});

describe('formality', () => {
  const shirt = item({ category: 'top', name: 'Shirt', formality: 'formal' });
  const trousers = item({ category: 'bottom', name: 'Trousers', formality: 'formal' });
  const gymTee = item({ category: 'top', name: 'Gym tee', formality: 'sports' });
  const shorts = item({ category: 'bottom', name: 'Shorts', formality: 'sports' });
  const kurta = item({ category: 'top', name: 'Kurta', formality: 'ethnic' });

  it('matches occasion dress codes', () => {
    expect(formalityRule({ top: shirt, bottom: trousers }, 'office').score).toBe(1);
    expect(formalityRule({ top: gymTee, bottom: shorts }, 'office').score).toBe(0);
    expect(formalityRule({ top: gymTee, bottom: shorts }, 'gym').score).toBe(1);
    expect(formalityRule({ top: kurta, bottom: trousers }, 'wedding').score).toBeGreaterThan(formalityRule({ top: shirt, bottom: shorts }, 'wedding').score);
  });

  it('penalises mixing formal with sportswear', () => {
    const r = formalityRule({ top: shirt, bottom: shorts }, 'casual');
    expect(r.detail).toMatch(/very formal and very casual/);
  });
});

describe('weather', () => {
  const tee = item({ category: 'top', warmth: 1 });
  const shorts = item({ category: 'bottom', warmth: 1 });
  const sweater = item({ category: 'top', warmth: 4 });
  const jeans = item({ category: 'bottom', warmth: 3 });
  const coat = item({ category: 'outerwear', subType: 'coat', warmth: 5 });

  it('maps temperature to target warmth', () => {
    expect(targetWarmth(35)).toBeLessThan(targetWarmth(22));
    expect(targetWarmth(2)).toBe(5);
  });

  it('prefers light clothes when hot and layers when cold', () => {
    expect(weatherRule({ top: tee, bottom: shorts }, weather(34)).score).toBeGreaterThan(0.9);
    expect(weatherRule({ top: sweater, bottom: jeans, outerwear: coat }, weather(34)).warnings).toContain('Might be too warm');
    expect(weatherRule({ top: sweater, bottom: jeans, outerwear: coat }, weather(3)).score).toBeGreaterThan(weatherRule({ top: tee, bottom: shorts }, weather(3)).score);
  });

  it('warns about open shoes in the rain and copes without weather', () => {
    const sandals = item({ category: 'shoes', subType: 'sandals' });
    expect(weatherRule({ top: tee, bottom: shorts, shoes: sandals }, weather(28, 80)).warnings?.join()).toMatch(/rain/);
    expect(weatherRule({ top: tee, bottom: shorts }, null).score).toBe(0.7);
  });
});

describe('pattern clash avoidance', () => {
  it('likes one statement piece and dislikes stripes with checks', () => {
    const striped = item({ category: 'top', pattern: 'striped' });
    expect(patternRule({ top: striped, bottom: item({ category: 'bottom' }) }).score).toBe(1);
    expect(patternRule({ top: striped, bottom: item({ category: 'bottom', pattern: 'checked' }) }).score).toBe(0.3);
  });
});

describe('freshness', () => {
  const top = item({ id: 'top', category: 'top', name: 'Blue shirt' });
  const bottom = item({ id: 'bottom', category: 'bottom', name: 'Chinos' });
  const today = '2026-12-07';

  it('penalises items worn recently, fading over the window', () => {
    const log = (date: string) => [{ date, itemIds: ['top'] }];
    const score = (date: string) => freshnessRule({ top, bottom }, lastWornMap(log(date), today), [], today, 7).score;
    expect(score('2026-12-06')).toBeLessThan(score('2026-12-03'));
    expect(score('2026-12-03')).toBeLessThan(score('2026-11-20'));
    expect(freshnessRule({ top, bottom }, lastWornMap(log('2026-12-06'), today), [], today, 7).detail).toBe('Blue shirt worn yesterday');
  });

  it('punishes repeating the exact outfit and can be switched off', () => {
    const log = [{ date: '2026-12-01', itemIds: ['top', 'bottom'] }];
    const r = freshnessRule({ top, bottom }, lastWornMap(log, today), log, today, 7);
    expect(r.detail).toMatch(/Same outfit as 6 days ago/);
    expect(freshnessRule({ top, bottom }, lastWornMap(log, today), log, today, 0).score).toBe(1);
  });

  it('gives a small bonus to forgotten clothes', () => {
    const old = [{ date: '2026-10-01', itemIds: ['top', 'bottom'] }];
    expect(freshnessRule({ top, bottom }, lastWornMap(old, today), old, today, 7).score).toBe(1);
  });
});

describe('recommend', () => {
  const wardrobe: EngineItem[] = [
    item({ id: 'oxford', name: 'White oxford', category: 'top', formality: 'smart_casual', warmth: 2, colors: hex('#f5f5f5') }),
    item({ id: 'tee', name: 'Red tee', category: 'top', formality: 'casual', warmth: 1, colors: hex('#c62828') }),
    item({ id: 'polo', name: 'Green polo', category: 'top', formality: 'smart_casual', warmth: 2, colors: hex('#9ccc65') }),
    item({ id: 'chinos', name: 'Navy chinos', category: 'bottom', formality: 'smart_casual', warmth: 3, colors: hex('#1f2a44') }),
    item({ id: 'jeans', name: 'Blue jeans', category: 'bottom', formality: 'casual', warmth: 3, colors: hex('#3b5b8c') }),
    item({ id: 'trackpants', name: 'Track pants', category: 'bottom', formality: 'sports', warmth: 2, colors: hex('#212121') }),
    item({ id: 'dress', name: 'Floral dress', category: 'dress', formality: 'casual', warmth: 2, pattern: 'floral', colors: hex('#ef9a9a') }),
    item({ id: 'blazer', name: 'Grey blazer', category: 'outerwear', subType: 'blazer', formality: 'formal', warmth: 3, colors: hex('#616161') }),
    item({ id: 'parka', name: 'Parka', category: 'outerwear', subType: 'coat', formality: 'casual', warmth: 5, colors: hex('#33691e') }),
    item({ id: 'loafers', name: 'Brown loafers', category: 'shoes', subType: 'loafers', formality: 'smart_casual', colors: hex('#5d4037') }),
    item({ id: 'sneakers', name: 'White sneakers', category: 'shoes', subType: 'sneakers', formality: 'casual', colors: hex('#fafafa') }),
  ];
  const base: EngineInput = { items: wardrobe, wearLog: [], weather: weather(24), occasion: 'office', today: '2026-12-07', freshnessDays: 7 };

  it('ranks office-appropriate outfits first with full breakdowns', () => {
    const r = recommend(base);
    expect(r[0]!.itemIds).toEqual(expect.arrayContaining(['oxford', 'chinos', 'loafers']));
    expect(r[0]!.breakdown.map((c) => c.key)).toEqual(['color', 'formality', 'weather', 'pattern', 'freshness']);
    expect(r[0]!.score).toBeGreaterThan(80);
    expect(r.every((o, i) => i === 0 || o.score <= r[0]!.score)).toBe(true);
    expect(r.find((o) => o.itemIds.includes('trackpants'))?.score ?? 0).toBeLessThan(r[0]!.score - 15);
  });

  it('adds a warm layer only when it is cold', () => {
    const cold = recommend({ ...base, weather: weather(4), occasion: 'casual' });
    expect(cold[0]!.slots.outerwear?.id).toBe('parka');
    const hot = recommend({ ...base, weather: weather(33), occasion: 'casual' });
    expect(hot[0]!.slots.outerwear).toBeUndefined();
  });

  it('steers away from yesterday’s clothes', () => {
    const r = recommend({ ...base, wearLog: [{ date: '2026-12-06', itemIds: ['oxford', 'chinos'] }] });
    expect(r[0]!.itemIds).not.toContain('oxford');
  });

  it('keeps the list diverse and includes dresses', () => {
    const r = recommend({ ...base, occasion: 'casual', limit: 6 });
    const tops = r.slice(0, 3).map((o) => o.slots.top?.id ?? o.slots.dress?.id);
    expect(new Set(tops).size).toBe(3);
    expect(r.some((o) => o.slots.dress)).toBe(true);
    // ordering adjustments are recorded, never hidden
    const adjusted = r.filter((o) => o.variety);
    expect(adjusted.length).toBeGreaterThan(0);
    expect(adjusted[0]!.variety!.penalty).toBeGreaterThan(0);
    expect(adjusted[0]!.variety!.sharedWith.length).toBeGreaterThan(0);
  });

  it('is deterministic and explains itself without an LLM', () => {
    expect(recommend(base)).toEqual(recommend(base));
    expect(ruleExplanation(recommend(base)[0]!, base)).toMatch(/White oxford, Navy chinos and Brown loafers for 24°C: /);
  });

  it('handles empty and partial wardrobes', () => {
    expect(recommend({ ...base, items: [] })).toEqual([]);
    expect(recommend({ ...base, items: wardrobe.filter((i) => i.category === 'top') })).toEqual([]);
    expect(recommend({ ...base, items: wardrobe.filter((i) => i.category !== 'shoes') })[0]!.slots.shoes).toBeUndefined();
  });

  it('stays fast for a large wardrobe', () => {
    const big: EngineItem[] = [];
    const palette = ['#1f2a44', '#ffffff', '#c62828', '#3b5b8c', '#9ccc65', '#5d4037', '#000000', '#f5deb3'];
    for (let i = 0; i < 150; i++) {
      const category = (['top', 'top', 'bottom', 'bottom', 'outerwear', 'shoes', 'dress'] as const)[i % 7]!;
      big.push(item({ category, colors: hex(palette[i % palette.length]!), warmth: 1 + (i % 5), formality: (['casual', 'formal', 'smart_casual', 'ethnic'] as const)[i % 4] }));
    }
    const t0 = performance.now();
    const r = recommend({ ...base, items: big });
    const ms = performance.now() - t0;
    expect(r).toHaveLength(10);
    console.log(`recommend(): 150 items in ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(1500);
  });
});

describe('scoreOutfit', () => {
  it('produces a 0..100 score that is the weighted sum of the breakdown', () => {
    const o = scoreOutfit(
      { top: item({ category: 'top' }), bottom: item({ category: 'bottom', colors: hex('#1f2a44') }) },
      { items: [], wearLog: [], weather: null, occasion: 'casual', today: '2026-12-07', freshnessDays: 7 },
    );
    const sum = o.breakdown.reduce((t, c) => t + c.score * c.weight, 0);
    expect(o.score).toBeCloseTo(sum * 100, 0);
  });

  it('only adds a layer when weather or occasion calls for it, and never a blazer over ethnic wear', () => {
    const tee = item({ id: 'tee', category: 'top', subType: 't-shirt', formality: 'casual', warmth: 2 });
    const saree = item({ id: 'saree', category: 'dress', subType: 'saree', formality: 'ethnic', warmth: 2 });
    const blazer = item({ id: 'blazer', category: 'outerwear', subType: 'blazer', formality: 'formal', warmth: 3 });
    const shawl = item({ id: 'shawl', category: 'outerwear', subType: 'shawl', formality: 'ethnic', warmth: 3 });
    const warm = { weather: weather(30), occasion: 'casual' as const };
    expect(layerAllowed({ top: tee }, blazer, warm)).toBe(false);
    expect(layerAllowed({ top: tee }, blazer, { weather: null, occasion: 'office' })).toBe(true);
    expect(layerAllowed({ dress: saree }, blazer, { weather: weather(2), occasion: 'wedding' })).toBe(false);
    expect(layerAllowed({ dress: saree }, shawl, { weather: null, occasion: 'wedding' })).toBe(true);
    expect(layerAllowed({ top: tee }, shawl, { weather: weather(2), occasion: 'casual' })).toBe(true);
  });

  it('marks down a heavy top over a very light bottom', () => {
    const sweater = item({ category: 'top', subType: 'sweater', warmth: 4 });
    const shorts = item({ category: 'bottom', subType: 'shorts', warmth: 1 });
    const chinos = item({ category: 'bottom', subType: 'chinos', warmth: 3 });
    expect(weatherRule({ top: sweater, bottom: shorts }, null).score).toBeLessThan(weatherRule({ top: sweater, bottom: chinos }, null).score);
    expect(weatherRule({ top: sweater, bottom: shorts }, weather(16)).score).toBeLessThan(weatherRule({ top: sweater, bottom: chinos }, weather(16)).score);
  });
});
