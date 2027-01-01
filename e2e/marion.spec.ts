import { expect, test as base, type Page } from '@playwright/test';

/** Every test also fails on a browser error, which includes anything the security policy blocks. */
const test = base.extend<{ page: Page }>({ page: async ({ page }, use) => { const bad: string[] = []; page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) bad.push(m.text()); }); page.on('pageerror', (e) => bad.push(String(e))); await use(page); expect(bad).toEqual([]); } });
const begin = async (page: Page, id: string, pace = 1) => { await page.goto(`/play/${id}?pace=${pace}`); await page.getByRole('button', { name: 'Take charge' }).click({ timeout: 20_000 }); };
const ask = async (page: Page, crew: string, text: string) => { await page.locator('.people button', { hasText: crew }).first().click(); await page.getByRole('textbox').fill(text); await page.keyboard.press('Enter'); await expect(page.locator('.mine')).toHaveText(text); await expect(page.locator('.theirs:not(.wait)')).toBeVisible(); };

const real = { deer_park: 'Deer Park refinery', challenger: 'Challenger', john_s_mccain: 'USS John S. McCain', blackout_2003: 'Northeast blackout', flight_173: 'Flight 173' };

test('the home page runs through all five simulations by itself', async ({ page }) => {
  await page.goto('/'); for (const title of Object.values(real)) await expect(page.getByRole('link', { name: `Play ${title}` })).toBeVisible({ timeout: 20_000 });
});

test('a visitor picks a simulation, which stays up, and opens it', async ({ page }) => {
  await page.goto('/'); for (const title of Object.values(real)) await page.getByRole('button', { name: title }).click(); await expect(page.locator('.scene.on canvas')).toBeVisible(); await page.waitForTimeout(10_000);
  await page.getByRole('link', { name: 'Play Flight 173' }).click(); await expect(page).toHaveURL('/play/flight_173'); await expect(page.getByRole('button', { name: 'Take charge' })).toBeVisible();
});

for (const id of Object.keys(real)) test(`${id} ends the way it really did when nobody acts`, async ({ page }) => {
  await begin(page, id, 40); await expect(page.locator('.finale h1')).toHaveText('What really happened', { timeout: 30_000 });
  await page.getByRole('button', { name: 'See why' }).click(); await expect(page.getByRole('heading', { name: 'They knew, and it never came up' })).toBeVisible();
});

const wins: [string, [string, string][], string[]][] = [
  ['deer_park', [['Day shift', 'Anything?'], ['Boilermakers', 'Anything?']], ['Wait for me to come up and point out Blind 407']],
  ['challenger', [['rocket motor', 'Anything?'], ['Ice team', 'Anything?']], ['Call off the launch until the boosters warm up']],
  ['john_s_mccain', [['Boatswain', 'Anything?']], ['Keep steering and throttles at one station until 6:00']],
  ['blackout_2003', [['IT engineer', 'Anything?'], ['Regional', 'Anything?'], ['Neighboring', 'Anything?']], ['Test the alarms themselves, not the servers', 'Look up every breaker alarm in northern Ohio', 'Work out how much load has to come off', 'Cut 1,500 megawatts in Cleveland and Akron']],
];
for (const [id, questions, orders] of wins) test(`${id} can be stopped by asking and then ordering`, async ({ page }) => {
  await begin(page, id); for (const [crew, q] of questions) await ask(page, crew, q);
  for (const label of orders) {
    await page.getByRole('button', { name: 'Orders', exact: true }).click(); const panel = page.getByRole('complementary', { name: 'Orders' }); await panel.getByRole('button', { name: label }).click();
    await page.getByRole('button', { name: 'Confirm' }).click(); const skip = page.locator('.skip'); await skip.click(); await expect(async () => { const t = (await skip.count()) ? await skip.innerText() : ''; expect(t).not.toBe('Skipping ahead'); }).toPass({ timeout: 15_000 });
  }
  const end = page.getByRole('button', { name: /see how it ends/i }); if (await end.isVisible()) await end.click();
  await expect(page.locator('.finale h1')).not.toHaveText('What really happened', { timeout: 15_000 });
});

test('an order does nothing until it is confirmed', async ({ page }) => {
  await begin(page, 'john_s_mccain'); await ask(page, 'Boatswain', 'Anything?'); await ask(page, 'Boatswain', 'Keep steering and throttles at one station until 6:00');
  await expect(page.getByRole('alertdialog')).toBeVisible(); await expect(page.locator('.skip')).toHaveCount(0); await page.getByRole('button', { name: 'Cancel' }).click(); await expect(page.getByRole('alertdialog')).toHaveCount(0); await expect(page.locator('.skip')).toHaveCount(0);
});

