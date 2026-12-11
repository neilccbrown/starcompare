import { test, expect } from '@playwright/test';
import { item, fillAvg, fillStars, useFull, useAvg, adjusted, expectNoResult } from './helpers.js';

const verdict = (page) => page.locator('#verdict');

test.beforeEach(async ({ page }) => {
  // Don't hit Cloudflare analytics from tests (avoids CORS errors and fake traffic).
  await page.route(/cloudflareinsights\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.goto('/');
});

test.describe('initial page', () => {
  test('has title, heading and no console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.reload();
    await expect(page).toHaveTitle('Star Compare');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Star Compare');
    expect(errors).toEqual([]);
  });

  test('starts empty on the Average tab', async ({ page }) => {
    await expect(page.locator('[data-tab="avg"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-tab="full"]')).toHaveAttribute('aria-selected', 'false');
    await expect(verdict(page)).toHaveText('');
    await expect(page.locator('#charts')).toBeEmpty();
    await expect(page.locator('#rank0')).toHaveText('');
    await expect(page.locator('#example')).toBeVisible();
    await expect(item(page, 'A').locator('[data-panel="full"]')).toBeHidden();
  });

  test('footer and external links are present', async ({ page }) => {
    await expect(page.locator('footer a')).toHaveAttribute('href', 'https://github.com/neilccbrown/starcompare');
    await expect(page.locator('a[href*="evanmiller.org"]')).toHaveCount(2);
  });
});

test.describe('average mode', () => {
  test('compares two items and shows verdict, ranks and chart', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await expectNoResult(page, 'B');
    await expect(verdict(page)).toHaveText('');
    await fillAvg(page, 'B', '4.4', '1200');
    expect(await adjusted(page, 'A')).toBe('4.13');
    expect(await adjusted(page, 'B')).toBe('4.35');
    await expect(verdict(page)).toHaveText('Item B ranks higher by 0.22 stars.');
    await expect(page.locator('#rank0')).toHaveText('Loser (4.13)');
    await expect(page.locator('#rank1')).toHaveText('Winner (4.35)');
    await expect(page.locator('#rank1')).toHaveClass(/win/);
    await expect(page.locator('#rank0')).not.toHaveClass(/win/);
    await expect(page.locator('#charts svg')).toBeAttached();
  });

  test('item A can win', async ({ page }) => {
    await fillAvg(page, 'A', '4.5', '1000');
    await fillAvg(page, 'B', '4.5', '10');
    await expect(verdict(page)).toContainText('Item A ranks higher by');
    await expect(page.locator('#rank0')).toHaveText(/^Winner/);
    await expect(page.locator('#rank1')).toHaveText(/^Loser/);
  });

  test('identical inputs are a tie', async ({ page }) => {
    await fillAvg(page, 'A', '4.2', '50');
    await fillAvg(page, 'B', '4.2', '50');
    await expect(verdict(page)).toHaveText('Too close to call.');
    await expect(page.locator('#rank0')).toHaveText(/^Tie/);
    await expect(page.locator('#rank1')).toHaveText(/^Tie/);
    await expect(page.locator('#rank0')).not.toHaveClass(/win/);
  });

  test('items floored at 1.0 tie', async ({ page }) => {
    await fillAvg(page, 'A', '1', '1');
    await fillAvg(page, 'B', '5', '1');
    expect(await adjusted(page, 'A')).toBe('1.00');
    expect(await adjusted(page, 'B')).toBe('1.00');
    await expect(verdict(page)).toHaveText('Too close to call.');
  });

  test('more reviews at the same average scores higher', async ({ page }) => {
    await fillAvg(page, 'A', '4', '5');
    await fillAvg(page, 'B', '4', '5000');
    await expect(verdict(page)).toContainText('Item B ranks higher');
    expect(Number(await adjusted(page, 'B'))).toBeGreaterThan(3.9);
  });

  test('updates live when edited, and clears when made invalid', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await fillAvg(page, 'B', '4.4', '1200');
    await item(page, 'B').locator('[data-count]').fill('2');
    await expect(verdict(page)).toContainText('Item A ranks higher');
    await item(page, 'B').locator('[data-count]').fill('');
    await expectNoResult(page, 'B');
    await expect(verdict(page)).toHaveText('');
    await expect(page.locator('#charts')).toBeEmpty();
    await expect(page.locator('#rank0')).toHaveText('');
    expect(await adjusted(page, 'A')).toBe('4.13');
  });

  for (const [label, avg, count] of [
    ['average below 1', '0.9', '10'],
    ['average of 0', '0', '10'],
    ['average above 5', '5.1', '10'],
    ['negative average', '-4', '10'],
    ['non-numeric average', 'abc', '10'],
    ['blank average', '', '10'],
    ['zero reviews', '4', '0'],
    ['negative reviews', '4', '-3'],
    ['fractional reviews', '4', '2.5'],
    ['non-numeric reviews', '4', 'lots'],
    ['blank reviews', '4', ''],
    ['bad thousands grouping', '4', '1,23'],
    ['exponent notation', '4', '1e3'],
    ['K with excess precision', '4', '1.2345K'],
    ['bare K', '4', 'K'],
    ['two Ks', '4', '1KK'],
  ]) {
    test(`rejects ${label}`, async ({ page }) => {
      await fillAvg(page, 'A', avg, count);
      await expectNoResult(page, 'A');
      await fillAvg(page, 'B', '4', '10');
      await expect(verdict(page)).toHaveText('');
      await expect(page.locator('#charts')).toBeEmpty();
    });
  }

  test('accepts boundary averages 1 and 5', async ({ page }) => {
    await fillAvg(page, 'A', '1', '100');
    await fillAvg(page, 'B', '5', '100');
    expect(await adjusted(page, 'A')).toBe('1.00');
    expect(Number(await adjusted(page, 'B'))).toBeGreaterThan(4.6);
    await expect(verdict(page)).toContainText('Item B ranks higher');
  });

  test('a huge review count works', async ({ page }) => {
    await fillAvg(page, 'A', '4.5', '999999999999');
    await fillAvg(page, 'B', '4.5', '10');
    await expect(verdict(page)).toContainText('Item A ranks higher');
  });

  test('HTML in inputs is not injected into the page', async ({ page }) => {
    await fillAvg(page, 'A', '<img src=x onerror=window.__x=1>', '<b>1</b>');
    await expect(page.locator('main img[src="x"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.__x)).toBeUndefined();
  });
});

