import React from 'react';
import { Text } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Reader, ReaderProvider } from '..';
import type { ReaderProps } from '..';

const { injectJavaScript } = jest.requireMock('react-native-webview');
const writeAsStringAsync = jest.fn();
const downloadFile = jest.fn();

const fileSystem = () =>
  ({
    file: null,
    progress: 0,
    downloading: false,
    size: 0,
    error: null,
    success: false,
    documentDirectory: 'file:///documents',
    cacheDirectory: 'file:///cache',
    bundleDirectory: undefined,
    readAsStringAsync: jest.fn(),
    // A new function on every render, as in the file-system package.
    writeAsStringAsync: (...args) => writeAsStringAsync(...args),
    deleteAsync: jest.fn(),
    downloadFile,
    getFileInfo: jest.fn(),
  }) as ReturnType<ReaderProps['fileSystem']>;

function renderReader(props: Partial<ReaderProps> = {}) {
  const element = (extra: Partial<ReaderProps> = {}) => (
    <ReaderProvider>
      <Reader
        src="file:///books/book.epub"
        fileSystem={fileSystem}
        renderOpeningBookComponent={() => <Text>opening</Text>}
        {...props}
        {...extra}
      />
    </ReaderProvider>
  );

  const view = render(element());

  return {
    update: (extra: Partial<ReaderProps>) => view.rerender(element(extra)),
  };
}

function sendMessage(message: object) {
  act(() => {
    screen.getByTestId('webview').props.onMessage({
      nativeEvent: { data: JSON.stringify(message) },
    });
  });
}

beforeEach(() => {
  writeAsStringAsync.mockResolvedValue(undefined);
});

describe('Reader', () => {
  it('writes the reader files and opens the page', async () => {
    renderReader();

    await screen.findByTestId('webview');

    expect(writeAsStringAsync.mock.calls.map(([uri]) => uri)).toEqual([
      'file:///documents/jszip.min.js',
      'file:///documents/epub.min.js',
      'file:///documents/index.html',
    ]);
    expect(screen.getByTestId('webview').props.source).toEqual({
      uri: 'file:///documents/index.html',
    });
  });

  it('hides the opening screen when the book cannot be displayed', async () => {
    const onDisplayError = jest.fn();
    renderReader({ onDisplayError });
    await screen.findByText('opening');

    sendMessage({ type: 'onDisplayError', reason: 'Cannot load book' });

    expect(onDisplayError).toHaveBeenCalledWith('Cannot load book');
    expect(screen.queryByText('opening')).toBeNull();
  });

  it('keeps the opening screen until the locations are ready', async () => {
    renderReader({ waitForLocationsReady: true });
    await screen.findByText('opening');

    const location = { start: { cfi: 'a' }, end: { cfi: 'b' } };
    sendMessage({ type: 'onReady', totalLocations: 0, progress: 0 });
    expect(screen.getByText('opening')).toBeTruthy();

    sendMessage({
      type: 'onLocationsReady',
      epubKey: 'key',
      locations: '[]',
      totalLocations: 1,
      currentLocation: location,
      progress: 0,
    });
    expect(screen.queryByText('opening')).toBeNull();
  });

  it('reports a source it does not recognize', async () => {
    const onDisplayError = jest.fn();
    renderReader({ src: 'https://example.com/books/42', onDisplayError });

    const reason = 'Invalid source type: https://example.com/books/42';
    await waitFor(() => expect(onDisplayError).toHaveBeenCalledWith(reason));
    expect(onDisplayError).toHaveBeenCalledTimes(1);
    expect(screen.getByText(reason)).toBeTruthy();
  });

  it.each([
    ['jszip.min.js', 'failed to write jszip js file'],
    ['epub.min.js', 'failed to write epubjs js file'],
    ['index.html', 'failed to write index.html file'],
  ])('reports a failure to write %s', async (file, reason) => {
    writeAsStringAsync.mockImplementation(async (uri: string) => {
      if (uri.endsWith(file)) throw new Error('disk full');
    });
    const onDisplayError = jest.fn();
    renderReader({ onDisplayError });

    expect(await screen.findByText(reason)).toBeTruthy();
    expect(onDisplayError).toHaveBeenCalledTimes(1);
    expect(onDisplayError).toHaveBeenCalledWith(reason);
    expect(screen.queryByTestId('webview')).toBeNull();
  });

  it('only goes to the initial location if it changed while opening', async () => {
    const { update } = renderReader({ initialLocation: 'chapter-2.xhtml' });
    await screen.findByTestId('webview');
    expect(writeAsStringAsync).toHaveBeenLastCalledWith(
      'file:///documents/index.html',
      expect.stringContaining('const initialLocation = "chapter-2.xhtml";')
    );

    sendMessage({ type: 'onReady', totalLocations: 0, progress: 0 });
    expect(injectJavaScript).not.toHaveBeenCalledWith(
      expect.stringContaining('rendition.display')
    );

    update({ initialLocation: 'chapter-3.xhtml' });
    sendMessage({ type: 'onReady', totalLocations: 0, progress: 0 });
    expect(injectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining("rendition.display('chapter-3.xhtml')")
    );
  });

  it('reopens the page when the book changes', async () => {
    const { update } = renderReader();
    await screen.findByTestId('webview');

    let finishWriting = () => {};
    writeAsStringAsync.mockImplementation((uri: string, content: string) =>
      uri.endsWith('index.html') && content.includes('other.epub')
        ? new Promise<void>((resolve) => {
            finishWriting = resolve;
          })
        : Promise.resolve()
    );
    update({ src: 'file:///books/other.epub' });

    // The page has the same address, so the WebView only loads it if it is
    // mounted again after the page of the new book is written.
    await waitFor(() =>
      expect(writeAsStringAsync).toHaveBeenLastCalledWith(
        'file:///documents/index.html',
        expect.stringContaining('other.epub')
      )
    );
    expect(screen.queryByTestId('webview')).toBeNull();

    await act(async () => finishWriting());
    expect(screen.getByTestId('webview')).toBeTruthy();
  });

  it('opens a valid book after a source that failed', async () => {
    const onDisplayError = jest.fn();
    const { update } = renderReader({
      src: 'https://example.com/books/42',
      onDisplayError,
    });
    await waitFor(() => expect(onDisplayError).toHaveBeenCalledTimes(1));

    update({ src: 'file:///books/book.epub' });

    await screen.findByTestId('webview');
    expect(onDisplayError).toHaveBeenCalledTimes(1);
  });
});
