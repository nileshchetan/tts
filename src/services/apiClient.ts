import type { GeminiTtsModel, PrebuiltVoiceName } from '../types/studio';

// Session-only in-memory Bearer token for Mode B (BYOK).
// NEVER persisted in localStorage, sessionStorage, IndexedDB, cookies, or URLs.
let byokSessionToken: string | null = null;

export function setByokSessionToken(token: string | null) {
  byokSessionToken = token;
}

export function hasByokSessionToken(): boolean {
  return byokSessionToken !== null;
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

export interface AuthStatusResponse {
  connected: boolean;
  mode: 'owner-server-secret' | 'user-byok-session' | 'disconnected';
  serverSecretConfigured: boolean;
  maskedKey: string | null;
  supportedModels: GeminiTtsModel[];
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/status', {
    method: 'GET',
    headers: authHeaders(),
  });
  return handleJsonResponse<AuthStatusResponse>(res);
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
  const res = await fetch('/api/auth/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  });
  const data = await handleJsonResponse<ConnectKeyResponse>(res);
  setByokSessionToken(data.sessionToken);
  return data;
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
  const res = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJsonResponse<VerifyConnectionResponse>(res);
}

export async function disconnectByokSession(): Promise<{
  disconnected: boolean;
  serverSecretConfigured: boolean;
}> {
  const res = await fetch('/api/auth/disconnect', {
    method: 'POST',
    headers: authHeaders(),
  });
  setByokSessionToken(null);
  return handleJsonResponse(res);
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
  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return handleJsonResponse<TtsGenerateResponse>(res);
}

export async function requestDualSpeakerTts(params: {
  model: GeminiTtsModel;
  speakers: [
    { speaker: string; voiceName: PrebuiltVoiceName },
    { speaker: string; voiceName: PrebuiltVoiceName },
  ];
  turns: Array<{ speaker: string; text: string; styleInstruction: string }>;
}): Promise<TtsGenerateResponse> {
  const res = await fetch('/api/tts/multi-speaker', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return handleJsonResponse<TtsGenerateResponse>(res);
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
  const res = await fetch('/api/director/analyze', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ paragraphs }),
  });
  return handleJsonResponse(res);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
