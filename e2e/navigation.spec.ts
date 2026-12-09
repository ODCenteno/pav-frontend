import { test, expect, type Page } from '@playwright/test';

// F1 header (see Header.astro, communityMenu.ts, src/i18n/*.json):
//   Desktop: Buenas Prácticas y Turismo Sustentable · Nuestras Comunidades
//            (submenu: Puerto Agua Verde, Rancho San Cosme) · Favoritos ·
//            language disclosure (Español / English)
//   Mobile:  Inicio · Buenas Prácticas · both communities · Favoritos ·
//            Español | English
// The desktop nav is shown from 968px; the mobile projects use the overlay.
// Routes use trailing slashes (/buenas-practicas/, /en/).

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 968;

const desktopSelector = (page: Page) => page.locator('#main-navigation [data-language-selector]');
const mobileOptions = (page: Page) => page.locator('#mobile-menu-overlay [data-language-options]');

/** Chooses a language through the UI of the current viewport. */
async function switchLanguage(page: Page, hreflang: 'es' | 'en') {
  if (isMobile(page)) {
    await page.locator('.mobile-menu-btn').click();
    await mobileOptions(page).locator(`a[hreflang="${hreflang}"]`).click();
    return;
  }
  const selector = desktopSelector(page);
  await selector.locator('summary').click();
  await selector.locator(`a[hreflang="${hreflang}"]`).click();
}

test.describe('Header (desktop)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(isMobile(page), 'desktop navigation only');
    await page.goto('/');
  });

  test('shows good practices, the communities menu and favorites', async ({ page }) => {
    const nav = page.locator('#main-navigation');
    await expect(nav.getByRole('link', { name: 'Buenas Prácticas y Turismo Sustentable' })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Nuestras Comunidades' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Favoritos' })).toHaveAttribute('href', /\/favoritos\/?$/);
    await expect(desktopSelector(page).locator('summary')).toBeVisible();
  });

  test('navigates to the good practices page', async ({ page }) => {
    await page.locator('#main-navigation').getByRole('link', { name: 'Buenas Prácticas y Turismo Sustentable' }).click();
    await expect(page).toHaveURL(/\/buenas-practicas\/?$/);
  });

  test('opens the communities submenu on hover and closes it when the pointer leaves', async ({ page }) => {
    const toggle = page.getByRole('button', { name: 'Nuestras Comunidades' });
    const submenu = page.locator('#community-submenu');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(submenu).toBeHidden();

    await toggle.hover();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(submenu.getByRole('link', { name: 'Puerto Agua Verde' })).toHaveAttribute(
      'href',
      /\/comunidades\/puerto-agua-verde\/?$/,
    );
    await expect(submenu.getByRole('link', { name: 'Rancho San Cosme' })).toHaveAttribute(
      'href',
      /\/comunidades\/rancho-san-cosme\/?$/,
    );
    await expect(submenu.locator('.community-badge')).toHaveCount(2);

    await page.mouse.move(0, 600);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(submenu).toBeHidden();
  });

  test('opens on keyboard focus and closes on Escape', async ({ page, browserName }) => {
    const toggle = page.getByRole('button', { name: 'Nuestras Comunidades' });
    await toggle.focus();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    // WebKit only tabs through links with Option+Tab (Safari default).
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    await expect(
      page.locator('#community-submenu').getByRole('link', { name: 'Puerto Agua Verde', exact: true }),
    ).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#community-submenu')).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test('toggles with the keyboard after Escape', async ({ page }) => {
    const toggle = page.getByRole('button', { name: 'Nuestras Comunidades' });
    await toggle.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  test('navigates to the homepage from the logo', async ({ page }) => {
    await page.goto('/sitios');
    await page.locator('header a').first().click();
    await expect(page).not.toHaveURL(/sitios/);
  });
});

