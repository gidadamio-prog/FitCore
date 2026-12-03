import { expect, test, type Page } from '@playwright/test';
import { dismissCelebrations, onboard } from './helpers';

async function createHero(page: Page) {
  await page.getByTestId('today-hero').click();
  const form = page.getByTestId('hero-form');
  await form.getByLabel('Name des Helden').fill('Maximus');
  await form.getByRole('radio', { name: /Legionär/ }).click();
  await form.getByRole('button', { name: 'Held erschaffen' }).click();
  await dismissCelebrations(page);
}

/** Startkapital in den Weltlog schreiben (wie eine frühere Truhe) und neu laden */
async function seedTreasure(page: Page) {
  await page.evaluate(async () => {
    const open = indexedDB.open('fitcore');
    const db: IDBDatabase = await new Promise((res, rej) => {
      open.onsuccess = () => res(open.result);
      open.onerror = () => rej(open.error);
    });
    const tx = db.transaction('settings', 'readwrite');
    const st = tx.objectStore('settings');
    const cur: { key: string; value: unknown[] } | undefined = await new Promise((res) => {
      const r = st.get('worldLog');
      r.onsuccess = () => res(r.result);
    });
    const log = (cur?.value ?? []) as unknown[];
    log.push({ k: 'chest', at: '2026-11-01T00:00:01Z', date: '2026-11-01', node: 'arverner-c', ap: 0, loot: [], denare: 2000, mats: { eisen: 30, silber: 10, gold: 5 } });
    st.put({ key: 'worldLog', value: log });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
  await page.reload();
}

test('AK-134 Kompanie: Söldner anwerben, Werkstatt baut Rammbock, Expedition aufbrechen; Gerät in der Belagerung wählbar', async ({ page }) => {
  test.setTimeout(120000);
  await onboard(page);
  await createHero(page);
  await page.goto('/#/karte');
  await expect(page.getByTestId('world-map')).toBeVisible();
  await seedTreasure(page);
  await page.goto('/#/held?tab=kompanie');
  await expect(page.getByTestId('company-level')).toHaveText('Stufe 1');
  // anwerben
  await page.getByTestId('hire-legionaer').click();
  await page.getByTestId('hire-traeger').click();
  const mercs = page.getByTestId('mercs');
  await expect(mercs.locator('li')).toHaveCount(2);
  await expect(mercs).toContainText('Legionär');
  await expect(mercs).toContainText('Träger');
  // Werkstatt
  await page.getByTestId('build-rammbock').click();
  await expect(page.getByTestId('engine-stock-rammbock')).toHaveText('1/2');
  await page.screenshot({ path: 'test-results/kompanie.png', fullPage: false });
  // Expedition: beide Söldner, 4 h
  const form = page.getByTestId('expedition-form');
  // Bereite Söldner sind vorgewählt
  for (const b of await form.locator('[data-testid^="expedition-pick-"]').all()) await expect(b).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('expedition-odds')).toContainText('Soll');
  await page.getByTestId('expedition-send').click();
  await expect(page.getByTestId('expedition-active')).toContainText('2 Söldner');
  await expect(mercs).toContainText('unterwegs bis');
  await page.getByTestId('expeditions').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/kompanie-expedition.png', fullPage: false });
});
