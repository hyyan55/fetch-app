import { Extractor } from './extractor';
import { NativeExtractor } from './nativeExtractor';

/**
 * Single point of configuration for the active Extractor implementation.
 * FETCH ships with ONE engine: the native yt-dlp extractor. There is no
 * demo extractor anywhere in the app.
 */
export const extractor: Extractor = new NativeExtractor();