test.describe('review count formats', () => {
  const cases = [
    ['1200', 1200], ['1,200', 1200], ['1.200', 1200], ['1 200', 1200], ['  42  ', 42],
    ['1.1K', 1100], ['1,5k', 1500], ['2K', 2000], ['4.500K', 4_500_000], ['1.234K', 1_234_000], ['1.23K', 1230],
    ['0.5K', 500], ['1,234,567', 1234567],
  ];
  // Full mode shows the parsed total, so use it to observe the parsing.
  for (const [text, n] of cases) {
    test(`"${text}" parses as ${n}`, async ({ page }) => {
      await useFull(page);
      await fillStars(page, 'A', { 5: text });
      await expect(item(page, 'A').locator('.sub')).toHaveText(`avg 5.00 from ${n.toLocaleString('en')} reviews`);
    });
  }

  test('equivalent formats give identical results in average mode', async ({ page }) => {
    await fillAvg(page, 'A', '4.2', '1.1K');
    await fillAvg(page, 'B', '4.2', '1,100');
    await expect(verdict(page)).toHaveText('Too close to call.');
  });
});

test.describe('full (star counts) mode', () => {
  test('tab switch swaps the inputs on both items', async ({ page }) => {
    await useFull(page);
    await expect(page.locator('[data-tab="full"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-tab="avg"]')).toHaveAttribute('aria-selected', 'false');
    for (const w of ['A', 'B']) {
      await expect(item(page, w).locator('[data-panel="full"]')).toBeVisible();
      await expect(item(page, w).locator('[data-panel="avg"]')).toBeHidden();
      await expect(item(page, w).locator('[data-star]')).toHaveCount(5);
    }
    await useAvg(page);
    await expect(item(page, 'A').locator('[data-panel="avg"]')).toBeVisible();
    await expect(item(page, 'A').locator('[data-panel="full"]')).toBeHidden();
  });

  test('computes score, average and review count', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '7', 4: '1' });
    expect(await adjusted(page, 'A')).toBe('3.59');
    await expect(item(page, 'A').locator('.sub')).toHaveText('avg 4.88 from 8 reviews');
  });

  test('compares two items; blank boxes count as zero', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '7', 4: '1' });
    await fillStars(page, 'B', { 5: '700', 4: '350', 3: '90', 2: '30', 1: '30' });
    await expect(verdict(page)).toContainText('Item B ranks higher');
    await expect(page.locator('#charts svg')).toBeAttached();
  });

  test('all boxes blank gives no result', async ({ page }) => {
    await useFull(page);
    await expectNoResult(page, 'A');
  });

  test('all zeros gives no result', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '0', 4: '0', 3: '0', 2: '0', 1: '0' });
    await expectNoResult(page, 'A');
  });

  test('a single review gives a result', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 1: '1' });
    await expect(item(page, 'A').locator('.sub')).toHaveText('avg 1.00 from 1 reviews');
  });

  for (const bad of ['-1', '1.5', 'abc', '1e3', '1,2']) {
    test(`one invalid box (${bad}) invalidates the item`, async ({ page }) => {
      await useFull(page);
      await fillStars(page, 'A', { 5: '10', 3: bad });
      await expectNoResult(page, 'A');
    });
  }

  test('fixing an invalid box restores the result', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '10', 3: 'x' });
    await expectNoResult(page, 'A');
    await fillStars(page, 'A', { 3: '2' });
    await expect(item(page, 'A').locator('.sub')).toHaveText('avg 4.67 from 12 reviews');
  });

  test('large counts are formatted with separators', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '1.5K', 4: '500' });
    await expect(item(page, 'A').locator('.sub')).toHaveText('avg 4.75 from 2,000 reviews');
  });

  test('histogram bars scale to the largest count', async ({ page }) => {
    await useFull(page);
    await fillStars(page, 'A', { 5: '100', 4: '50', 3: '0' });
    const w = (k) => item(page, 'A').locator(`[data-bar="${k}"]`).evaluate((e) => e.style.width);
    expect(await w(5)).toBe('100%');
    expect(await w(4)).toBe('50%');
    expect(await w(3)).toBe('0%');
    await fillStars(page, 'A', { 5: 'junk' });
    expect(await w(5)).toBe('0%');
    expect(await w(4)).toBe('100%');
  });

  test('average-mode values are preserved across tab switches', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await useFull(page);
    await expectNoResult(page, 'A');
    await useAvg(page);
    await expect(item(page, 'A').locator('[data-avg]')).toHaveValue('4.8');
    expect(await adjusted(page, 'A')).toBe('4.13');
  });

  test('switching tabs updates the verdict', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await fillAvg(page, 'B', '4.4', '1200');
    await expect(verdict(page)).not.toHaveText('');
    await useFull(page);
    await expect(verdict(page)).toHaveText('');
    await useAvg(page);
    await expect(verdict(page)).not.toHaveText('');
  });
});