test.describe('Header (mobile menu)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!isMobile(page), 'mobile overlay only');
    await page.goto('/');
  });

  test('shows both community links directly, with no toggle', async ({ page }) => {
    await page.locator('.mobile-menu-btn').click();
    const overlay = page.locator('#mobile-menu-overlay');
    await expect(overlay.getByRole('link', { name: 'Puerto Agua Verde' })).toBeVisible();
    await expect(overlay.getByRole('link', { name: 'Rancho San Cosme' })).toBeVisible();
    await expect(overlay.getByRole('link', { name: 'Buenas Prácticas y Turismo Sustentable' })).toBeVisible();
    await expect(overlay.getByRole('link', { name: 'Favoritos' })).toBeVisible();
    await expect(overlay.locator('[aria-controls="community-submenu"]')).toHaveCount(0);
    await expect(mobileOptions(page)).toBeVisible();
  });
});

test.describe('Footer', () => {
  test('lists the quick links and no contact column', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();

    const links = footer.getByRole('navigation').getByRole('link');
    await expect(links).toHaveText([
      'Buenas prácticas',
      'Puerto Agua Verde',
      'Rancho San Cosme',
      'Favoritos',
      'Sitios de Interés',
    ]);
    await expect(footer.getByText('Contáctanos')).toHaveCount(0);
    await expect(footer.locator('a[href^="tel:"], a[href^="mailto:"], a[href*="wa.me"]')).toHaveCount(0);
  });
});

test.describe('Redirects (F10)', () => {
  test('sends /experiencias home', async ({ page }) => {
    await page.goto('/experiencias');
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
  });

  test('sends /en/experiencias to the English home', async ({ page }) => {
    await page.goto('/en/experiencias');
    await expect(page).toHaveURL(/\/en\/$/);
  });
});

test.describe('Redirects (contract phase)', () => {
  test('sends /guide to the good practices page', async ({ page }) => {
    await page.goto('/guide');
    await expect(page).toHaveURL(/\/buenas-practicas\/$/);
  });

  test('sends /en/guide to the English good practices page', async ({ page }) => {
    await page.goto('/en/guide');
    await expect(page).toHaveURL(/\/en\/buenas-practicas\/$/);
  });

  test('sends /acerca home', async ({ page }) => {
    await page.goto('/acerca');
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
  });

  test('sends /en/acerca to the English home', async ({ page }) => {
    await page.goto('/en/acerca');
    await expect(page).toHaveURL(/\/en\/$/);
  });

  test('sends /comunidad home', async ({ page }) => {
    await page.goto('/comunidad');
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
  });

  test('sends /en/comunidad to the English home', async ({ page }) => {
    await page.goto('/en/comunidad');
    await expect(page).toHaveURL(/\/en\/$/);
  });
});

