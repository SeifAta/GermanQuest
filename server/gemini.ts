import { GoogleGenAI } from '@google/genai';

const USER_AGENT_HEADERS = { 'User-Agent': 'aistudio-build' };

let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI coaching.'
    );
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
  }
  return sharedAi;
}

export function getAudioAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable speech features.'
    );
  }
  if (!sharedAudioAi) {
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
  }
  return sharedAudioAi;
}

export class GeminiConfigError extends Error {
  status = 503;
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

export function parseSafeJson<T>(raw: string | undefined, fallback?: T): T {
  if (!raw) {
    if (fallback !== undefined) return fallback;
    throw new Error('Empty JSON response from AI model.');
  }
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/([{\[][\s\S]*[}\]])/);
    if (match) {
      return JSON.parse(match[1]) as T;
    }
    if (fallback !== undefined) return fallback;
    throw new Error('Failed to parse structured JSON response from AI.');
  }
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  if (err instanceof GeminiConfigError) {
    return { status: 503, message: err.message };
  }
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : 'Unexpected AI service error.';
  if (status === 400 || msg.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      message: 'The Gemini request or API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 403 || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (status === 404) {
    return {
      status: 502,
      message: 'The requested AI speech/model endpoint returned not found.',
    };
  }
  return { status: 500, message: msg };
}
