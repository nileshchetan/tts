import type { GeminiTtsModel, PrebuiltVoiceName } from '../types/studio';
import { ensureValidWav } from '../utils/audioCodec';

const SUPPORTED_TTS_MODELS: GeminiTtsModel[] = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
];

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Session-only in-memory Bearer token for Mode B (BYOK) when backend is present.
// NEVER persisted in localStorage, sessionStorage, IndexedDB, cookies, or URLs.
let byokSessionToken: string | null = null;

// Session-only volatile memory key when hosted statically (e.g., GitHub Pages)
// where no Express /api/* backend exists. Cleared automatically on tab close/refresh.
let staticSessionApiKey: string | null = null;

// Cached backend availability detection ('unknown' until probed once via /api/health).
let backendAvailableCache: boolean | null = null;

export function setByokSessionToken(token: string | null) {
  byokSessionToken = token;
}

export function hasByokSessionToken(): boolean {
  return byokSessionToken !== null || staticSessionApiKey !== null;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (byokSessionToken) {
    headers['Authorization'] = `Bearer ${byokSessionToken}`;
  }
  return headers;
}

function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export class StudioApiError extends Error {
  code: string;
  httpStatus: number;
  retryable: boolean;

  constructor(message: string, code: string, httpStatus: number, retryable = false) {
    super(message);
    this.name = 'StudioApiError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new StudioApiError(
      data?.error || `Server returned HTTP ${res.status}`,
      data?.code || 'UPSTREAM_ERROR',
      res.status,
      Boolean(data?.retryable)
    );
  }
  return data as T;
}

/**
 * Probes whether the Express /api backend is available on this origin.
 * Returns true on AI Studio, Cloud Run, and local `tsx server.ts`.
 * Returns false on static hosts like GitHub Pages (which return 404 or HTML).
 */
async function isBackendAvailable(): Promise<boolean> {
  if (backendAvailableCache !== null) {
    return backendAvailableCache;
  }
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (data && data.ok === true) {
        backendAvailableCache = true;
        return true;
      }
    }
  } catch {
    // Network or static host with no backend
  }
  backendAvailableCache = false;
  return false;
}

function classifyDirectGeminiError(
  httpStatus: number,
  rawMessage: string,
  model?: string
): StudioApiError {
  const lower = rawMessage.toLowerCase();

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return new StudioApiError(
      'Gemini API key was rejected or lacks permission. Please verify your API key and try again.',
      'INVALID_API_KEY',
      401,
      false
    );
  }

  if (
    httpStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return new StudioApiError(
      'Gemini API quota or rate limit exceeded. Your story and project are safely preserved—wait briefly or review your Google AI API billing tier before retrying.',
      'QUOTA_EXCEEDED',
      429,
      true
    );
  }

  if (
    httpStatus === 404 ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('unsupported model')
  ) {
    return new StudioApiError(
      `Requested model "${model ?? 'selected model'}" is currently unavailable on this API key or region. No silent model switch was made—please select an available model in API Settings.`,
      'MODEL_UNAVAILABLE',
      404,
      false
    );
  }

  if (httpStatus === 400 || lower.includes('invalid_argument')) {
    return new StudioApiError(
      `Gemini API rejected the request parameters: ${rawMessage.slice(0, 260)}`,
      'BAD_REQUEST',
      400,
      false
    );
  }

  return new StudioApiError(
    `Gemini API request failed: ${rawMessage.slice(0, 260)}`,
    'UPSTREAM_ERROR',
    httpStatus || 502,
    true
  );
}

async function directGeminiFetch<T>(
  path: string,
  apiKey: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; model?: string } = {}
): Promise<T> {
  const method = options.method ?? 'POST';
  const headers: Record<string, string> = {
    'x-goog-api-key': apiKey,
  };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${GEMINI_API_BASE}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMessage =
      data?.error?.message ||
      data?.error?.status ||
      `HTTP ${res.status} from Gemini API`;
    throw classifyDirectGeminiError(res.status, String(rawMessage), options.model);
  }

  return data as T;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: {
          mimeType?: string;
          data?: string;
        };
      }>;
    };
  }>;
}

