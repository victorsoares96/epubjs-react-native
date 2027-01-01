import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import type { Browser } from 'playwright-core';
import { SourceType } from '../src/utils/enums/source-type.enum';
import { createEpub } from './createEpub';
import { createFolder, launchBrowser, openReader } from './openReader';

let browser: Browser;
let folder: string;

beforeAll(async () => {
  browser = await launchBrowser();
});

afterAll(() => browser?.close());

beforeEach(() => {
  folder = createFolder();
});

afterEach(async () => {
  await Promise.all(browser.contexts().map((context) => context.close()));
  fs.rmSync(folder, { recursive: true, force: true });
});

function save(name: string, content: Buffer | string) {
  const file = path.join(folder, name);
  fs.writeFileSync(file, content);

  return pathToFileURL(file).href;
}

describe('opening a book', () => {
  it('displays the book and then generates the locations', async () => {
    const book = save('book.epub', await createEpub());
    const reader = await openReader(browser, folder, { book });

    await reader.waitForMessage('onReady');
    const ready = await reader.waitForMessage('onLocationsReady');

    expect(JSON.parse(ready.locations).length).toBeGreaterThan(4);
    expect(await reader.messages('onDisplayError')).toEqual([]);
    expect(reader.errors).toEqual([]);
  });

  it('opens a base64 book', async () => {
    const reader = await openReader(browser, folder, {
      type: SourceType.BASE64,
      book: (await createEpub()).toString('base64'),
    });

    await reader.waitForMessage('onReady');
    expect(reader.errors).toEqual([]);
  });

  it.each(["d'agua.epub", 'a$&b.epub'])('opens %s', async (name) => {
    const book = save(name, await createEpub());
    const reader = await openReader(browser, folder, { book });

    await reader.waitForMessage('onReady');
    expect(reader.errors).toEqual([]);
  });

  it('opens a book without its table of contents file', async () => {
    const book = save(
      'book.epub',
      await createEpub({ omit: ['OPS/nav.xhtml'] })
    );
    const reader = await openReader(browser, folder, { book });

    await reader.waitForMessage('onReady');
    expect((await reader.waitForMessage('onNavigationLoaded')).toc).toEqual([]);
  });
});

describe('a book that cannot be opened', () => {
  it('reports a missing file', async () => {
    const book = pathToFileURL(path.join(folder, 'missing.epub')).href;
    const reader = await openReader(browser, folder, { book });

    const { reason } = await reader.waitForMessage('onDisplayError');
    expect(reason).toContain('missing.epub');
  });

  it('reports a file that is not an epub', async () => {
    const book = save('book.epub', 'not an epub');
    const reader = await openReader(browser, folder, { book });

    const { reason } = await reader.waitForMessage('onDisplayError');
    expect(reason).toContain('book.epub');
  });

  it('does not send a whole base64 book as the reason', async () => {
    const reader = await openReader(browser, folder, {
      type: SourceType.BASE64,
      book: Buffer.from('not an epub'.repeat(1000)).toString('base64'),
    });

    const { reason } = await reader.waitForMessage('onDisplayError');
    expect(reason.length).toBeLessThanOrEqual(300);
  });

  it('reports a first chapter that is missing', async () => {
    const book = save(
      'book.epub',
      await createEpub({ omit: ['OPS/chapter-1.xhtml'] })
    );
    const reader = await openReader(browser, folder, { book });

    const { reason } = await reader.waitForMessage('onDisplayError');
    expect(reason).toBeTruthy();
  });
});

describe('initialLocations', () => {
  it.each([
    ['the string sent by onLocationsReady', (saved: string) => saved],
    ['an array', (saved: string) => JSON.parse(saved)],
  ])('accepts %s', async (_, convert) => {
    const book = save('book.epub', await createEpub());
    const first = await openReader(browser, folder, { book });
    const generated = await first.waitForMessage('onLocationsReady');

    const second = await openReader(browser, folder, {
      book,
      locations: convert(generated.locations),
    });
    const ready = await second.waitForMessage('onReady');
    const loaded = await second.waitForMessage('onLocationsReady');

    expect(ready.totalLocations).toBe(generated.totalLocations);
    expect(loaded.locations).toBe(generated.locations);
    expect(loaded.epubKey).toBe(generated.epubKey);
    expect(second.errors).toEqual([]);
  });

  it('generates the locations when the saved ones are not valid', async () => {
    const book = save('book.epub', await createEpub());
    const reader = await openReader(browser, folder, {
      book,
      locations: '[epubcfi',
    });

    const ready = await reader.waitForMessage('onLocationsReady');
    expect(JSON.parse(ready.locations).length).toBeGreaterThan(4);
  });
});