test.describe('Language Switching', () => {
  test('should switch from Spanish to English', async ({ page }) => {
    await page.goto('/');
    await switchLanguage(page, 'en');
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('should switch from English to Spanish', async ({ page }) => {
    await page.goto('/en/');
    await switchLanguage(page, 'es');
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });

  test('keeps the same community page', async ({ page }) => {
    await page.goto('/comunidades/rancho-san-cosme/');
    await switchLanguage(page, 'en');
    await expect(page).toHaveURL(/\/en\/comunidades\/rancho-san-cosme\/$/);
  });

  test('keeps the privacy notice page', async ({ page }) => {
    await page.goto('/legal/privacy-notice/');
    await switchLanguage(page, 'en');
    await expect(page).toHaveURL(/\/en\/legal\/privacy-notice\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  for (const path of ['/offline/']) {
    test(`sends the Spanish-only page ${path} to the English home`, async ({ page }) => {
      await page.goto(path);
      await switchLanguage(page, 'en');
      await expect(page).toHaveURL(/\/en\/$/);
      await expect(page.locator('h1').first()).toBeVisible();
    });
  }

  test('should persist language preference on navigation', async ({ page }) => {
    test.skip(isMobile(page), 'desktop navigation only');
    await page.goto('/en');
    await page.locator('#main-navigation').getByRole('link', { name: 'Good Practices and Sustainable Tourism' }).click();
    await expect(page).toHaveURL(/\/en\/buenas-practicas\/?$/);
  });
});

test.describe('Language selector (desktop)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(isMobile(page), 'desktop disclosure only');
    await page.goto('/');
  });

  test('shows the current language and marks it in the open list', async ({ page }) => {
    const selector = desktopSelector(page);
    const summary = selector.locator('summary');
    await expect(summary).toHaveText('Español');
    await expect(summary).toHaveAttribute('aria-label', /Español/);
    await expect(selector.locator('a[hreflang="en"]')).toBeHidden();

    await summary.click();
    const current = selector.locator('a[aria-current="true"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('hreflang', 'es');
    await expect(current.locator('svg')).toBeVisible();
    await expect(selector.locator('a[hreflang="en"]')).toHaveText('English');
    await expect(selector.locator('a[hreflang="en"]')).toHaveAttribute('lang', 'en');
  });

  test('closes on Escape and returns focus to the trigger', async ({ page }) => {
    const selector = desktopSelector(page);
    const summary = selector.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(selector).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(selector).not.toHaveAttribute('open', '');
    await expect(summary).toBeFocused();
  });

  test('closes on an outside click', async ({ page }) => {
    const selector = desktopSelector(page);
    await selector.locator('summary').click();
    await expect(selector).toHaveAttribute('open', '');
    await page.mouse.click(10, 500);
    await expect(selector).not.toHaveAttribute('open', '');
  });

  test('closes when focus leaves it', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari needs Option+Tab to reach links');
    const selector = desktopSelector(page);
    await selector.locator('summary').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(selector.locator('a[hreflang="en"]')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(selector).not.toHaveAttribute('open', '');
  });

  test('stays exclusive with the communities menu', async ({ page }) => {
    const selector = desktopSelector(page);
    const communities = page.getByRole('button', { name: 'Nuestras Comunidades' });
    await selector.locator('summary').click();
    await expect(selector).toHaveAttribute('open', '');
    await communities.hover();
    await expect(communities).toHaveAttribute('aria-expanded', 'true');
    await expect(selector).not.toHaveAttribute('open', '');

    await communities.focus();
    await page.mouse.move(0, 600);
    await selector.locator('summary').click();
    await expect(selector).toHaveAttribute('open', '');
    await expect(communities).toHaveAttribute('aria-expanded', 'false');
  });

  for (const width of [968, 1024, 1100, 1280]) {
    test(`fits the header without overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const logo = await page.locator('.logo').boundingBox();
      const nav = await page.locator('#main-navigation').boundingBox();
      expect(logo!.x + logo!.width).toBeLessThanOrEqual(nav!.x);
    });
  }
});

test.describe('Language selector without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('opens natively and switches language', async ({ page }) => {
    test.skip(isMobile(page), 'the overlay needs JavaScript to open');
    await page.goto('/');
    const selector = desktopSelector(page);
    await selector.locator('summary').click();
    await selector.locator('a[hreflang="en"]').click();
    await expect(page).toHaveURL(/\/en\/$/);
  });
});

test.describe('Language selector (mobile)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!isMobile(page), 'mobile overlay only');
    await page.goto('/en/');
    await page.locator('.mobile-menu-btn').click();
  });

  test('shows both languages with the current one marked beyond color', async ({ page }) => {
    const options = mobileOptions(page);
    await expect(options.locator('a[hreflang="es"]')).toHaveText('Español');
    await expect(options.locator('a[hreflang="en"]')).toHaveText('English');
    const current = options.locator('a[aria-current="true"]');
    await expect(current).toHaveAttribute('hreflang', 'en');
    await expect(current.locator('svg')).toBeVisible();
  });

  test('has 44px targets and no horizontal scroll at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const options = mobileOptions(page).locator('a');
    await options.first().scrollIntoViewIfNeeded();
    for (const link of await options.all()) {
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await mobileOptions(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  });

  test('closes the overlay and switches with one tap', async ({ page }) => {
    await mobileOptions(page).locator('a[hreflang="es"]').click();
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
    await expect(page.locator('#mobile-menu-overlay')).toBeHidden();
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  });
});