test('a report becomes a game only after a person approves it', async ({ page, browser }) => {
  await page.goto('/report'); await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') }); await expect(page.getByRole('alert')).toHaveText('This file is not a PDF.');
  await page.getByRole('button', { name: 'Build from the Dow report' }).click(); await expect(page.getByRole('heading', { name: 'Building your simulation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'A test plant' })).toBeVisible({ timeout: 15_000 }); await expect(page.getByRole('link', { name: 'Play it' })).toHaveCount(0);
  const id = page.url().split('/').at(-1)!; const stranger = await (await browser.newContext()).newPage(); await stranger.goto(`/play/${id}`); await expect(stranger.getByText('There’s no simulation at this address.')).toBeVisible();
  await page.getByLabel('I compared').check(); await page.getByLabel('Who checked it?').fill('Test reviewer'); await page.getByRole('button', { name: 'Approve', exact: true }).click(); await expect(page.getByRole('link', { name: 'Play it' })).toBeVisible();
  const play = await page.evaluate(() => JSON.parse(localStorage.getItem('marion.reports')!)[0].play as string); await stranger.goto('/'); await stranger.goto(`/play/${id}#k=${play}`); await expect(stranger.getByRole('button', { name: 'Take charge' })).toBeVisible(); expect(stranger.url()).not.toContain(play);
  await page.getByRole('button', { name: 'Delete', exact: true }).click(); await page.getByRole('button', { name: 'Delete it' }).click(); await expect(page).toHaveURL('/report'); await stranger.reload(); await expect(stranger.getByText('There’s no simulation at this address.')).toBeVisible();
});

test('the whole game works from the keyboard', async ({ page }) => {
  await page.goto('/play/challenger'); await expect(page.getByRole('button', { name: 'Take charge' })).toBeFocused({ timeout: 20_000 }); await page.keyboard.press('Enter');
  await page.getByRole('textbox').focus(); await page.keyboard.type('Anything?'); await page.keyboard.press('Enter'); await expect(page.locator('.theirs:not(.wait)')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByText('Paused')).toBeVisible(); await expect(page.getByRole('textbox')).toBeHidden(); await page.keyboard.press('Enter'); await expect(page.getByText('Paused')).toHaveCount(0);
});

test('two recorded answers on the home page lead into the game', async ({ page }) => {
  await page.goto('/'); await expect(page.getByRole('link', { name: 'Play the refinery' })).toHaveCount(0); await page.getByRole('button', { name: 'Ask the boilermakers' }).click(); await page.getByRole('button', { name: 'Ask the day shift operator' }).click();
  await page.getByRole('link', { name: 'Play the refinery' }).click(); await expect(page).toHaveURL('/play/deer_park');
});

for (const width of [320, 375, 768, 1280, 1440]) test(`nothing spills over or is too small to press at ${width} pixels`, async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width, height: width < 500 ? 720 : width === 1280 ? 620 : 900 }, hasTouch: width < 800 })).newPage();
  const look = async (where: string) => { const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('button, a, input')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 0.5 || b.left < -0.5) && !e.closest('.people, .rail, .openers, .marks'); }).map((e) => e.textContent?.slice(0, 30)), unnamed: [...document.querySelectorAll('button, a, input')].filter((e) => !(e as HTMLElement).hidden && !e.textContent?.trim() && !e.getAttribute('aria-label') && !(e as HTMLInputElement).labels?.length).length, small: [...document.querySelectorAll('button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('.toast') && (b.height < 43.5 || b.width < 43.5); }).map((e) => e.textContent?.slice(0, 30) || e.getAttribute('aria-label')) })); expect({ where, ...r, small: width < 800 ? r.small : [] }).toEqual({ where, over: 0, cut: [], unnamed: 0, small: [] }); };
  await page.goto('/'); await page.getByRole('button', { name: 'Challenger' }).click(); await expect(page.locator('.scene.on .clock')).toBeVisible(); await look('home');
  // The headline stands in the scene, so the clock and the gauge must stay clear of it.
  await expect(page.locator('.scene.on .gauge').first()).toBeVisible(); const words = (await page.locator('.pitch h1').boundingBox())!;
  for (const part of ['.clock', '.gauge']) { const b = (await page.locator(`.scene.on ${part}`).first().boundingBox())!; expect(b.y + b.height, `${part} above the headline`).toBeLessThanOrEqual(words.y); }
  await page.goto('/report'); await look('report');
  for (const id of ['deer_park', 'blackout_2003', 'challenger']) { await begin(page, id); await page.waitForTimeout(700); await look(id); await page.getByRole('button', { name: 'Orders', exact: true }).click(); await look(`${id} orders`); }
});
