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

test('AK-130 Kampfsystem: Tempo und Kampfwerte, 2 feste + 1 variable Eigenschaft, Rezepte, Zeitleiste mit Abklingzeiten', async ({ page }) => {
  test.setTimeout(120000);
  await onboard(page);
  await createHero(page);
  await page.goto('/#/held?tab=inventar');
  const cs = page.getByTestId('combat-stats');
  await expect(cs).toContainText('Angriffstempo');
  await expect(cs.getByTestId('cs-Angriffstempo')).toHaveText(/^1,[0-9]+ s$/);
  await expect(cs).toContainText('Magieresistenz');
  await expect(page.getByTestId('recipe-book')).toContainText('Rezeptbuch · 0/10');

  await page.getByTestId('inv-tile-waffe-schwert-00').click();
  const sheet = page.getByTestId('item-sheet');
  await expect(sheet.getByTestId('item-stats')).toContainText('Angriff +');
  await expect(sheet.getByTestId('item-stats')).toContainText('Tempo 1,4 s');
  await expect(sheet.getByTestId('item-affix')).toContainText('%');
  await expect(sheet.getByTestId('reforge-section')).toContainText('Dafür brauchst du ein Rezept');
  await page.screenshot({ path: 'test-results/kampfsystem-item.png' });

  // Truhe mit Rezept
  await page.goto('/#/vorschau?truhe=3');
  const chest = page.getByTestId('chest-scene');
  await chest.getByRole('button', { name: 'Überspringen' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(chest.getByTestId('recipe-found')).toContainText('Rezept: Falkenauge', { timeout: 15000 });
  await page.screenshot({ path: 'test-results/kampfsystem-rezept.png' });

  // Kampf im Zeitraffer: Zeitleiste und Abklingbalken
  await page.goto('/#/vorschau?kampf=faehigkeiten');
  const b = page.getByTestId('battle');
  await expect(b.getByTestId('battle-timeline')).toBeVisible({ timeout: 15000 });
  await expect(b.getByTestId('skill-bars')).toContainText('Feuerball');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test-results/kampfsystem-zeitleiste.png' });
  await b.getByRole('button', { name: 'Überspringen' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(b.getByTestId('fight-verdict')).toHaveText('Sieg!', { timeout: 15000 });
  await expect(b.getByTestId('recipe-found')).toContainText('Arkane Glut');
});

test('AK-131 Werte: Zweihänder mit Zweihand-Bonus und zwei variablen Eigenschaften; Rüstung mit Klassenwert', async ({ page }) => {
  await onboard(page);
  await page.getByTestId('today-hero').click();
  const form = page.getByTestId('hero-form');
  await form.getByLabel('Name des Helden').fill('Spartacus');
  await form.getByRole('radio', { name: /Gladiator/ }).click();
  await form.getByRole('button', { name: 'Held erschaffen' }).click();
  await dismissCelebrations(page);
  await page.goto('/#/held?tab=inventar');
  await page.getByTestId('inv-tile-waffe-stangenwaffe-00').click();
  const sheet = page.getByTestId('item-sheet');
  await expect(sheet.getByTestId('item-stats')).toContainText('Ausweichen +4 %');
  await expect(sheet.getByTestId('item-stats')).toContainText('Zweihand: Fähigkeitsschaden +15 %');
  await expect(sheet.getByTestId('item-affix')).toContainText('zwei Eigenschaften');
  await expect(sheet.getByTestId('item-affix-1')).toBeVisible();
  await page.screenshot({ path: 'test-results/werte-zweihand.png' });
});
