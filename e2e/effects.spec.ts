import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('AK-124 Truhen-Szene, Ton-Menü oben rechts (Stumm, Regler) und Ton-Einstellungen', async ({ page }) => {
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

  // Ton-Menü oben rechts: Stumm und Regler
  await page.goto('/#/');
  await page.getByTestId('sound-menu').locator('visible=true').click();
  const menu = page.getByRole('dialog', { name: 'Ton' });
  await expect(menu.getByTestId('slider-volume')).toHaveValue('60');
  await expect(menu.getByTestId('slider-musicVolume')).toHaveValue('70');
  await expect(menu.getByTestId('slider-fxVolume')).toHaveValue('80');
  await menu.getByTestId('slider-musicVolume').fill('40');
  await expect(menu).toContainText('40 %');
  await menu.getByTestId('sound-mute').click();
  await expect(menu.getByTestId('sound-mute')).toHaveAttribute('aria-pressed', 'true');
  await expect(menu.getByTestId('sound-mute')).toContainText('Stumm – Ton wieder an');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Einstellungen zeigen dasselbe Bedienfeld (Werte bleiben erhalten)
  await page.goto('/#/settings?tab=app');
  const box = page.getByTestId('sound-settings');
  await expect(box.getByTestId('slider-musicVolume')).toHaveValue('40');
  await expect(box.getByTestId('sound-mute')).toHaveAttribute('aria-pressed', 'true');
  await box.getByTestId('sound-mute').click();
  await expect(box.getByTestId('sound-mute')).toHaveAttribute('aria-pressed', 'false');
  await expect(box.getByRole('switch', { name: 'Soundeffekte' })).toHaveAttribute('aria-checked', 'true');
  await expect(box.getByRole('tab', { name: 'Im Spiel' })).toHaveAttribute('aria-selected', 'true');
  await box.getByRole('tab', { name: 'Aus' }).click();
  await expect(box.getByTestId('slider-musicVolume')).toBeDisabled();
});

test('AK-128 Niederlage: Kampf-Analyse mit Tipps und Trostpreis; Boss-Etappen 75 %/40 %', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/vorschau?kampf=niederlage');
  const b = page.getByTestId('battle');
  // Überspringen, falls der Kampf noch läuft (unter Last kann er schon vorbei sein)
  await b.getByRole('button', { name: 'Überspringen' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(b.getByTestId('fight-verdict')).toHaveText('Rückzug', { timeout: 15000 });
  await expect(b.getByTestId('battle-consolation')).toContainText('Lehrgeld');
  await expect(b.getByTestId('battle-mats')).toContainText('1 Eisen');
  const a = b.getByTestId('battle-analysis');
  await expect(a).toContainText('Woran lag es?');
  await expect(a).toContainText('Angriff');
  await expect(a.getByTestId('tip-kampfgeist')).toContainText('Heute trainieren');
  await expect(a.getByTestId('tip-level')).toContainText('Stufe 10');
  await a.getByTestId('tip-kampfgeist').click();
  await expect(page).toHaveURL(/#\/training/);
  await expect(page.getByTestId('battle')).toHaveCount(0);

  await page.goto('/#/vorschau?kampf=etappe');
  const s = page.getByTestId('battle');
  await expect(s.getByTestId('stage-tick')).toHaveCount(2);
  await s.getByRole('button', { name: 'Überspringen' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(s.getByTestId('battle-stages')).toContainText('Etappe erreicht: Die Mauern wanken (75 %)', { timeout: 15000 });
  await expect(s).toContainText('Dein Schaden bleibt');
});
