import * as webViewJavaScriptFunctions from './utils/webViewInjectFunctions';

export default `
<!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>EPUB.js</title>
    <script id="jszip"></script>
    <script id="epubjs"></script>

    <style type="text/css">
      body {
        margin: 0;
      }

      #viewer {
        height: 100vh;
        width: 100vw;
        overflow: hidden !important;
        display: flex;
        justify-content: center;
        align-items: center;
      }

      /* epub.js moves the scroll itself when it adds a chapter above. If the browser
         also does it, the page jumps forward by a whole chapter. */
      .epub-container {
        overflow-anchor: none;
      }

      [ref="epubjs-mk-balloon"] {
        background: url("data:image/svg+xml;base64,PHN2ZyB2ZXJzaW9uPScxLjEnIHhtbG5zPSdodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZycgeG1sbnM6eGxpbms9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkveGxpbmsnIHg9JzBweCcgeT0nMHB4JyB2aWV3Qm94PScwIDAgNzUgNzUnPjxnIGZpbGw9JyNCREJEQkQnIGlkPSdidWJibGUnPjxwYXRoIGNsYXNzPSdzdDAnIGQ9J00zNy41LDkuNEMxOS42LDkuNCw1LDIwLjUsNSwzNC4zYzAsNS45LDIuNywxMS4zLDcuMSwxNS42TDkuNiw2NS42bDE5LTcuM2MyLjgsMC42LDUuOCwwLjksOC45LDAuOSBDNTUuNSw1OS4yLDcwLDQ4LjEsNzAsMzQuM0M3MCwyMC41LDU1LjQsOS40LDM3LjUsOS40eicvPjwvZz48L3N2Zz4=") no-repeat;
        width: 20px;
        height: 20px;
        cursor: pointer;
        margin-left: 0;
      }

      [ref="epubjs-mk-heart"] {
        background: url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAYAAACNiR0NAAAACXBIWXMAAAsTAAALEwEAmpwYAAACOUlEQVR4nLWUTWgTURDH14Oe9JiPNqFNujvvzdsm3bdvPxKMFUEPag/iwdaD3j1JDymlCMXiqUeRHvWgFRQUxKPirUU8eFARvCnUj7QXP7DiJtk8easJjRjzIQ784bEz82Pe7MzTtP9tpmnu8UbNpOM4uzvFKF+3GM1BHHIAbwjA7xyY5AaGPuCarZtHmzGcsGM+YevKp2JUrAN4XeW2wSxKMy6wrSkKtbsiJZ96SfnAGZbl8bG6DawhdLwqAK9xYI25XLaufCrmjkjJKQpVF3DLzrDRFtAHXJ9hUNsoxOTH8hn5afGcrBRjkR66w3I/0GoJaPWRO9T63tRGISanmVHzgK1FMBvGmSr/iZeUn5fL8svlRbl5aKQt6bGXjPQ7bKefA5MOIahZOpsuAQmUY3t1pWNSN5WABtwwT2kW4Mki0OqgoMov+YA1rrMTmk3IhCr3hd/5St303EtEV54Yw5xq4y4PcHOFt/etH12xRqQHWFGsn/MFuHAQaPCmGO8b9roQl5OEBpaB862xoZTuc4F+uJDLhv0CF/LZ0DPoe9M097YNNwd2hAMLb9rpnmGrdlr1LrQJO/zH9bMMnBWA4X0n1RV2T6TU6oUc2Pm/vQ0aN/CSAKzfFp0rvWWnI5gNbEnrxWwD59UOL+UzjXc7ftTbYlxezGca0X4Dm+sJ1jQO7LgA/Hoa9eCln5Cv/IQ8i3ogAL+pZdAGMYcQdAGfHSAkmCQkUOc8pXQgWNPUgysAl5XU+Z9gg9gPaBjV+CGbZVoAAAAASUVORK5CYII=") no-repeat;
        width: 20px;
        height: 20px;
        cursor: pointer;
        margin-left: 0;
      }
    </style>
  </head>

  <body oncopy='return false' oncut='return false'>
    <div id="viewer"></div>

    <script>
      let book;
      let rendition;

      const type = window.type;
      const file = window.book;
      const theme = window.theme;
      const initialLocations = window.locations;
      const initialLocation = window.initial_location;
      const enableSelection = window.enable_selection;
      let isTryingInitialLocation = false;

      if (!file) {
        alert('Failed load book');
      }

      if (type === 'epub' || type === 'opf' || type === 'binary') {
        book = ePub(file);
      } else if (type === 'base64') {
        book = ePub(file, { encoding: "base64" });
      } else {
        alert('Missing file type');
      }

      rendition = book.renderTo("viewer", {
        width: "100%",
        height: "100%",
        manager: "default",
        flow: "auto",
        snap: undefined,
        spread: undefined,
        fullsize: undefined,
        allowPopups: allowPopups,
        allowScriptedContent: allowScriptedContent
      });
     const reactNativeWebview = window.ReactNativeWebView !== undefined && window.ReactNativeWebView!== null ? window.ReactNativeWebView: window;
      reactNativeWebview.postMessage(JSON.stringify({ type: "onStarted" }));

      function reportDisplayError(error) {
        const reason = String((error && error.message) || error || 'Unknown error');

        reactNativeWebview.postMessage(JSON.stringify({
          type: "onDisplayError",
          // The message of epub.js has the source of the book, which can be a whole base64 file.
          reason: reason.slice(0, 300)
        }));
      }

      // book.ready never settles when the book cannot be opened.
      book.on('openFailed', reportDisplayError);
      rendition.on('displayerror', function (error) {
        if (!isTryingInitialLocation) reportDisplayError(error);
      });

      function flatten(chapters) {
        return [].concat.apply([], chapters.map((chapter) => [].concat.apply([chapter], flatten(chapter.subitems))));
      }

      // Generating locations unloads every section, including the one on screen,
      // so fall back to the document rendered by the view.
      function getSectionDocument(section) {
        if (section.document) return section.document;

        let sectionDocument = null;
        const views = rendition.views();
        if (views && views.forEach) {
          views.forEach(function (view) {
            if (view && view.section && view.section.index === section.index && view.contents) {
              sectionDocument = view.contents.document;
            }
          });
        }
        return sectionDocument;
      }

      function getCfiFromHref(book, href) {
        const [_, id] = href.split('#')
        let section = book.spine.get(href.split('/')[1]) || book.spine.get(href) || book.spine.get(href.split('/').slice(1).join('/'))

        const sectionDocument = section && getSectionDocument(section)
        if (!sectionDocument) return null

        const el = (id ? sectionDocument.getElementById(id) : sectionDocument.body)
        return el ? section.cfiFromElement(el) : null
      }

      function getChapter(location) {
          const locationHref = location.start.href

          let match = flatten(book.navigation.toc)
              .filter((chapter) => {
                  return book.canonical(chapter.href).includes(locationHref)
              }, null)
              .reduce((result, chapter) => {
                  const chapterCfi = getCfiFromHref(book, chapter.href)
                  if (!chapterCfi) return result

                  const locationAfterChapter = ePub.CFI.prototype.compare(location.start.cfi, chapterCfi) > 0
                  return locationAfterChapter ? chapter : result
              }, null);

          return match;
      };

      const makeRangeCfi = (a, b) => {
        const CFI = new ePub.CFI()
        const start = CFI.parse(a), end = CFI.parse(b)
        const cfi = {
            range: true,
            base: start.base,
            path: {
                steps: [],
                terminal: null
            },
            start: start.path,
            end: end.path
        }
        const len = cfi.start.steps.length
        for (let i = 0; i < len; i++) {
          if (CFI.equalStep(cfi.start.steps[i], cfi.end.steps[i])) {
              if (i == len - 1) {
                  // Last step is equal, check terminals
                  if (cfi.start.terminal === cfi.end.terminal) {
                      // CFI's are equal
                      cfi.path.steps.push(cfi.start.steps[i])
                      // Not a range
                      cfi.range = false
                  }
              } else cfi.path.steps.push(cfi.start.steps[i])
          } else break
        }
        cfi.start.steps = cfi.start.steps.slice(cfi.path.steps.length)
        cfi.end.steps = cfi.end.steps.slice(cfi.path.steps.length)

        return 'epubcfi(' + CFI.segmentString(cfi.base)
            + '!' + CFI.segmentString(cfi.path)
            + ',' + CFI.segmentString(cfi.start)
            + ',' + CFI.segmentString(cfi.end)
            + ')'
      }

      if (!enableSelection) {
        rendition.themes.default({
          'body': {
            '-webkit-touch-callout': 'none', /* iOS Safari */
            '-webkit-user-select': 'none', /* Safari */
            '-khtml-user-select': 'none', /* Konqueror HTML */
            '-moz-user-select': 'none', /* Firefox */
            '-ms-user-select': 'none', /* Internet Explorer/Edge */
            'user-select': 'none'
          }
        });
      }

      // The event only goes out after the book is displayed, so there is a location.
      function sendLocationsReady() {
        const current = rendition.currentLocation();
        const currentLocation = current && current.start ? current : rendition.location;

        reactNativeWebview.postMessage(JSON.stringify({
          type: "onLocationsReady",
          epubKey: book.key(),
          locations: book.locations.save(),
          totalLocations: book.locations.total,
          currentLocation: currentLocation,
          progress: book.locations.percentageFromCfi(currentLocation.start.cfi),
        }));
      }

      function displayBook() {
        if (!initialLocation) return rendition.display();

        // A saved location may not exist anymore. In that case, open the start.
        isTryingInitialLocation = true;
        return new Promise(function (resolve, reject) {
          rendition.once('displayerror', reject);
          rendition.display(initialLocation).then(resolve, reject);
        }).then(function () {
          isTryingInitialLocation = false;
        }, function () {
          isTryingInitialLocation = false;
          return rendition.display();
        });
      }

      book.ready
        .then(function () {
          if (initialLocations) {
            return book.locations.load(initialLocations);
          }
        })
        .then(function () {
          displayBook().then(function () {
            var currentLocation = rendition.currentLocation();

            reactNativeWebview.postMessage(JSON.stringify({
              type: "onReady",
              totalLocations: book.locations.total,
              currentLocation: currentLocation,
              progress: book.locations.percentageFromCfi(currentLocation.start.cfi),
            }));

            if (initialLocations) {
              sendLocationsReady();
              return;
            }

            // epub.js waits this many milliseconds after each chapter. Its default
            // of 100 takes most of the time, and 10 still keeps the page responsive.
            book.locations.pause = 10;
            book.locations.generate(1600).then(sendLocationsReady);
          }).catch(reportDisplayError);

          book
          .coverUrl()
          .then(async (url) => {
            var reader = new FileReader();
            reader.onload = (res) => {
              reactNativeWebview.postMessage(
                JSON.stringify({
                  type: "meta",
                  metadata: {
                    cover: reader.result,
                    author: book.package.metadata.creator,
                    title: book.package.metadata.title,
                    description: book.package.metadata.description,
                    language: book.package.metadata.language,
                    publisher: book.package.metadata.publisher,
                    rights: book.package.metadata.rights,
                  },
                })
              );
            };
            reader.readAsDataURL(await fetch(url).then((res) => res.blob()));
          })
          .catch(() => {
            reactNativeWebview.postMessage(
              JSON.stringify({
                type: "meta",
                metadata: {
                  cover: undefined,
                  author: book.package.metadata.creator,
                  title: book.package.metadata.title,
                  description: book.package.metadata.description,
                  language: book.package.metadata.language,
                  publisher: book.package.metadata.publisher,
                  rights: book.package.metadata.rights,
                },
              })
            );
          });

          book.loaded.navigation.then(function (item) {
            reactNativeWebview.postMessage(JSON.stringify({
              type: 'onNavigationLoaded',
              toc: item.toc,
              landmarks: item.landmarks
            }));
          });
        })
        .catch(reportDisplayError);

      // On iOS, a fast scroll keeps moving by itself and overwrites the position that
      // epub.js sets when it adds or removes a chapter above, so the page skips
      // chapters. Hiding the overflow stops that movement before the position is set.
      function keepPositionOnIosScroll(manager) {
        if (!CSS.supports('-webkit-touch-callout', 'none')) return;

        ['scrollBy', 'scrollTo'].forEach(function (name) {
          const scroll = manager[name];

          manager[name] = function (x, y, silent) {
            const { axis, fullsize } = this.settings;
            if (!silent || fullsize || axis !== 'vertical') {
              return scroll.call(this, x, y, silent);
            }

            const { style } = this.container;
            const overflowY = style.overflowY;

            // Reading the height applies the style right away.
            style.overflowY = 'hidden';
            this.container.offsetHeight;
            scroll.call(this, x, y, silent);
            this.container.offsetHeight;
            style.overflowY = overflowY;
          };
        });
      }

      rendition.on('started', () => {
        keepPositionOnIosScroll(rendition.manager);
        rendition.themes.register({ theme: theme });
        rendition.themes.select('theme');
      });

      rendition.on("relocated", function (location) {
        var percent = book.locations.percentageFromCfi(location.start.cfi);
        var percentage = Math.floor(percent * 100);
        var chapter = getChapter(location);

        reactNativeWebview.postMessage(JSON.stringify({
          type: "onLocationChange",
          totalLocations: book.locations.total,
          currentLocation: location,
          progress: percentage,
          currentSection: chapter,
        }));

        if (location.atStart) {
          reactNativeWebview.postMessage(JSON.stringify({
            type: "onBeginning",
          }));
        }

        if (location.atEnd) {
          reactNativeWebview.postMessage(JSON.stringify({
            type: "onFinish",
          }));
        }
      });

      rendition.on("orientationchange", function (orientation) {
        reactNativeWebview.postMessage(JSON.stringify({
          type: 'onOrientationChange',
          orientation: orientation
        }));
      });

      function bindEpubAnnotationTouches() {
        try {
          var views = rendition.views();
          if (!views || !views.forEach) return;
          views.forEach(function (view) {
            ['highlights', 'underlines', 'marks'].forEach(function (key) {
              var group = view[key];
              if (!group) return;
              Object.keys(group).forEach(function (cfi) {
                var item = group[cfi];
                var el = item && item.element;
                if (!el || el.getAttribute('data-rn-touch-bound') === '1') return;
                el.setAttribute('data-rn-touch-bound', '1');
                el.style.pointerEvents = 'auto';
                var startX = 0;
                var startY = 0;
                el.addEventListener('touchstart', function (ev) {
                  // Touches on the text reach the annotation as mouse events.
                  if (!ev.changedTouches) return;
                  startX = ev.changedTouches[0].clientX;
                  startY = ev.changedTouches[0].clientY;
                }, { passive: true });
                el.addEventListener('touchend', function (ev) {
                  ev.stopPropagation();
                  var touch = ev.changedTouches[0];
                  // A swipe that starts on the annotation is not a press.
                  if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) return;
                  // The browser would send its own click after this one.
                  if (ev.cancelable) ev.preventDefault();
                  if (typeof el.click === 'function') {
                    el.click();
                    return;
                  }
                  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                });
              });
            });
          });
        } catch (error) {}
      }
      window.bindEpubAnnotationTouches = bindEpubAnnotationTouches;

      rendition.on("rendered", function (section) {
        bindEpubAnnotationTouches();
        reactNativeWebview.postMessage(JSON.stringify({
          type: 'onRendered',
          // The epub.js section has circular references and cannot be serialized.
          section: {
            index: section.index,
            idref: section.idref,
            href: section.href,
            url: section.url,
            canonical: section.canonical,
            linear: section.linear,
            properties: section.properties,
            cfiBase: section.cfiBase,
          },
          currentSection: flatten(book.navigation.toc).find(function (chapter) {
            return book.canonical(chapter.href).includes(section.href);
          }),
        }));
      });

      rendition.on("layout", function (layout) {
        reactNativeWebview.postMessage(JSON.stringify({
          type: 'onLayout',
          layout: layout,
        }));
      });

      function getSelectionRectInWebView(contents, range) {
        if (!range) return null;

        var rects = range.getClientRects();
        var top = Infinity;
        var left = Infinity;
        var right = -Infinity;
        var bottom = -Infinity;
        var i;
        var rect;

        if (rects && rects.length) {
          for (i = 0; i < rects.length; i++) {
            rect = rects[i];
            if (!rect.width && !rect.height) continue;
            top = Math.min(top, rect.top);
            left = Math.min(left, rect.left);
            right = Math.max(right, rect.right);
            bottom = Math.max(bottom, rect.bottom);
          }
        }

        if (!isFinite(top)) {
          rect = range.getBoundingClientRect();
          if (!rect || (!rect.width && !rect.height)) return null;
          top = rect.top;
          left = rect.left;
          right = rect.right;
          bottom = rect.bottom;
        }

        var offsetX = 0;
        var offsetY = 0;
        try {
          var win = contents && contents.window;
          while (win && win !== window) {
            var frame = win.frameElement;
            if (!frame) break;
            var frameRect = frame.getBoundingClientRect();
            offsetX += frameRect.left;
            offsetY += frameRect.top;
            win = win.parent;
          }
        } catch (error) {}

        return {
          x: left + offsetX,
          y: top + offsetY,
          width: right - left,
          height: bottom - top
        };
      }
      window.getSelectionRectInWebView = getSelectionRectInWebView;

      rendition.on("selected", function (cfiRange, contents) {
        book.getRange(cfiRange).then(function (range) {
          if (range) {
            var sel = contents && contents.window && contents.window.getSelection();
            if (sel && (sel.rangeCount === 0 || sel.isCollapsed)) return;
            var liveRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : range;
            reactNativeWebview.postMessage(JSON.stringify({
              type: 'onSelected',
              cfiRange: cfiRange,
              text: range.toString(),
              rect: getSelectionRectInWebView(contents, liveRange)
            }));
          }
        });
      });

      rendition.on("markClicked", function (cfiRange, contents) {
        const annotations = Object.values(rendition.annotations._annotations);
        const annotation = annotations.find(item => item.cfiRange === cfiRange);

        if (annotation) {
          reactNativeWebview.postMessage(JSON.stringify({
            type: 'onPressAnnotation',
            annotation: ${webViewJavaScriptFunctions.mapObjectToAnnotation('annotation')}
          }));
        }
      });

      rendition.on("resized", function (layout) {
        reactNativeWebview.postMessage(JSON.stringify({
          type: 'onResized',
          layout: layout,
        }));
      });
    </script>
  </body>
</html>
`;
