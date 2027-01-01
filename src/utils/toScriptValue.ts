/**
 * Writes a value as a JavaScript literal that is safe inside a `<script>` tag.
 */
export function toScriptValue(value: unknown): string {
  if (value === undefined) return 'undefined';

  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