async function verifyDirectGeminiKey(
  apiKey: string
): Promise<{ verifiedModels: string[]; message: string }> {
  const checkedModels: string[] = [];
  try {
    const liteInfo = await directGeminiFetch<{ name?: string }>(
      '/models/gemini-3.8-flash-lite-tts',
      apiKey,
      { method: 'GET', model: 'gemini-3.8-flash-lite-tts' }
    );
    if (liteInfo?.name) {
      checkedModels.push('gemini-3.8-flash-lite-tts');
    }
    try {
      const flashInfo = await directGeminiFetch<{ name?: string }>(
        '/models/gemini-3.8-flash-tts',
        apiKey,
        { method: 'GET', model: 'gemini-3.8-flash-tts' }
      );
      if (flashInfo?.name) {
        checkedModels.push('gemini-3.8-flash-tts');
      }
    } catch {
      // Optional secondary lookup
    }
    return {
      verifiedModels:
        checkedModels.length > 0 ? checkedModels : [...SUPPORTED_TTS_MODELS],
      message: 'Connected to Google Gemini Speech API.',
    };
  } catch (primaryErr) {
    // Never mask auth/permission errors
    if (
      primaryErr instanceof StudioApiError &&
      primaryErr.code === 'INVALID_API_KEY'
    ) {
      throw primaryErr;
    }
    // Fallback check against models list if specific model metadata lookup returns 404
    try {
      const listed = await directGeminiFetch<{ models?: Array<{ name?: string }> }>(
        '/models?pageSize=5',
        apiKey,
        { method: 'GET' }
      );
      if (Array.isArray(listed?.models)) {
        return {
          verifiedModels: [...SUPPORTED_TTS_MODELS],
          message: 'Gemini API key verified successfully.',
        };
      }
    } catch {
      // Re-throw primary error
    }
    throw primaryErr;
  }
}

function getRequiredStaticApiKey(): string {
  if (!staticSessionApiKey) {
    throw new StudioApiError(
      'No active Gemini API key in this browser session. Please connect your API key first.',
      'UNAUTHORIZED',
      401,
      false
    );
  }
  return staticSessionApiKey;
}

export interface AuthStatusResponse {
  connected: boolean;
  mode: 'owner-server-secret' | 'user-byok-session' | 'disconnected';
  serverSecretConfigured: boolean;
  staticHostMode?: boolean;
  maskedKey: string | null;
  supportedModels: GeminiTtsModel[];
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/auth/status', {
      method: 'GET',
      headers: authHeaders(),
    });
    const data = await handleJsonResponse<AuthStatusResponse>(res);
    return { ...data, staticHostMode: false };
  }

  return {
    connected: Boolean(staticSessionApiKey),
    mode: staticSessionApiKey ? 'user-byok-session' : 'disconnected',
    serverSecretConfigured: false,
    staticHostMode: true,
    maskedKey: staticSessionApiKey ? maskApiKey(staticSessionApiKey) : null,
    supportedModels: [...SUPPORTED_TTS_MODELS],
  };
}

export interface ConnectKeyResponse {
  connected: boolean;
  mode: 'user-byok-session';
  sessionToken: string;
  maskedKey: string;
  verifiedModels: string[];
  message: string;
}

export async function connectByokApiKey(apiKey: string): Promise<ConnectKeyResponse> {
  const trimmed = apiKey.trim();
  if (!trimmed || trimmed.length < 10) {
    throw new StudioApiError(
      'Please enter a valid Gemini API key.',
      'INVALID_API_KEY',
      400,
      false
    );
  }

  if (await isBackendAvailable()) {
    const res = await fetch('/api/auth/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: trimmed }),
    });
    const data = await handleJsonResponse<ConnectKeyResponse>(res);
    setByokSessionToken(data.sessionToken);
    return data;
  }

  const verified = await verifyDirectGeminiKey(trimmed);
  staticSessionApiKey = trimmed;

  return {
    connected: true,
    mode: 'user-byok-session',
    sessionToken: 'static-volatile-session',
    maskedKey: maskApiKey(trimmed),
    verifiedModels: verified.verifiedModels,
    message: verified.message,
  };
}

export interface VerifyConnectionResponse {
  connected: boolean;
  mode: 'owner-server-secret' | 'user-byok-session';
  maskedKey: string;
  verifiedModels: string[];
  message: string;
  verifiedAt: string;
}

