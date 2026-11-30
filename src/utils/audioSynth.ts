/**
 * Generates a real playable WAV Blob URL in memory with warm acoustic harmonic notes
 * so the built-in HTML5 <audio> player plays genuine sound, supports seeking,
 * playbackRate (0.5x - 2x), repeat, shuffle, and background playback across screens.
 */
const wavCache = new Map<string, string>();

export function getPlayableAudioUrl(id: string, durationSeconds: number, seed = 1): string {
  const key = `${id}-${seed}`;
  const existing = wavCache.get(key);
  if (existing) return existing;

  // Cap synthesized audio buffer to max 45s for snappy memory usage while preserving smooth playback
  const safeDuration = Math.max(8, Math.min(45, Math.round(durationSeconds || 20)));
  const sampleRate = 11025;
  const numSamples = sampleRate * safeDuration;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Pentatonic / Maqam-inspired gentle plucked scale frequencies
  const scales = [
    [220.0, 246.94, 277.18, 329.63, 369.99, 440.0],
    [196.0, 220.0, 261.63, 293.66, 329.63, 392.0],
    [174.61, 207.65, 233.08, 261.63, 311.13, 349.23],
  ];
  const scale = scales[Math.abs(seed) % scales.length];
  const noteDuration = 0.75;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const noteIndex = Math.floor(t / noteDuration);
    const noteTime = t - noteIndex * noteDuration;
    const freq = scale[(noteIndex * 3 + seed) % scale.length];
    const bassFreq = scale[0] / 2;

    // Gentle pluck envelope
    const env = Math.exp(-noteTime * 3.8) * Math.min(1, noteTime * 35);
    const tone =
      0.55 * Math.sin(2 * Math.PI * freq * t) +
      0.22 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.12 * Math.sin(2 * Math.PI * bassFreq * t);

    // Subtle fade in/out at track edges
    const edgeFade = Math.min(1, t * 4, (safeDuration - t) * 4);
    const sample = Math.max(-1, Math.min(1, tone * env * edgeFade * 0.28));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  wavCache.set(key, url);
  return url;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatMb(mb: number): string {
  return `${mb.toFixed(1)} MB`;
}

export function formatArabicDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SD', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}
