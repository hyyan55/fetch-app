import { Extractor } from './extractor';
import { DemoExtractor } from './demoExtractor';
// To switch to Android native extraction, import NativeExtractor instead:
// import { NativeExtractor } from './nativeExtractor';

/**
 * Single point of configuration for the active Extractor implementation.
 * The UI exclusively consumes `extractor` and never invokes DemoExtractor directly.
 */
export const extractor: Extractor = new DemoExtractor();
// Swap line above with:
// export const extractor: Extractor = new NativeExtractor();
