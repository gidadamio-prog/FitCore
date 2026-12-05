import { expect, type Page } from '@playwright/test';

/** Feste Testzeit: Tagesaufträge, Wochentage und Saisons hängen vom Datum ab – so bleiben die Tests an jedem Kalendertag gleich */
export const E2E_NOW = '2026-12-03T10:00:00';
export const testNow = () => new Date(E2E_NOW);
/** Uhr im Browser auf die Testzeit stellen (vor dem ersten Laden); die Zeit läuft danach normal weiter */
export async function pinClock(page: Page) {
  await page.clock.install({ time: testNow() });
}
export const year30 = `${testNow().getFullYear() - 30}-01-01`;

/** Onboarding über die echte UI: 80 kg, 180 cm, 30 J., männlich, leicht aktiv, Abnehmen (Standardrate). */
/**
 * Feiern, die unter Last verspätet erscheinen und einen Klick verdecken würden, automatisch wegklicken.
 * (Nicht für Tests, die den Inhalt der Feiern prüfen.)
 */
export async function autoDismissCelebrations(page: Page) {
  const dlg = page.getByRole('dialog').filter({ has: page.getByTestId('celebration-title') });
  await page.addLocatorHandler(
    page.getByTestId('celebration-title').first(),
    async () => {
      await dlg.getByRole('button', { name: /^(Ave!|Weiter|Überspringen)$/ }).first().click({ timeout: 3000 }).catch(() => undefined);
    },
    { noWaitAfter: true },
  );
}

export async function onboard(page: Page, name = 'Giuliano', opts: { keepCelebrations?: boolean } = {}) {
  await pinClock(page);
  if (!opts.keepCelebrations) await autoDismissCelebrations(page);
  await page.goto('/');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Geburtsdatum').fill(year30);
  await page.getByLabel(/Geschlecht/).selectOption('male');
  await page.getByLabel('Größe (cm)').fill('180');
  await page.getByLabel('Gewicht (kg)').fill('80');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByTestId('goal-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Profil anlegen' }).click();
  await expect(page.getByTestId('remaining-kcal')).toBeVisible();
}

export const nutella = {
  code: '3017624010701',
  product_name: 'Nutella',
  brands: 'Ferrero',
  quantity: '400 g',
  serving_size: '15 g',
  serving_quantity: 15,
  nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sugars_100g: 56.3, salt_100g: 0.107 },
};

/** Simuliert die dokumentierte Open-Food-Facts-API (Suche + Produkt). */
export async function mockOff(page: Page) {
  await page.route('https://search.openfoodfacts.org/**', (route) => route.fulfill({ json: { count: 1, hits: [nutella] } }));
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/cgi/search.pl')) return route.fulfill({ json: { count: 1, products: [nutella] } });
    if (url.includes('/api/v2/product/3017624010701')) return route.fulfill({ json: { status: 1, product: nutella } });
    if (url.includes('/api/v2/product/')) return route.fulfill({ json: { status: 0, status_verbose: 'product not found' } });
    return route.fulfill({ status: 404, body: '' });
  });
}

export async function nav(page: Page, label: 'Heute' | 'Ernährung' | 'Training' | 'Körper' | 'Held' | 'Statistik') {
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: label }).click();
}

export async function createCustomFood(page: Page, name: string, kcal: number, p: number, c: number, f: number) {
  await nav(page, 'Ernährung');
  await page.getByRole('tab', { name: 'Lebensmittel' }).click();
  await page.getByRole('button', { name: 'Eigenes Lebensmittel' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name', { exact: true }).fill(name);
  await dlg.getByLabel('Kalorien (kcal)').fill(String(kcal));
  await dlg.getByLabel('Protein (g)').fill(String(p));
  await dlg.getByLabel('Kohlenhydrate (g)').fill(String(c));
  await dlg.getByLabel('Fett (g)').fill(String(f));
  await dlg.getByRole('button', { name: /Speichern/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function createAndActivatePlan(page: Page) {
  await nav(page, 'Training');
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByLabel('Planname').fill('PPL Push');
  const wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][testNow().getDay()]!;
  await page.getByRole('button', { name: wd, exact: true }).click();
  for (const q of ['Bankdrücken (Langhantel)', 'Schulterdrücken (Kurzhantel)']) {
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByRole('dialog').getByLabel('Übung suchen').fill(q.split(' ')[0]!);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + q.replace(/[()]/g, '\\$&')) }).click();
  }
  const ex = page.getByTestId('plan-exercise');
  await expect(ex).toHaveCount(2);
  await ex.nth(0).getByLabel('Zielgew. kg').fill('60');
  await ex.nth(0).getByLabel('Wdh.', { exact: true }).fill('10');
  await ex.nth(0).getByLabel('Wdh. ab (opt.)').fill('8');
  await page.getByRole('button', { name: 'Speichern & aktivieren' }).click();
  await expect(page.getByTestId('plan-card').first()).toContainText('aktiv');
}

/** Schließt eventuell angezeigte Feier-Dialoge (Bestleistung, Abzeichen, Rang) und überspringt Kämpfe. */
export async function dismissCelebrations(page: Page) {
  for (let i = 0; i < 10; i++) {
    const btn = page.getByRole('button', { name: /^(Ave!|Weiter|Überspringen)$/ });
    try {
      await btn.first().waitFor({ state: 'visible', timeout: 1200 });
    } catch {
      return;
    }
    // kann inzwischen vom automatischen Wegklicken geschlossen sein
    await btn.first().click({ timeout: 2000 }).catch(() => undefined);
  }
}

/** Station auf „Heute“ vergrößern (Kacheln sind standardmäßig klein). */
export async function openStation(page: Page, title: string) {
  // erst warten, bis die Stationen geladen sind (sonst wird unter Last nichts geöffnet)
  await page.getByTestId('stations').waitFor({ timeout: 15000 });
  await page.getByTestId('stations').locator('[data-open]').first().waitFor({ timeout: 15000 });
  const btn = page.getByRole('button', { name: `${title} öffnen` });
  if (await btn.count()) await btn.click();
}
