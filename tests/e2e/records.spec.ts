import { test, expect } from '@playwright/test';

const searchResult = {
	id: 1079748,
	title: 'Fleetwood Mac - Rumours',
	year: '1977',
	genre: ['Rock'],
	style: ['Pop Rock'],
	format: ['Vinyl', 'LP', 'Album'],
	thumb: 'https://img.discogs.com/thumb-rumours.jpg'
};

const recordRow = {
	id: 5,
	artistName: 'Fleetwood Mac',
	albumTitle: 'Rumours',
	releaseYear: 1977,
	format: 'Vinyl, LP, Album',
	coverArtUrl: 'https://img.discogs.com/cover-rumours-full.jpg',
	acquiredAt: '2026-01-15'
};

test.describe('add/check record flow', () => {
	test.beforeEach(async ({ page }) => {
		await page.route('**/api/discogs/search**', (route) =>
			route.fulfill({
				contentType: 'application/json',
				body: JSON.stringify({ results: [searchResult] })
			})
		);
	});

	test('search shows a Discogs match with an Add button', async ({ page }) => {
		await page.goto('/helicon/records/new');
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Search artist').fill('Fleetwood Mac');
		await page.getByLabel('Search album').fill('Rumours');
		await page.getByRole('button', { name: 'Search' }).click();

		await expect(page.getByText('Fleetwood Mac - Rumours')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
	});

	test('searching by a partial album title alone (no artist) still returns matches', async ({
		page
	}) => {
		let capturedUrl: URL | undefined;
		await page.route('**/api/discogs/search**', (route) => {
			capturedUrl = new URL(route.request().url());
			route.fulfill({
				contentType: 'application/json',
				body: JSON.stringify({ results: [searchResult] })
			});
		});

		await page.goto('/helicon/records/new');
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Search album').fill('Rumou');
		await page.getByRole('button', { name: 'Search' }).click();

		await expect(page.getByText('Fleetwood Mac - Rumours')).toBeVisible();
		expect(capturedUrl?.searchParams.get('album')).toBe('Rumou');
		expect(capturedUrl?.searchParams.has('artist')).toBe(false);
	});

	test('adding a new record shows confirmation; adding it again shows already-owned', async ({
		page
	}) => {
		let callCount = 0;
		await page.route('**/api/records', (route) => {
			if (route.request().method() !== 'POST') return route.continue();
			callCount++;
			if (callCount === 1) {
				route.fulfill({
					contentType: 'application/json',
					status: 201,
					body: JSON.stringify({ recordId: 5 })
				});
			} else {
				route.fulfill({
					contentType: 'application/json',
					status: 409,
					body: JSON.stringify({ message: 'Already in your collection' })
				});
			}
		});

		await page.goto('/helicon/records/new');
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Search artist').fill('Fleetwood Mac');
		await page.getByLabel('Search album').fill('Rumours');
		await page.getByRole('button', { name: 'Search' }).click();
		await page.getByRole('button', { name: 'Add', exact: true }).click();

		await expect(page.getByText('✓ Added')).toBeVisible();

		// Search again and attempt to add the same release a second time
		await page.getByRole('button', { name: 'Search' }).click();
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(page.getByText('Already owned')).toBeVisible();
	});
});

test.describe('records list and reports', () => {
	test('collection list renders saved records', async ({ page }) => {
		await page.route('**/api/records', (route) => {
			if (route.request().method() === 'GET') {
				route.fulfill({ contentType: 'application/json', body: JSON.stringify([recordRow]) });
			} else {
				route.continue();
			}
		});

		await page.goto('/helicon/records');
		await expect(page.getByTestId('record-row')).toHaveCount(1);
		await expect(page.getByText('Fleetwood Mac')).toBeVisible();
		await expect(page.getByText('Rumours')).toBeVisible();
		await expect(page.getByTestId('record-row').locator('img')).toHaveAttribute(
			'src',
			recordRow.coverArtUrl
		);
		await expect(page.getByText('Vinyl, LP, Album')).not.toBeVisible();
	});

	test('vinyl reports page renders both report types', async ({ page }) => {
		await page.route('**/api/reports?type=mostOwnedArtists', (route) =>
			route.fulfill({
				contentType: 'application/json',
				body: JSON.stringify([{ artistName: 'Fleetwood Mac', recordCount: 3 }])
			})
		);
		await page.route('**/api/reports?type=collectionGrowth', (route) =>
			route.fulfill({
				contentType: 'application/json',
				body: JSON.stringify([{ month: '2026-01', recordCount: 2 }])
			})
		);

		await page.goto('/helicon/records/reports');
		await expect(page.getByTestId('report-row')).toHaveCount(1);
		await expect(page.getByText('Fleetwood Mac')).toBeVisible();

		await page.getByTestId('report-type-select').selectOption('collectionGrowth');
		await expect(page.getByText('2026-01')).toBeVisible();
	});
});

test.describe('nav mode switch', () => {
	test('mode switch always shows both Shows and Records, with the active one highlighted', async ({
		page
	}) => {
		await page.goto('/helicon/attendances');
		const switcher = page.getByTestId('mode-switch');
		const pageNav = page.getByRole('navigation');
		await expect(switcher.getByRole('link', { name: 'Shows', exact: true })).toBeVisible();
		await expect(switcher.getByRole('link', { name: 'Records', exact: true })).toBeVisible();
		await expect(switcher.getByRole('link', { name: 'Shows', exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(switcher.getByRole('link', { name: 'Records', exact: true })).not.toHaveAttribute(
			'aria-current'
		);
		await expect(pageNav.getByRole('link', { name: 'Shows', exact: true })).toHaveAttribute(
			'href',
			'/helicon/attendances'
		);
		await expect(pageNav.getByRole('link', { name: 'Records', exact: true })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Insights' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Map', exact: true })).toBeVisible();

		await page.route('**/api/records', (route) =>
			route.fulfill({ contentType: 'application/json', body: JSON.stringify([]) })
		);
		await page.goto('/helicon/records');
		await expect(switcher.getByRole('link', { name: 'Records', exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(switcher.getByRole('link', { name: 'Shows', exact: true })).not.toHaveAttribute(
			'aria-current'
		);
		await expect(pageNav.getByRole('link', { name: 'Records', exact: true })).toHaveAttribute(
			'href',
			'/helicon/records'
		);
		await expect(pageNav.getByRole('link', { name: 'Shows', exact: true })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Insights' })).not.toBeVisible();
		await expect(page.getByRole('link', { name: 'Map', exact: true })).not.toBeVisible();
		await expect(page.getByRole('link', { name: 'Reports', exact: true })).toBeVisible();
	});
});
