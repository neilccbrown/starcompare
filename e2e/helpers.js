import { expect } from '@playwright/test';

export const item = (page, which) => page.locator(`fieldset.item${which}`);

export async function fillAvg(page, which, avg, count) {
  const it = item(page, which);
  await it.locator('[data-avg]').fill(avg);
  await it.locator('[data-count]').fill(count);
}

export async function fillStars(page, which, counts) {
  const it = item(page, which);
  for (const [k, v] of Object.entries(counts)) await it.locator(`[data-star="${k}"]`).fill(v);
}

export const useFull = (page) => page.locator('[data-tab="full"]').click();
export const useAvg = (page) => page.locator('[data-tab="avg"]').click();

// The adjusted score shown for an item, as a string like "4.13", or null when no result is shown.
export async function adjusted(page, which) {
  const b = item(page, which).locator('[data-result] b');
  return (await b.count()) ? b.textContent() : null;
}

export const expectNoResult = (page, which) =>
  expect(item(page, which).locator('[data-result]')).toHaveText('');
