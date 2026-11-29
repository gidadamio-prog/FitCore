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

test('AK-129 Talentbaum: Knoten planen und lernen, Punkte je Stufe, Neu verteilen; Fähigkeiten lösen im Kampf aus', async ({ page }) => {
  test.setTimeout(120000);
  await onboard(page);
  await createHero(page);
  // Held: Hinweis auf freie Punkte führt in den Talentbaum
  await page.goto('/#/held');
  await page.getByTestId('talent-callout').click();
  await expect(page).toHaveURL(/tab=talente/);
  const head = page.getByTestId('talent-head');
  await expect(head.getByTestId('talent-points')).toHaveText('2');
  await expect(head.getByTestId('combat-class')).toHaveText('Abenteurer');
  const tree = page.getByTestId('talent-tree');
  await expect(tree.getByTestId('talent-node-magier-a1')).toHaveAttribute('data-state', 'open');
  await expect(tree.getByTestId('talent-node-magier-a2')).toHaveAttribute('data-state', 'closed');

  // planen: zwei Knoten Richtung Magier
  const detail = page.getByTestId('talent-detail');
  await tree.getByTestId('talent-node-magier-a1').dispatchEvent('click');
  await expect(detail).toContainText('Arkane Kraft');
  await expect(detail).toContainText('Fähigkeitsschaden');
  await detail.getByTestId('talent-add').click();
  await expect(tree.getByTestId('talent-node-magier-a1')).toHaveAttribute('data-state', 'draft');
  await expect(page.getByTestId('talent-draft')).toContainText('1 geplant');
  await tree.getByTestId('talent-node-magier-a2').dispatchEvent('click');
  await detail.getByTestId('talent-add').click();
  await tree.getByTestId('talent-node-magier-A').dispatchEvent('click');
  await expect(detail).toContainText('Feuerball');
  await expect(detail).toContainText('Keine Talentpunkte frei');
  await expect(head.getByTestId('talent-points')).toHaveText('0');

  // übernehmen
  await page.getByTestId('talent-commit').click();
  await expect(page.getByTestId('talent-draft')).toHaveCount(0);
  await expect(tree.getByTestId('talent-node-magier-a2')).toHaveAttribute('data-state', 'learned');
  await expect(page.getByTestId('talent-summary')).toContainText('Fähigkeitsschaden');
  await expect(page.getByTestId('skill-slots')).toContainText('0/3 Plätze');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/talente.png', fullPage: false });

  // Zwei-Finger-Zoom: Finger in schneller Folge heben darf nicht abstürzen (Fehler aus 1.37.0)
  await tree.evaluate((el) => {
    const ev = (type: string, id: number, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
    ev('pointerdown', 1, 100, 200);
    ev('pointerdown', 2, 200, 200);
    ev('pointermove', 2, 150, 200);
    ev('pointermove', 2, 130, 200);
    ev('pointerup', 1, 100, 200);
    ev('pointerup', 2, 130, 200);
  });
  await page.waitForTimeout(300);
  await expect(tree).toBeVisible();
  await expect(head.getByTestId('talent-points')).toHaveText('0');

  // neu verteilen: das erste Mal kostenlos
  await page.getByTestId('talent-reset').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Neu verteilen' }).click();
  await expect(head.getByTestId('talent-points')).toHaveText('2');
  await expect(tree.getByTestId('talent-node-magier-a1')).toHaveAttribute('data-state', 'open');

  // Fähigkeiten im Kampf (Vorschau): Magier mit Meteor, Feuerball, Frostnova
  await page.goto('/#/vorschau?kampf=faehigkeiten');
  const b = page.getByTestId('battle');
  await expect(b.getByTestId('battle-skill').first()).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: 'test-results/kampf-faehigkeit.png' });
  await b.getByRole('button', { name: 'Überspringen' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(b.getByTestId('fight-verdict')).toHaveText('Sieg!', { timeout: 15000 });
  await expect(b.getByTestId('battle-skills')).toContainText('Meteor');
});