test.describe('example button', () => {
  test('fills the example in average mode and then hides', async ({ page }) => {
    await page.locator('#example').click();
    await expect(item(page, 'A').locator('[data-avg]')).toHaveValue('4.8');
    await expect(item(page, 'A').locator('[data-count]')).toHaveValue('8');
    await expect(item(page, 'B').locator('[data-avg]')).toHaveValue('4.4');
    await expect(item(page, 'B').locator('[data-count]')).toHaveValue('1.2K');
    await expect(verdict(page)).toContainText('Item B ranks higher');
    await expect(page.locator('#example')).toBeHidden();
  });

  test('fills the example in full mode', async ({ page }) => {
    await useFull(page);
    await page.locator('#example').click();
    await expect(item(page, 'A').locator('[data-star="5"]')).toHaveValue('7');
    await expect(item(page, 'B').locator('[data-star="2"]')).toHaveValue('30');
    await expect(verdict(page)).toContainText('Item B ranks higher');
    await expect(page.locator('#example')).toBeHidden();
  });

  test('reappears when everything is cleared', async ({ page }) => {
    await page.locator('#example').click();
    await expect(page.locator('#example')).toBeHidden();
    for (const w of ['A', 'B']) {
      await item(page, w).locator('[data-avg]').fill('');
      await item(page, w).locator('[data-count]').fill('');
    }
    await expect(page.locator('#example')).toBeVisible();
  });

  test('stays hidden while a single box has text', async ({ page }) => {
    await item(page, 'B').locator('[data-count]').fill('x');
    await expect(page.locator('#example')).toBeHidden();
  });

  test('whitespace-only input still counts as blank', async ({ page }) => {
    await item(page, 'A').locator('[data-avg]').fill('   ');
    await expect(page.locator('#example')).toBeVisible();
  });

  test('visibility follows the current mode', async ({ page }) => {
    await fillAvg(page, 'A', '4', '10');
    await expect(page.locator('#example')).toBeHidden();
    await useFull(page);
    await expect(page.locator('#example')).toBeVisible();
    await useAvg(page);
    await expect(page.locator('#example')).toBeHidden();
  });
});

