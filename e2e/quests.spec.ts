import { expect, test } from '@playwright/test';
import { onboard, openStation, testNow } from './helpers';

test('Schritte eintragen, Aufträge der Woche wählen (3 aus 5)', async ({ page }) => {
  await onboard(page);
  // Schrittzähler (Kachel: +1.000 direkt, Eingabe nach dem Vergrößern)
  await page.getByTestId('steps-card').getByRole('button', { name: '1.000 Schritte hinzufügen' }).click();
  await expect(page.getByTestId('steps-card')).toContainText('1.000');
  await openStation(page, 'Wanderpfad');
  const steps = page.getByTestId('steps-card');
  await steps.getByLabel('Schritte heute').fill('6500');
  await steps.getByLabel('Schritte heute').blur();
  await expect(steps.getByTestId('steps-status')).toContainText('Noch 1.500 bis zum Ziel');
  await steps.getByRole('button', { name: '1.000 Schritte hinzufügen' }).click();
  await steps.getByRole('button', { name: '1.000 Schritte hinzufügen' }).click();
  await expect(steps.getByTestId('steps-status')).toContainText('Ziel erreicht – 8.500 Schritte');

  // Gestern vergessen: Tag in der 7-Tage-Leiste antippen und nachtragen
  const y = testNow();
  y.setDate(y.getDate() - 1);
  const yesterday = y.toLocaleDateString('sv-SE');
  await steps.getByTestId(`steps-day-${yesterday}`).click();
  await expect(steps.getByTestId(`steps-day-${yesterday}`)).toHaveAttribute('aria-pressed', 'true');
  const input = steps.getByTestId('steps-input');
  await expect(input).toHaveValue('');
  await input.fill('12000');
  await input.blur();
  await expect(steps.getByTestId('steps-status')).toContainText('Ziel erreicht – 12.000 Schritte');
  await expect(steps.getByTestId(`steps-day-${yesterday}`)).toHaveAttribute('aria-label', /12\.000 Schritte/);
  // Heute bleibt unverändert
  await steps.getByTestId(`steps-day-${testNow().toLocaleDateString('sv-SE')}`).click();
  await expect(steps.getByLabel('Schritte heute')).toHaveValue('8500');

  // Quest-Brett in der Ruhmeshalle
  await page.goto('/#/erfolge?tab=feldzug');
  const offers = page.getByTestId('quest-offers');
  await expect(offers.locator('button[aria-pressed]')).toHaveCount(5);
  const start = offers.getByRole('button', { name: /Aufträge annehmen/ });
  await expect(start).toBeDisabled();
  for (let k = 0; k < 3; k++) await offers.locator('button[aria-pressed]').nth(k).click();
  await expect(start).toHaveText(/3\/3/);
  await start.click();
  await expect(page.getByTestId('quest-offers')).toHaveCount(0);
  await expect(page.getByTestId('quest')).toHaveCount(3);
});

test('AK-123 Schritte über dem Alltag erhöhen das Tagesbudget (Quote wie Training), abschaltbar', async ({ page }) => {
  await onboard(page);
  await openStation(page, 'Proviant');
  await expect(page.getByTestId('credited-kcal')).toHaveText('+0', { timeout: 15000 });
  await openStation(page, 'Wanderpfad');
  const steps = page.getByTestId('steps-card');
  await steps.getByLabel('Schritte heute').fill('15000');
  await steps.getByLabel('Schritte heute').blur();
  await expect(steps.getByTestId('steps-status')).toContainText('15.000');
  await openStation(page, 'Proviant');
  // 180 cm, 80 kg, Basis „leicht aktiv“ 6.000 → +9.000 ≈ 6,7 km ≈ 269 kcal, 50 % → +135
  await expect(page.getByTestId('credited-kcal')).toHaveText('+135', { timeout: 15000 });
  await page.goto('/#/nutrition');
  await expect(page.getByTestId('energy-steps')).toContainText('Schritte über Alltag (+9.000 ≈ 6,7 km)');
  // Einstellungen: Basis anpassen und abschalten
  await page.goto('/#/settings?tab=energy');
  const box = page.getByTestId('step-credit');
  await expect(box).toContainText('Basis 6.000');
  await box.getByLabel('Alltags-Schritte (Basis)').fill('10000');
  await box.getByRole('button', { name: 'Speichern' }).click();
  await expect(box).toContainText('Basis 10.000');
  await page.goto('/#/');
  await openStation(page, 'Proviant');
  await expect(page.getByTestId('credited-kcal')).toHaveText('+75', { timeout: 15000 }); // +5.000 ≈ 3,7 km ≈ 149 kcal → 75
  await page.goto('/#/settings?tab=energy');
  await page.getByTestId('step-credit').getByRole('switch', { name: 'Schritte anrechnen' }).click();
  await page.goto('/#/');
  await openStation(page, 'Proviant');
  await expect(page.getByTestId('credited-kcal')).toHaveText('+0', { timeout: 15000 });
});
