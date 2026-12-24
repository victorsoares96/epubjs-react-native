import { useCallback } from 'react';
import type { Flow, Manager, Spread, Theme, ePubCfi } from '../types';
import template from '../template';
import type { SourceType } from '../utils/enums/source-type.enum';
import { parseLocations } from '../utils/parseLocations';
import { toScriptValue } from '../utils/toScriptValue';

export function useInjectWebViewVariables() {
  const injectWebViewVariables = useCallback(
    ({
      jszip,
      epubjs,
      type,
      book,
      theme,
      enableSelection,
      locations,
      initialLocation,
      allowScriptedContent,
      allowPopups,
      manager,
      flow,
      snap,
      spread,
      fullsize,
      charactersPerLocation = 1600,
    }: {
      jszip: string;
      epubjs: string;
      type: SourceType;
      book: string;
      theme: Theme;
      enableSelection: boolean;
      locations?: ePubCfi[] | string;
      initialLocation?: string;
      allowScriptedContent?: boolean;
      allowPopups?: boolean;
      manager: Manager;
      flow: Flow;
      snap?: boolean;
      spread?: Spread;
      fullsize?: boolean;
      charactersPerLocation?: number;
    }) => {
      return template
        .replace(
          /<script id="jszip"><\/script>/,
          `<script src="${jszip}"></script>`
        )
        .replace(
          /<script id="epubjs"><\/script>/,
          `<script src="${epubjs}"></script>`
        )
        .replace(/const type = window.type;/, `const type = '${type}';`)
        .replace(
          /const file = window.book;/,
          () => `const file = ${toScriptValue(book)};`
        )
        .replace(
          /const theme = window.theme;/,
          () => `const theme = ${toScriptValue(theme)};`
        )
        .replace(
          /const initialLocations = window.locations;/,
          () =>
            `const initialLocations = ${toScriptValue(parseLocations(locations))};`
        )
        .replace(
          /const initialLocation = window.initial_location;/,
          () => `const initialLocation = ${toScriptValue(initialLocation)};`
        )
        .replace(
          /const enableSelection = window.enable_selection;/,
          `const enableSelection = ${enableSelection};`
        )
        .replace(
          /allowScriptedContent: allowScriptedContent/,
          `allowScriptedContent: ${allowScriptedContent}`
        )
        .replace(/allowPopups: allowPopups/, `allowPopups: ${allowPopups}`)
        .replace(/manager: "default"/, `manager: ${JSON.stringify(manager)}`)
        .replace(/flow: "auto"/, `flow: ${JSON.stringify(flow)}`)
        .replace(/snap: undefined/, `snap: ${snap ?? undefined}`)
        .replace(
          /spread: undefined/,
          `spread: ${spread ? JSON.stringify(spread) : undefined}`
        )
        .replace(/fullsize: undefined/, `fullsize: ${fullsize ?? undefined}`)
        .replace(
          /book\.locations\.generate\(1600\)/,
          `book.locations.generate(${charactersPerLocation})`
        );
    },
    []
  );
  return { injectWebViewVariables };
}