test.describe('star picker', () => {
  const stars = (page, w) => item(page, w).locator('.stars .star');
  const avgInput = (page, w) => item(page, w).locator('[data-avg]');

  async function pointAt(page, w, index, frac) {
    const box = await stars(page, w).nth(index).boundingBox();
    return { x: box.x + box.width * frac, y: box.y + box.height / 2 };
  }
  async function click(page, w, index, frac) {
    const { x, y } = await pointAt(page, w, index, frac);
    await page.mouse.click(x, y);
  }

  test('clicking the middle of star 4 sets a rating in (3,4]', async ({ page }) => {
    await click(page, 'A', 3, 0.5);
    const text = await avgInput(page, 'A').inputValue();
    expect(text).toMatch(/^\d\.\d$/);
    expect(Number(text)).toBeGreaterThan(3);
    expect(Number(text)).toBeLessThanOrEqual(4);
  });

  test('clicking the far right of the last star gives 5.0', async ({ page }) => {
    await click(page, 'A', 4, 0.99);
    await expect(avgInput(page, 'A')).toHaveValue('5.0');
  });

  test('clicking the first star always gives 1.0', async ({ page }) => {
    await click(page, 'A', 0, 0.2);
    await expect(avgInput(page, 'A')).toHaveValue('1.0');
    await click(page, 'A', 0, 0.9);
    await expect(avgInput(page, 'A')).toHaveValue('1.0');
  });

  test('each star gives a rating within its own band', async ({ page }) => {
    for (let i = 1; i < 5; i++) {
      await click(page, 'A', i, 0.5);
      const v = Number(await avgInput(page, 'A').inputValue());
      expect(v).toBeGreaterThan(i);
      expect(v).toBeLessThanOrEqual(i + 1);
    }
  });

  test('typed value fills the stars; invalid or out-of-range value clears them', async ({ page }) => {
    const fill = (i) => stars(page, 'A').nth(i).locator('.current').evaluate((e) => e.style.width);
    await avgInput(page, 'A').fill('3');
    // A full star fills the glyph, which sits just inside its padded box.
    expect(parseFloat(await fill(0))).toBeGreaterThan(90);
    expect(await fill(2)).toBe(await fill(0));
    expect(await fill(3)).toBe('0%');
    await avgInput(page, 'A').fill('6');
    expect(await fill(0)).toBe('0%');
    await avgInput(page, 'A').fill('abc');
    expect(await fill(2)).toBe('0%');
    await avgInput(page, 'A').fill('0.5');
    expect(await fill(0)).toBe('0%');
  });

  test('picked rating drives the comparison', async ({ page }) => {
    for (const w of ['A', 'B']) {
      await click(page, w, 4, 0.9);
      await item(page, w).locator('[data-count]').fill('20');
    }
    await expect(verdict(page)).toHaveText('Too close to call.');
  });

  test('re-picking overwrites a typed rating', async ({ page }) => {
    await avgInput(page, 'A').fill('2.2');
    await click(page, 'A', 4, 0.99);
    await expect(avgInput(page, 'A')).toHaveValue('5.0');
  });

  test.describe('mouse only', () => {
    test.skip(({ isMobile }) => isMobile, 'hover and right-click are mouse features');

    test('hover shows a tooltip, leaving hides it', async ({ page }) => {
      const tip = item(page, 'A').locator('.tip');
      await expect(tip).toBeHidden();
      const { x, y } = await pointAt(page, 'A', 2, 0.5);
      await page.mouse.move(x, y);
      await expect(tip).toBeVisible();
      await expect(tip).toHaveText(/^[1-5]\.\d$/);
      await page.mouse.move(5, 5);
      await expect(tip).toBeHidden();
    });

    test('dragging selects the rating at release', async ({ page }) => {
      const a = await pointAt(page, 'A', 0, 0.5);
      const b = await pointAt(page, 'A', 4, 0.99);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 5 });
      await page.mouse.up();
      await expect(avgInput(page, 'A')).toHaveValue('5.0');
    });

    test('right click does not set a rating', async ({ page }) => {
      const { x, y } = await pointAt(page, 'A', 3, 0.5);
      await page.mouse.click(x, y, { button: 'right' });
      await expect(avgInput(page, 'A')).toHaveValue('');
    });
  });
});

