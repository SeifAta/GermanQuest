const audioCache = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;

export function stopActiveAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakGerman(
  text: string,
  options?: { slow?: boolean; voice?: string }
): Promise<{ source: 'gemini-tts' | 'browser-fallback'; error?: string }> {
  const trimmed = text.trim();
  if (!trimmed) return { source: 'gemini-tts' };

  stopActiveAudio();
  const cacheKey = `${options?.slow ? 'slow' : 'norm'}:${options?.voice || 'Kore'}:${trimmed}`;

  try {
    let base64Url = audioCache.get(cacheKey);
    if (!base64Url) {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          slow: Boolean(options?.slow),
          voice: options?.voice || 'Kore',
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'TTS request failed');
      }
      const data = await res.json();
      if (!data.audioBase64) throw new Error('Empty audio payload');
      base64Url = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      if (audioCache.size > 40) {
        const firstKey = audioCache.keys().next().value;
        if (firstKey) audioCache.delete(firstKey);
      }
      audioCache.set(cacheKey, base64Url);
    }

    const audio = new Audio(base64Url);
    activeAudio = audio;
    await audio.play();
    return { source: 'gemini-tts' };
  } catch (err) {
    // Graceful fallback to native German SpeechSynthesis if available
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = 'de-DE';
      utterance.rate = options?.slow ? 0.72 : 0.96;
      const voices = window.speechSynthesis.getVoices();
      const deVoice = voices.find((v) => v.lang.toLowerCase().startsWith('de'));
      if (deVoice) utterance.voice = deVoice;
      window.speechSynthesis.speak(utterance);
      return {
        source: 'browser-fallback',
        error: err instanceof Error ? err.message : 'TTS fallback used',
      };
    }
    throw err;
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return 'audio/webm';
}
