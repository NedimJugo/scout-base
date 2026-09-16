import { test, expect } from '@playwright/test';

test.describe('Scout Base — Unos novog člana (E2E)', () => {
  test('admin logs in, minor without guardian is rejected, member with guardian is created', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Email adresa').fill('admin@scoutbase.ba');
    await page.getByLabel('Lozinka').fill('ScoutAdmin2026!');
    await page.getByRole('button', { name: /Prijavi se/i }).click();

    await expect(page.getByText('Dnevnik izviđačkog odreda')).toBeVisible();

    await page.getByRole('link', { name: /Članovi/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Evidencija članova' })).toBeVisible();

    await page.getByRole('button', { name: /Novi član/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Fill minor member without guardian first -> verify Bosnian validation error
    await page.getByLabel(/^Ime/i).first().fill('Amar');
    await page.getByLabel(/^Prezime/i).first().fill('Mehmedović');
    await page.getByLabel(/Datum rođenja/i).fill('2013-05-14');
    await page.getByRole('button', { name: /Upiši člana/i }).click();

    await expect(
      page.getByText(/Maloljetni član \(mlađi od 18 godina\) mora imati barem jednog roditelja/i)
    ).toBeVisible();

    // Add guardian and submit
    await page.getByRole('button', { name: /Dodaj roditelja/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input[name="guardians.0.firstName"]').fill('Emir');
    await dialog.locator('input[name="guardians.0.lastName"]').fill('Mehmedović');
    await dialog.locator('input[name="guardians.0.phone"]').fill('061-555-777');

    await page.getByRole('button', { name: /Upiši člana/i }).click();

    await expect(page.getByText(/uspješno upisan/i)).toBeVisible();
  });
});