test.describe('result stars between items', () => {
  test('are blanked while incomplete and filled when both are valid', async ({ page }) => {
    const compare = page.locator('#compare');
    await expect(compare).toHaveClass(/empty/);
    await fillAvg(page, 'A', '4.8', '8');
    await expect(compare).toHaveClass(/empty/);
    await fillAvg(page, 'B', '4.4', '1200');
    await expect(compare).not.toHaveClass(/empty/);
    const p = (k, i) => page.locator(`[data-vstack="${k}"] .vfill`).nth(i).evaluate((e) => parseFloat(e.style.getPropertyValue('--p')));
    // B scores 4.35: four whole stars plus about a third of the fifth.
    expect(await p(1, 3)).toBe(100);
    expect(await p(1, 4)).toBeCloseTo(35, 0);
    // A scores 4.13.
    expect(await p(0, 3)).toBe(100);
    expect(await p(0, 4)).toBeCloseTo(13, 0);
  });
});

test.describe('chart foldout', () => {
  test('is collapsed by default, expands and stays open across edits', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await fillAvg(page, 'B', '4.4', '1200');
    const details = page.locator('#charts details');
    await expect(details).not.toHaveAttribute('open', '');
    await page.getByText('More info').click();
    await expect(details).toHaveAttribute('open', '');
    await expect(page.locator('#charts svg')).toBeVisible();
    await expect(page.locator('#charts svg text', { hasText: 'Item A' })).toBeVisible();
    await expect(page.locator('#charts svg text', { hasText: 'Item B' })).toBeVisible();
    await item(page, 'A').locator('[data-count]').fill('9');
    await expect(details).toHaveAttribute('open', '');
  });

  test('shows the adjusted scores and averages', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '8');
    await fillAvg(page, 'B', '4.4', '1200');
    await page.getByText('More info').click();
    const svg = page.locator('#charts svg');
    await expect(svg).toContainText('avg 4.80');
    await expect(svg).toContainText('avg 4.40');
    await expect(svg).toContainText('4.13');
    await expect(svg).toContainText('4.35');
  });
});

test.describe('keyboard and accessibility', () => {
  test('tabs have roles and accessible names', async ({ page }) => {
    await expect(page.getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'Number of reviews at each star rating' })).toBeVisible();
  });

  test('can complete a comparison by keyboard alone', async ({ page }) => {
    await item(page, 'A').locator('[data-avg]').focus();
    await page.keyboard.type('4.8');
    await page.keyboard.press('Tab');
    await page.keyboard.type('8');
    await expect(item(page, 'A').locator('[data-count]')).toHaveValue('8');
    expect(await adjusted(page, 'A')).toBe('4.13');
  });

  test('tabs can be activated with the keyboard', async ({ page }) => {
    await page.locator('[data-tab="full"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-tab="full"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('verdict is a polite live region', async ({ page }) => {
    await expect(verdict(page)).toHaveAttribute('aria-live', 'polite');
  });

  test('inputs have labels', async ({ page }) => {
    await expect(page.getByLabel('Average rating (1–5)')).toHaveCount(2);
    await expect(page.getByLabel('Number of reviews', { exact: true })).toHaveCount(2);
  });
});

test.describe('layout', () => {
  test('no horizontal overflow with long inputs and a result', async ({ page }) => {
    await fillAvg(page, 'A', '4.8', '99999999999999999999');
    await fillAvg(page, 'B', '4.4', '1.2K');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('both items and the example button are visible', async ({ page }) => {
    await expect(item(page, 'A')).toBeVisible();
    await expect(item(page, 'B')).toBeVisible();
    await expect(page.locator('#example')).toBeVisible();
  });
});
