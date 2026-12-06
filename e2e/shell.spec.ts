import { expect, test } from '@playwright/test';

test('launch screen offers All tools and switches language', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await page.getByTestId('lang-es').click();
  await expect(page.getByTestId('launch-all')).toContainText('Todas las herramientas');
});

for (const [name, size] of [
  ['phone portrait', { width: 390, height: 844 }],
  ['tablet portrait', { width: 768, height: 1024 }],
  ['tablet landscape', { width: 1024, height: 768 }],
  ['desktop', { width: 1440, height: 900 }],
] as const) {
  test(`no horizontal page scroll on ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('./');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}

test('tab bar scrolls sideways when tabs overflow', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('launch-all').click();
  // No tools are registered yet: inject overflowing tabs to check the bar's CSS.
  const scrolls = await page.getByTestId('tabbar').evaluate((bar) => {
    for (let i = 0; i < 20; i++) {
      const b = document.createElement('button');
      b.className = bar.firstElementChild?.className ?? '';
      b.textContent = `Tab number ${i}`;
      b.style.cssText = 'flex:0 0 auto;min-width:6rem';
      bar.append(b);
    }
    const overflowX = getComputedStyle(bar).overflowX;
    bar.scrollLeft = 200;
    return { overflowX, wide: bar.scrollWidth > bar.clientWidth, moved: bar.scrollLeft > 0 };
  });
  expect(scrolls).toEqual({ overflowX: 'auto', wide: true, moved: true });
});
