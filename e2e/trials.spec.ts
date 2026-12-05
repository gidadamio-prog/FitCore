import { expect, test, type Page } from '@playwright/test';
import { dismissCelebrations, onboard, testNow } from './helpers';

async function createHero(page: Page) {
  await page.getByTestId('today-hero').click();
  const form = page.getByTestId('hero-form');
  await form.getByLabel('Name des Helden').fill('Maximus');
  await form.getByRole('radio', { name: /Legionär/ }).click();
  await form.getByRole('button', { name: 'Held erschaffen' }).click();
  await dismissCelebrations(page);
}

/** Held steht in Hügelfurt (Schrein der Ausdauer), drei Ausdauer-Einheiten der letzten Tage */
async function seed(page: Page) {
  const days = [0, 1, 2].map((i) => new Date(testNow().getTime() - i * 86400000).toLocaleDateString('sv-SE'));
  await page.evaluate(async (days) => {
    const open = indexedDB.open('fitcore');
    const db: IDBDatabase = await new Promise((res, rej) => {
      open.onsuccess = () => res(open.result);
      open.onerror = () => rej(open.error);
    });
    const tx = db.transaction(['settings', 'cardio'], 'readwrite');
    const st = tx.objectStore('settings');
    const cur: { key: string; value: unknown[] } | undefined = await new Promise((res) => {
      const r = st.get('worldLog');
      r.onsuccess = () => res(r.result);
    });
    const log = (cur?.value ?? []) as unknown[];
    log.push({ k: 'move', at: '2026-12-01T00:00:00Z', date: days[2], path: ['arverner-a', 'arverner-b', 'arverner-h'], ap: 0 });
    st.put({ key: 'worldLog', value: log });
    days.forEach((d, i) => tx.objectStore('cardio').put({ id: `seed-${i}`, date: d, startedAt: `${d}T18:00:00`, activity: 'laufen', durationMin: 30, estimatedKcal: 300, createdAt: `${d}T18:30:00` }));
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, days);
  await page.reload();
}

test('AK-136/137 Prüfungen, Talentbaum (Punktequellen, Weg planen, Meisterschaft) und Teleport-Schreine', async ({ page }) => {
  test.setTimeout(120000);
  await onboard(page);
  await createHero(page);
  await page.goto('/#/karte');
  await expect(page.getByTestId('ap')).toBeVisible();
  await seed(page);
  await expect(page.getByTestId('trial-marker-arverner-h')).toHaveAttribute('data-done', '0');
  await page.getByTestId('node-arverner-h').dispatchEvent('click');
  const card = page.getByTestId('trial-card');
  await expect(card).toContainText('Schrein der Ausdauer');
  await expect(card.getByTestId('trial-progress')).toContainText('3/3');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/pruefung.png' });
  await card.getByTestId('trial-complete').click();
  await expect(page.getByText(/Schrein der Ausdauer bestanden: \+1 Talentpunkt/)).toBeVisible();
  await expect(page.getByTestId('trial-marker-arverner-h')).toHaveAttribute('data-done', '1');

  // Talentbaum: Quellen und ein Punkt mehr
  await page.goto('/#/held?tab=talente');
  const head = page.getByTestId('talent-head');
  await expect(head.getByTestId('talent-source-prüfungen')).toContainText('+1');
  const free = Number(await head.getByTestId('talent-points').textContent());
  expect(free).toBeGreaterThanOrEqual(3);
  const tree = page.getByTestId('talent-tree');
  const detail = page.getByTestId('talent-detail');
  // fernes Ziel: Weg planen bis zur Meisterschaft
  await tree.getByTestId('talent-node-krieger-M1').dispatchEvent('click');
  await expect(detail).toContainText('Waffenmeister');
  await detail.getByTestId('talent-path').click();
  await expect(page.getByTestId('talent-draft')).toContainText('2 geplant');
  await expect(tree.getByTestId('talent-node-krieger-M1')).toHaveAttribute('data-rank', '1');
  if (free >= 4) {
    await detail.getByTestId('talent-add').click();
    await expect(tree.getByTestId('talent-node-krieger-M1')).toHaveAttribute('data-rank', '2');
    await expect(detail.getByTestId('talent-rank')).toContainText('2/5');
  }
  await page.getByTestId('talent-commit').click();
  await expect(tree.getByTestId('talent-node-krieger-M1')).toHaveAttribute('data-state', 'learned');
  await expect(page.getByTestId('trials-overview')).toContainText('Schrein der Ausdauer');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/talente-neu.png' });
  await page.getByTestId('talent-jump-magier').click();
  await page.waitForTimeout(300);
  await tree.screenshot({ path: 'test-results/talente-magier.png' });

  // Teleport-Schreine: Heimatstadt und Feldlager der Arvernerhöhen sind aktiv
  await page.goto('/#/karte');
  await expect(page.getByTestId('portal-marker-arverner-b')).toHaveAttribute('data-active', '1');
  await page.getByTestId('open-teleport').click();
  const list = page.getByTestId('teleport-list');
  await expect(list.getByTestId('teleport-row-start')).toBeVisible();
  await expect(list.getByTestId('teleport-row-arverner-b')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/teleport.png' });
  await list.getByTestId('teleport-to-start').click();
  await expect(page.getByText('Teleportiert nach Aurelia')).toBeVisible();
  await page.getByTestId('node-arverner-b').dispatchEvent('click');
  await expect(page.getByTestId('portal-card')).toContainText('Aktiviert');
  await expect(page.getByTestId('teleport')).toBeEnabled();
});
