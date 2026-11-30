import { Capacitor } from '@capacitor/core';

/**
 * Maps a media source string to something an <img>/<audio>/<video> element
 * can actually load:
 * - remote http(s) URLs pass through unchanged,
 * - absolute on-device file paths are converted via Capacitor.convertFileSrc,
 * - anything else (empty, content:// URIs the webview cannot read) becomes ''.
 */
export function toDisplaySrc(src: string | undefined | null): string {
  if (!src) return '';
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('capacitor://') ||
    src.startsWith('http://localhost')
  ) {
    return src;
  }
  if (src.startsWith('/')) {
    return Capacitor.convertFileSrc(src);
  }
  return '';
}
