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

describe('initialLocation', () => {
  it.each(['chapter-3.xhtml', 'epubcfi(/6/6!/4/8/1:0)'])(
    'opens at %s without showing the start',
    async (initialLocation) => {
      const book = save('book.epub', await createEpub());
      const reader = await openReader(browser, folder, {
        book,
        initialLocation,
      });

      const ready = await reader.waitForMessage('onReady');
      await reader.waitForMessage('onLocationsReady');

      expect(ready.currentLocation.start.href).toBe('chapter-3.xhtml');
      const changes = await reader.messages('onLocationChange');
      expect(
        changes.map((change) => change.currentLocation.start.href)
      ).toEqual(['chapter-3.xhtml']);
      expect(await reader.messages('onBeginning')).toEqual([]);
      expect(reader.errors).toEqual([]);
    }
  );

  it.each([
    ['is not in the book', 'chapter-99.xhtml'],
    ['is a missing file', 'chapter-3.xhtml'],
  ])('opens at the start when the location %s', async (_, initialLocation) => {
    const book = save(
      'book.epub',
      await createEpub({ omit: ['OPS/chapter-3.xhtml'] })
    );
    const reader = await openReader(browser, folder, { book, initialLocation });

    const ready = await reader.waitForMessage('onReady');
    expect(ready.currentLocation.start.href).toBe('chapter-1.xhtml');
    expect(await reader.messages('onDisplayError')).toEqual([]);
  });
});

describe('scrolled-continuous flow', () => {
  /** How far the screen is from the start of the book, in pixels. */
  const readPosition = `(() => {
    const { container, views } = rendition.manager;
    const top = container.getBoundingClientRect().top;
    const view = views.all().find(
      ({ element }) => element.getBoundingClientRect().bottom > top + 1
    );
    const { height } = view.element.getBoundingClientRect();

    return {
      chapter: view.section.index + 1,
      // Every chapter of the test book has the same height.
      position:
        view.section.index * height +
        top - view.element.getBoundingClientRect().top,
    };
  })()`;

  const openScrolled = async (initialLocation: string, ios = false) => {
    const book = save('book.epub', await createEpub({ chapters: 10 }));
    const reader = await openReader(
      browser,
      folder,
      {
        book,
        initialLocation,
        manager: 'continuous',
        flow: 'scrolled-continuous',
      },
      { ios }
    );
    await reader.waitForMessage('onLocationsReady');
    const read = () =>
      reader.page.evaluate(readPosition) as Promise<{
        chapter: number;
        position: number;
      }>;

    return { reader, read, opened: await read() };
  };

  it('opens a chapter at its start', async () => {
    const { reader, opened } = await openScrolled('chapter-6.xhtml');

    const offset = await reader.page.evaluate(
      `rendition.manager.views.find({ index: 5 }).element.getBoundingClientRect().top`
    );
    expect(opened.chapter).toBe(6);
    expect(Math.abs(offset as number)).toBeLessThanOrEqual(1);
  });

  // Chrome does not scroll like iOS, so the iOS cases only check that the code
  // for it keeps the position and lets the page scroll again.
  it.each([
    ['back', -400, false],
    ['forward', 400, false],
    ['back with the iOS code', -400, true],
    ['forward with the iOS code', 400, true],
  ])('scrolls %s without jumping', async (_, distance, ios) => {
    const { reader, read, opened } = await openScrolled('chapter-6.xhtml', ios);
    await reader.page.mouse.move(200, 300);

    const moves: number[] = [];
    let last = opened.position;
    for (let i = 0; i < 14; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await reader.page.mouse.wheel(0, distance);
      // eslint-disable-next-line no-await-in-loop
      await reader.page.waitForTimeout(150);
      // eslint-disable-next-line no-await-in-loop
      const { position } = await read();
      moves.push(Math.round(position - last));
      last = position;
    }

    expect(moves).toEqual(moves.map(() => distance));
  });
});

describe('locations', () => {
  it('are generated in a book with a single short chapter', async () => {
    const book = save('book.epub', await createEpub({ chapters: 1 }));
    const reader = await openReader(browser, folder, { book });

    const ready = await reader.waitForMessage('onLocationsReady');
    expect(ready.currentLocation.start.cfi).toBeTruthy();
    expect(reader.errors).toEqual([]);
  });

  it('do not wait long after each chapter', async () => {
    const book = save('book.epub', await createEpub({ chapters: 40 }));
    const reader = await openReader(browser, folder, { book });

    await reader.waitForMessage('onReady');
    const start = Date.now();
    await reader.waitForMessage('onLocationsReady');

    // The default of epub.js takes at least 4 seconds here.
    expect(Date.now() - start).toBeLessThan(3000);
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
