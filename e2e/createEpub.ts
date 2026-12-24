import jszipSource from '../src/jszip';

// The reader ships jszip as a string, so the tests use that same copy.
const jszipModule: { exports: any } = { exports: {} };
// eslint-disable-next-line no-new-func
new Function('module', 'exports', jszipSource)(
  jszipModule,
  jszipModule.exports
);
const JSZip = jszipModule.exports;

const WORDS = 'casa livro tempo mar vento noite caminho palavra'.split(' ');

type Options = {
  chapters?: number;
  /** Files to leave out of the archive, although the manifest lists them. */
  omit?: string[];
};

export function createEpub({
  chapters = 4,
  omit = [],
}: Options = {}): Promise<Buffer> {
  const names = Array.from({ length: chapters }, (_, i) => `chapter-${i + 1}`);
  const xhtml = (body: string) =>
    `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Book</title></head><body>${body}</body></html>`;

  const files: Record<string, string> = {
    'mimetype': 'application/epub+zip',
    'META-INF/container.xml': `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    'OPS/package.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test-book</dc:identifier><dc:title>Test book</dc:title><dc:language>pt</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>${names
      .map(
        (name) =>
          `<item id="${name}" href="${name}.xhtml" media-type="application/xhtml+xml"/>`
      )
      .join('')}</manifest><spine>${names
      .map((name) => `<itemref idref="${name}"/>`)
      .join('')}</spine></package>`,
    'OPS/nav.xhtml': xhtml(
      `<nav epub:type="toc"><ol>${names
        .map((name) => `<li><a href="${name}.xhtml">${name}</a></li>`)
        .join('')}</ol></nav>`
    ),
  };

  names.forEach((name, chapter) => {
    const paragraphs = Array.from({ length: 12 }, (_, paragraph) => {
      const words = Array.from(
        { length: 80 },
        (__, word) => WORDS[(chapter + paragraph + word * 3) % WORDS.length]
      );

      return `<p>${words.join(' ')}</p>`;
    });

    files[`OPS/${name}.xhtml`] = xhtml(
      `<h1>${name}</h1><p>unicorn</p>${paragraphs.join('')}`
    );
  });

  const zip = new JSZip();
  Object.keys(files)
    .filter((file) => !omit.includes(file))
    .forEach((file) => zip.file(file, files[file]));

  return zip.generateAsync({ type: 'nodebuffer' });
}