export async function verifyConnection(): Promise<VerifyConnectionResponse> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: authHeaders(),
    });
    return handleJsonResponse<VerifyConnectionResponse>(res);
  }

  const key = getRequiredStaticApiKey();
  const verified = await verifyDirectGeminiKey(key);
  return {
    connected: true,
    mode: 'user-byok-session',
    maskedKey: maskApiKey(key),
    verifiedModels: verified.verifiedModels,
    message: verified.message,
    verifiedAt: new Date().toISOString(),
  };
}

export async function disconnectByokSession(): Promise<{
  disconnected: boolean;
  serverSecretConfigured: boolean;
}> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/auth/disconnect', {
      method: 'POST',
      headers: authHeaders(),
    });
    setByokSessionToken(null);
    return handleJsonResponse(res);
  }

  staticSessionApiKey = null;
  setByokSessionToken(null);
  return {
    disconnected: true,
    serverSecretConfigured: false,
  };
}

export interface TtsGenerateResponse {
  audioBase64: string;
  mimeType: 'audio/wav';
  rawMimeType: string;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  byteLength: number;
  model: GeminiTtsModel;
  generationMs: number;
}

export async function requestSingleSpeakerTts(params: {
  model: GeminiTtsModel;
  text: string;
  styleInstruction: string;
  voiceName: PrebuiltVoiceName;
  requestId?: string;
}): Promise<TtsGenerateResponse> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/tts/generate', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(params),
    });
    return handleJsonResponse<TtsGenerateResponse>(res);
  }

  const apiKey = getRequiredStaticApiKey();
  const start = Date.now();
  const part: { text: string; speechMetadata?: { style: string } } = {
    text: params.text,
  };
  if (params.styleInstruction.trim()) {
    part.speechMetadata = { style: params.styleInstruction.trim() };
  }

  const data = await directGeminiFetch<GeminiCandidateResponse>(
    `/models/${encodeURIComponent(params.model)}:generateContent`,
    apiKey,
    {
      method: 'POST',
      model: params.model,
      body: {
        contents: [
          {
            role: 'user',
            parts: [part],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: params.voiceName,
              },
            },
          },
        },
      },
    }
  );

  const inlineData = data.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data
  )?.inlineData;

  if (!inlineData?.data) {
    throw new StudioApiError(
      `Model "${params.model}" returned no audio data. Check your text length or safety filters and try again.`,
      'UPSTREAM_ERROR',
      502,
      true
    );
  }

  const rawBytes = base64ToUint8(inlineData.data);
  const rawMimeType = inlineData.mimeType || 'audio/wav';
  const { wavBytes, info } = ensureValidWav(rawBytes, rawMimeType, 24000);

  return {
    audioBase64: uint8ToBase64(wavBytes),
    mimeType: 'audio/wav',
    rawMimeType,
    durationSeconds: Math.round(info.durationSeconds * 100) / 100,
    sampleRate: info.sampleRate,
    channels: info.channels,
    byteLength: wavBytes.byteLength,
    model: params.model,
    generationMs: Date.now() - start,
  };
}

export async function requestDualSpeakerTts(params: {
  model: GeminiTtsModel;
  speakers: [
    { speaker: string; voiceName: PrebuiltVoiceName },
    { speaker: string; voiceName: PrebuiltVoiceName },
  ];
  turns: Array<{ speaker: string; text: string; styleInstruction: string }>;
}): Promise<TtsGenerateResponse> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/tts/multi-speaker', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(params),
    });
    return handleJsonResponse<TtsGenerateResponse>(res);
  }

  const apiKey = getRequiredStaticApiKey();
  const start = Date.now();

  const parts = params.turns.map((turn) => ({
    text: `${turn.speaker}: ${turn.text}`,
    speechMetadata: {
      speaker: turn.speaker,
      style: turn.styleInstruction.trim() || 'Natural Indian Hindi dialogue',
    },
  }));

  const data = await directGeminiFetch<GeminiCandidateResponse>(
    `/models/${encodeURIComponent(params.model)}:generateContent`,
    apiKey,
    {
      method: 'POST',
      model: params.model,
      body: {
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: params.speakers.map((s) => ({
                speaker: s.speaker,
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: s.voiceName,
                  },
                },
              })),
            },
          },
        },
      },
    }
  );

  const inlineData = data.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data
  )?.inlineData;

  if (!inlineData?.data) {
    throw new StudioApiError(
      `Dual-speaker generation on "${params.model}" returned no audio data.`,
      'UPSTREAM_ERROR',
      502,
      true
    );
  }

  const rawBytes = base64ToUint8(inlineData.data);
  const rawMimeType = inlineData.mimeType || 'audio/wav';
  const { wavBytes, info } = ensureValidWav(rawBytes, rawMimeType, 24000);

  return {
    audioBase64: uint8ToBase64(wavBytes),
    mimeType: 'audio/wav',
    rawMimeType,
    durationSeconds: Math.round(info.durationSeconds * 100) / 100,
    sampleRate: info.sampleRate,
    channels: info.channels,
    byteLength: wavBytes.byteLength,
    model: params.model,
    generationMs: Date.now() - start,
  };
}

