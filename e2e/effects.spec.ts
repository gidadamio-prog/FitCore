import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('AK-124 Truhen-Szene, Ton-Einstellungen und Stumm-Schalter', async ({ page }) => {
  await onboard(page);
  // Truhe: Szene mit Beute nacheinander, überspringbar
  await page.goto('/#/vorschau?truhe=1');
  const scene = page.getByTestId('chest-scene');
  await expect(scene).toBeVisible();
  await expect(scene.getByTestId('chest-close')).toHaveCSS('opacity', '0');
  await expect(scene.getByTestId('chest-item-waffe-schwert-04')).toBeVisible({ timeout: 8000 });
  await expect(scene.getByTestId('chest-extra')).toContainText('+46 Denare');
  await expect(scene.getByTestId('chest-extra')).toContainText('3 Eisen, 1 Silber');
  await scene.getByTestId('chest-close').click();
  await expect(scene).toHaveCount(0);
  // Überspringen zeigt sofort alles
  await page.goto('/#/vorschau?truhe=3');
  await page.getByTestId('chest-scene').getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.getByTestId('chest-scene').locator('[data-testid^="chest-item-"]')).toHaveCount(3);
  await expect(page.getByTestId('chest-scene')).toContainText('Legendär');
  await page.getByTestId('chest-close').click();

  // Einstellungen: Effekte, Musik, Lautstärke
  await page.goto('/#/settings?tab=app');
  const box = page.getByTestId('sound-settings');
  await expect(box.getByRole('switch', { name: 'Soundeffekte' })).toHaveAttribute('aria-checked', 'true');
  await expect(box.getByRole('tab', { name: 'Im Spiel' })).toHaveAttribute('aria-selected', 'true');
  await box.getByRole('tab', { name: 'Überall' }).click();
  await expect(box.getByRole('tab', { name: 'Überall' })).toHaveAttribute('aria-selected', 'true');
  await box.getByLabel(/Lautstärke/).fill('30');
  await expect(box).toContainText('30 %');
  // Stumm-Schalter in der Kopfleiste
  const toggle = page.getByTestId('sound-toggle');
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(box).toContainText('Gerade stumm geschaltet');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  }
  // Alles aus → kein Stumm-Schalter mehr
  await box.getByRole('switch', { name: 'Soundeffekte' }).click();
  await box.getByRole('tab', { name: 'Aus' }).click();
  await expect(page.getByTestId('sound-toggle')).toHaveCount(0);
});
