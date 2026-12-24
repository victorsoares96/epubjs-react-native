import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { LoadingFile } from './utils/LoadingFile';
import type { ReaderProps } from './types';
import { View } from './View';
import { useInjectWebViewVariables } from './hooks/useInjectWebviewVariables';
import { ReaderContext, defaultTheme as initialTheme } from './context';
import { isURL } from './utils/isURL';
import { getSourceType } from './utils/getSourceType';
import { getSourceName } from './utils/getPathname';
import { SourceType } from './utils/enums/source-type.enum';
import { isFsUri } from './utils/isFsUri';
import jszip from './jszip';
import epubjs from './epubjs';

type Template = { src: string; initialLocation?: string; content: string };

export function Reader({
  src,
  width = '100%',
  height = '100%',
  defaultTheme = initialTheme,
  initialLocations,
  allowScriptedContent = Platform.OS === 'ios',
  onPressExternalLink,
  renderLoadingFileComponent = (props) => (
    <LoadingFile {...props} width={width} height={height} />
  ),
  fileSystem: useFileSystem,
  menuItems,
  manager = 'default',
  flow = 'auto',
  snap,
  spread,
  fullsize,
  charactersPerLocation,
  ...rest
}: ReaderProps) {
  const {
    downloadFile,
    size: fileSize,
    progress: downloadProgress,
    success: downloadSuccess,
    error: downloadError,
    documentDirectory,
    writeAsStringAsync,
  } = useFileSystem();
  const enableSelection = menuItems ? true : rest.enableSelection || false;
  const allowPopups = onPressExternalLink ? true : rest.allowPopups || false;

  const { setIsLoading, isLoading } = useContext(ReaderContext);
  const { injectWebViewVariables } = useInjectWebViewVariables();
  const [template, setTemplate] = useState<Template | null>(null);
  const [savedTemplate, setSavedTemplate] = useState<{
    uri: string;
    src: string;
    initialLocation?: string;
  } | null>(null);
  const [allowedUris, setAllowedUris] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Some file systems return a new function on every render.
  const writeAsStringRef = useRef(writeAsStringAsync);
  writeAsStringRef.current = writeAsStringAsync;

  const onDisplayErrorRef = useRef(rest.onDisplayError);
  onDisplayErrorRef.current = rest.onDisplayError;

  const handleLoadError = useCallback(
    (error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);

      setLoadError(reason);
      setIsLoading(false);
      onDisplayErrorRef.current?.(reason);
    },
    [setIsLoading]
  );

  useEffect(() => {
    let isCurrent = true;

    (async () => {
      setIsLoading(true);
      setLoadError(null);

      const jszipFileUri = `${documentDirectory}/jszip.min.js`;
      const epubjsFileUri = `${documentDirectory}/epub.min.js`;
      try {
        await writeAsStringAsync(jszipFileUri, jszip);
      } catch (e) {
        throw new Error('failed to write jszip js file');
      }

      try {
        await writeAsStringAsync(epubjsFileUri, epubjs);
      } catch (e) {
        throw new Error('failed to write epubjs js file');
      }

      setAllowedUris(`${jszipFileUri},${epubjsFileUri}`);

      if (src) {
        const sourceType = getSourceType(src);
        const isExternalSource = isURL(src);
        const isSrcInFs = isFsUri(src);

        if (!sourceType) {
          throw new Error(`Invalid source type: ${src.slice(0, 300)}`);
        }

        if (!isExternalSource) {
          if (isSrcInFs) {
            setAllowedUris(`${src}${jszipFileUri},${epubjsFileUri}`);
          }
          if (sourceType === SourceType.BASE64) {
            setTemplate({
              src,
              initialLocation: rest.initialLocation,
              content: injectWebViewVariables({
                jszip: jszipFileUri,
                epubjs: epubjsFileUri,
                type: SourceType.BASE64,
                book: src,
                theme: defaultTheme,
                locations: initialLocations,
                initialLocation: rest.initialLocation,
                enableSelection,
                allowScriptedContent,
                allowPopups,
                manager,
                flow,
                snap,
                spread,
                fullsize,
                charactersPerLocation,
              }),
            });

            setIsLoading(false);
          } else {
            setTemplate({
              src,
              initialLocation: rest.initialLocation,
              content: injectWebViewVariables({
                jszip: jszipFileUri,
                epubjs: epubjsFileUri,
                type: SourceType.BINARY,
                book: src,
                theme: defaultTheme,
                locations: initialLocations,
                initialLocation: rest.initialLocation,
                enableSelection,
                allowScriptedContent,
                allowPopups,
                manager,
                flow,
                snap,
                spread,
                fullsize,
                charactersPerLocation,
              }),
            });

            setIsLoading(false);
          }
        }

        if (isExternalSource) {
          const sourceName = getSourceName(src);

          if (!sourceName) {
            throw new Error(`Invalid source name: ${src}`);
          }

          if (sourceType === SourceType.OPF || sourceType === SourceType.EPUB) {
            setTemplate({
              src,
              initialLocation: rest.initialLocation,
              content: injectWebViewVariables({
                jszip: jszipFileUri,
                epubjs: epubjsFileUri,
                type: sourceType,
                book: src,
                theme: defaultTheme,
                locations: initialLocations,
                initialLocation: rest.initialLocation,
                enableSelection,
                allowScriptedContent,
                allowPopups,
                manager,
                flow,
                snap,
                spread,
                fullsize,
                charactersPerLocation,
              }),
            });

            setIsLoading(false);
          } else {
            const { uri: bookFileUri } = await downloadFile(src, sourceName);

            if (!bookFileUri) throw new Error("Couldn't download book");

            setAllowedUris(`${bookFileUri},${jszipFileUri},${epubjsFileUri}`);

            setTemplate({
              src,
              initialLocation: rest.initialLocation,
              content: injectWebViewVariables({
                jszip: jszipFileUri,
                epubjs: epubjsFileUri,
                type: sourceType,
                book: bookFileUri,
                theme: defaultTheme,
                locations: initialLocations,
                initialLocation: rest.initialLocation,
                enableSelection,
                allowScriptedContent,
                allowPopups,
                manager,
                flow,
                snap,
                spread,
                fullsize,
                charactersPerLocation,
              }),
            });

            setIsLoading(false);
          }
        }
      }
    })().catch((error) => {
      // The error of a previous book does not matter anymore.
      if (isCurrent) handleLoadError(error);
    });

    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    allowPopups,
    allowScriptedContent,
    defaultTheme,
    documentDirectory,
    downloadFile,
    enableSelection,
    initialLocations,
    injectWebViewVariables,
    setIsLoading,
    src,
    // ! Causing unknown loop
    // writeAsStringAsync,
  ]);

  useEffect(() => {
    const saveTemplateFileToDoc = async ({ content, ...saved }: Template) => {
      const fileUri = `${documentDirectory}/index.html`;

      try {
        await writeAsStringRef.current(fileUri, content);
        setSavedTemplate({ uri: fileUri, ...saved });
      } catch (error) {
        handleLoadError(new Error('failed to write index.html file'));
      }
    };

    if (template) {
      saveTemplateFileToDoc(template);
    }
  }, [documentDirectory, handleLoadError, template]);

  // The page has the same address for every book, so the WebView only loads the
  // next one if it is unmounted until that page is written.
  const isPageReady = savedTemplate !== null && savedTemplate.src === src;

  if (isLoading || loadError || !isPageReady || !allowedUris) {
    return renderLoadingFileComponent({
      fileSize,
      downloadProgress,
      downloadSuccess,
      downloadError: downloadError || loadError,
    });
  }
  return (
    <View
      templateUri={savedTemplate.uri}
      openedLocation={savedTemplate.initialLocation}
      allowedUris={allowedUris}
      width={width}
      height={height}
      defaultTheme={defaultTheme || initialTheme}
      onPressExternalLink={onPressExternalLink}
      enableSelection={enableSelection}
      menuItems={menuItems}
      manager={manager}
      flow={flow}
      snap={snap}
      {...rest}
    />
  );
}