export interface DirectorSuggestion {
  index: number;
  emotion: string;
  secondaryEmotion: string;
  emotionIntensity: number;
  speakingSpeed: number;
  pitchPreference: number;
  whisper: boolean;
  breathingDirection: 'Natural' | 'Shallow nervous' | 'Heavy tense' | 'Held breath pause' | 'Trembling';
  speakingStyle: string;
  pauseBeforeMs: number;
  pauseAfterMs: number;
}

export async function requestDirectorAnalysis(
  paragraphs: string[]
): Promise<{ suggestions: DirectorSuggestion[] }> {
  if (await isBackendAvailable()) {
    const res = await fetch('/api/director/analyze', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ paragraphs }),
    });
    return handleJsonResponse(res);
  }

  const apiKey = getRequiredStaticApiKey();
  const numbered = paragraphs
    .map((p, idx) => `Paragraph ${idx + 1}: ${p}`)
    .join('\n\n');

  const data = await directGeminiFetch<GeminiCandidateResponse>(
    '/models/gemini-4-hydrogen:generateContent',
    apiKey,
    {
      method: 'POST',
      model: 'gemini-4-hydrogen',
      body: {
        systemInstruction: {
          parts: [
            {
              text: 'You are an acclaimed Indian audio-drama voice director specializing in Hindi horror and emotional storytelling. Never rewrite or alter the story text; only output structured vocal performance directions.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text:
                  `Analyze the following Hindi storytelling paragraphs for an Indian horror & emotional audio drama. ` +
                  `For each paragraph, recommend believable human performance direction—avoiding monotone narration or cartoonish exaggeration. ` +
                  `Choose primary emotion strictly from: Terrified, Extremely frightened, Paranormal suspense, Creepy whisper, Chilling narration, Nervous, Disturbed, Shocked, Panicked, Happy, Excited, Joyful, Enthusiastic, Friendly, Amused, Sad, Deeply emotional, Crying, Heartbroken, Lonely, Grief, Angry, Furious, Romantic, Calm, Serious, Mysterious, Curious, Confident, Documentary, News broadcast, Cinematic narration, Neutral conversation.\n\n` +
                  numbered,
              },
            ],
          },
        ],
        generationConfig: {
          thinkingConfig: { thinkingLevel: 'LOW' },
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                index: { type: 'INTEGER' },
                emotion: { type: 'STRING' },
                secondaryEmotion: { type: 'STRING' },
                emotionIntensity: { type: 'INTEGER' },
                speakingSpeed: { type: 'NUMBER' },
                pitchPreference: { type: 'INTEGER' },
                whisper: { type: 'BOOLEAN' },
                breathingDirection: { type: 'STRING' },
                speakingStyle: { type: 'STRING' },
                pauseBeforeMs: { type: 'INTEGER' },
                pauseAfterMs: { type: 'INTEGER' },
              },
              required: [
                'index',
                'emotion',
                'emotionIntensity',
                'speakingSpeed',
                'pitchPreference',
                'whisper',
                'breathingDirection',
                'speakingStyle',
              ],
            },
          },
        },
      },
    }
  );

  const rawText = (
    data.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string')?.text ??
    '[]'
  ).trim();

  const parsed = JSON.parse(rawText);
  return {
    suggestions: Array.isArray(parsed) ? (parsed as DirectorSuggestion[]) : [],
  };
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const bytes = base64ToUint8(base64);
  return bytes.buffer as ArrayBuffer;
}
