import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

const kakiComplete = { code: '1111111111111', product_name: 'Kaki Sharon', brands: 'Edeka', nutriments: { 'energy-kcal_100g': 70, proteins_100g: 0.6, carbohydrates_100g: 15, fat_100g: 0.2 } };
const kakiEmpty = (n: number) => ({ code: `22222222222${n}`.slice(0, 13), product_name: 'Kaki', brands: `Markt ${n}`, nutriments: {} });

test('AK-133 Lebensmittelsuche: unvollständige Datenbank-Treffer ausgeblendet (auf Wunsch zeigen); Kaki als Grundnahrungsmittel', async ({ page }) => {
  await page.route('https://search.openfoodfacts.org/**', (r) => r.fulfill({ json: { count: 4, hits: [kakiEmpty(1), kakiComplete, kakiEmpty(2), kakiEmpty(3)] } }));
  await page.route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  await onboard(page);
  await page.getByRole('button', { name: 'Lebensmittel' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Lebensmittel suchen').fill('Kaki');
  // Grundnahrungsmittel mit vollständigen Werten
  await expect(dlg.getByTestId('local-results')).toContainText('Kaki / Sharonfrucht');
  const online = dlg.getByTestId('online-results');
  await expect(online).toContainText('Kaki Sharon');
  await expect(online.locator('li')).toHaveCount(1);
  await expect(dlg.getByText('unvollständig', { exact: true })).toHaveCount(0);
  await expect(dlg.getByText('3 unvollständige Treffer ausgeblendet')).toBeVisible();
  await dlg.getByTestId('show-incomplete').click();
  await expect(online.locator('li')).toHaveCount(4);
  await expect(online.getByText('unvollständig', { exact: true }).first()).toBeVisible();
});
