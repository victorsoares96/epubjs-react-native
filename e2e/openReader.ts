import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import epubjs from '../src/epubjs';
import jszip from '../src/jszip';
import { useInjectWebViewVariables } from '../src/hooks/useInjectWebviewVariables';
import { SourceType } from '../src/utils/enums/source-type.enum';

// The hook only memoizes a function, so it can run outside of a component.
jest.mock('react', () => ({ useCallback: (callback: unknown) => callback }));

type Message = { type: string; [key: string]: any };

type Variables = Parameters<
  ReturnType<typeof useInjectWebViewVariables>['injectWebViewVariables']
>[0];

export type OpenedReader = {
  page: Page;
  /** Script errors of the page. */
  errors: string[];
  messages: (type?: string) => Promise<Message[]>;
  waitForMessage: (type: string) => Promise<Message>;
};

/**
 * Uses the Chrome installed on the machine. Set CHROME_PATH to use another one.
 */
export function launchBrowser(): Promise<Browser> {
  const executablePath = process.env.CHROME_PATH;

  return chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    // The WebView also opens the reader from a file and lets it read others.
    args: ['--allow-file-access-from-files'],
  });
}

export function createFolder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'epubjs-react-native-'));
}

/** Opens the page that the Reader writes, and records what it sends to the app. */
export async function openReader(
  browser: Browser,
  folder: string,
  variables: Partial<Variables>,
  { ios = false }: { ios?: boolean } = {}
): Promise<OpenedReader> {
  const { injectWebViewVariables } = useInjectWebViewVariables();

  fs.writeFileSync(path.join(folder, 'jszip.min.js'), jszip);
  fs.writeFileSync(path.join(folder, 'epub.min.js'), epubjs);

  const index = path.join(folder, 'index.html');
  fs.writeFileSync(
    index,
    injectWebViewVariables({
      jszip: 'jszip.min.js',
      epubjs: 'epub.min.js',
      type: SourceType.BINARY,
      book: '',
      theme: { body: { background: '#fff' } },
      enableSelection: false,
      allowScriptedContent: false,
      allowPopups: false,
      manager: 'default',
      flow: 'auto',
      ...variables,
    })
  );

  const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.addInitScript(`
    if (window === window.top) {
      window.sentMessages = [];
      window.ReactNativeWebView = {
        postMessage: (data) => window.sentMessages.push(JSON.parse(data)),
      };
    }
  `);
  if (ios) {
    // The page recognizes iOS by this property, which only exists there.
    await page.addInitScript(`
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) =>
        args[0] === '-webkit-touch-callout' || supports(...args);
    `);
  }
  await page.goto(pathToFileURL(index).href);

  const messages = async (type?: string) => {
    const sent = (await page.evaluate('window.sentMessages')) as Message[];

    return type ? sent.filter((message) => message.type === type) : sent;
  };

  return {
    page,
    errors,
    messages,
    waitForMessage: async (type) => {
      await page.waitForFunction(
        `window.sentMessages.some((message) => message.type === '${type}')`,
        undefined,
        { timeout: 15000 }
      );

      return (await messages(type))[0];
    },
  };
}
