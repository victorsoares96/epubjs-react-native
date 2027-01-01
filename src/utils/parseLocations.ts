import type { ePubCfi } from '../types';

/**
 * `onLocationsReady` delivers the locations as a JSON string, so accept that
 * string back as well as an array. Returns `undefined` when there is nothing
 * usable, and the reader then generates the locations.
 */
export function parseLocations(
  locations?: ePubCfi[] | string
): ePubCfi[] | undefined {
  let parsed: unknown = locations;

  if (typeof locations === 'string') {
    try {
      parsed = JSON.parse(locations);
    } catch (error) {
      return undefined;
    }
  }

  return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
}
