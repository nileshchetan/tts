import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createByokSession,
  getByokCredential,
  getServerOwnerApiKey,
  isServerOwnerKeyConfigured,
  maskApiKey,
  resolveAuthForRequest,
  revokeByokSession,
} from './server/apiKeyManager.ts';
import {
  ALLOWED_TTS_MODELS,
  ALLOWED_VOICES,
  analyzeStoryEmotionTimeline,
  classifyGeminiError,
  generateDualSpeakerTts,
  generateSingleSpeakerTts,
  verifyGeminiApiKey,
} from './server/geminiService.ts';
import { encodeWavToMp3 } from './src/utils/audioCodec.ts';
import type { GeminiTtsModel, PrebuiltVoiceName } from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DIST_PATH = path.resolve(__dirname, 'dist');
const HAS_DIST = fs.existsSync(path.join(DIST_PATH, 'index.html'));
const IS_DEV_SCRIPT = process.env.npm_lifecycle_event === 'dev';
const IS_PROD =
  process.env.NODE_ENV === 'production' || (!IS_DEV_SCRIPT && HAS_DIST);

// Simple in-flight duplicate-generation guard + lightweight rate limiter
const activeGenerationKeys = new Set<string>();
const rateWindowMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(clientKey: string, maxPerMinute = 45): boolean {
  const now = Date.now();
  const entry = rateWindowMap.get(clientKey);
  if (!entry || now > entry.resetAt) {
    rateWindowMap.set(clientKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function startServer() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Basic security headers (never set X-Frame-Options to allow AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check for Cloud Run / container liveness probes
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, mode: IS_PROD ? 'production' : 'development' });
  });

  // =========================================================================
  // 1. AUTH & API KEY STATUS ROUTES (Mode A Owner Secret + Mode B Session BYOK)
  // =========================================================================

  app.get('/api/auth/status', (req, res) => {
    const serverSecretConfigured = isServerOwnerKeyConfigured();
    const byok = getByokCredential(req);

    if (byok) {
      return res.json({
        connected: true,
        mode: 'user-byok-session',
        serverSecretConfigured,
        maskedKey: byok.maskedKey,
        supportedModels: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'],
      });
    }

    if (serverSecretConfigured) {
      const ownerKey = getServerOwnerApiKey()!;
      return res.json({
        connected: true,
        mode: 'owner-server-secret',
        serverSecretConfigured: true,
        maskedKey: maskApiKey(ownerKey),
        supportedModels: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'],
      });
    }

    return res.json({
      connected: false,
      mode: 'disconnected',
      serverSecretConfigured: false,
      maskedKey: null,
      supportedModels: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'],
    });
  });

  // Connect with a user-provided BYOK key (kept strictly in server memory per session)
  app.post('/api/auth/connect', async (req, res) => {
    try {
      const { apiKey } = req.body ?? {};
      if (typeof apiKey !== 'string' || apiKey.trim().length < 15 || apiKey.trim().length > 200) {
        return res.status(400).json({
          error: 'Please enter a valid Gemini API key.',
          code: 'INVALID_API_KEY',
        });
      }

      const trimmedKey = apiKey.trim();
      const verification = await verifyGeminiApiKey(trimmedKey, false);
      const session = createByokSession(trimmedKey);

      return res.json({
        connected: true,
        mode: 'user-byok-session',
        sessionToken: session.sessionToken,
        maskedKey: session.maskedKey,
        verifiedModels: verification.verifiedModels,
        message: verification.message,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        code: classified.code,
      });
    }
  });

  // Verify the currently active connection (Mode A owner secret or Mode B session key)
  app.post('/api/auth/verify', async (req, res) => {
    const auth = resolveAuthForRequest(req);
    if (!auth) {
      return res.status(401).json({
        connected: false,
        error: 'No Gemini API key is connected. Please enter your Gemini API key.',
        code: 'INVALID_API_KEY',
      });
    }

    try {
      const result = await verifyGeminiApiKey(
        auth.apiKey,
        auth.mode === 'owner-server-secret'
      );
      return res.json({
        connected: true,
        mode: auth.mode,
        maskedKey: auth.maskedKey,
        verifiedModels: result.verifiedModels,
        message: result.message,
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({
        connected: false,
        error: classified.message,
        code: classified.code,
      });
    }
  });

  // Disconnect session-only BYOK key
  app.post('/api/auth/disconnect', (req, res) => {
    revokeByokSession(req);
    return res.json({
      disconnected: true,
      serverSecretConfigured: isServerOwnerKeyConfigured(),
    });
  });

  // =========================================================================
  // 2. GEMINI TTS GENERATION (SINGLE SPEAKER)
  // =========================================================================

  app.post('/api/tts/generate', async (req, res) => {
    const auth = resolveAuthForRequest(req);
    if (!auth) {
      return res.status(401).json({
        error: 'Gemini API is not connected. Please connect your API key first.',
        code: 'INVALID_API_KEY',
      });
    }

    const clientId = req.ip || auth.maskedKey;
    if (!checkRateLimit(clientId)) {
      return res.status(429).json({
        error: 'Too many generation requests in a short period. Please pause briefly and retry.',
        code: 'QUOTA_EXCEEDED',
      });
    }

    const { model, text, styleInstruction, voiceName, requestId } = req.body ?? {};

    if (!ALLOWED_TTS_MODELS.has(model)) {
      return res.status(400).json({
        error: `Unsupported TTS model "${String(model)}". Select gemini-3.8-flash-tts or gemini-3.8-flash-lite-tts.`,
        code: 'MODEL_UNAVAILABLE',
      });
    }

    if (typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json({
        error: 'Story text cannot be empty.',
        code: 'BAD_REQUEST',
      });
    }

    if (text.trim().length > 4500) {
      return res.status(400).json({
        error: 'Single TTS request exceeds 4,500 characters. Use segmented story generation for long chapters.',
        code: 'BAD_REQUEST',
      });
    }

    const resolvedVoice: PrebuiltVoiceName = ALLOWED_VOICES.has(voiceName)
      ? voiceName
      : 'Charon';

    const dedupeKey =
      typeof requestId === 'string' && requestId.length > 0
        ? `${clientId}:${requestId}`
        : null;

    if (dedupeKey && activeGenerationKeys.has(dedupeKey)) {
      return res.status(409).json({
        error: 'This generation request is already in progress.',
        code: 'DUPLICATE_REQUEST',
      });
    }

    if (dedupeKey) activeGenerationKeys.add(dedupeKey);

    try {
      const result = await generateSingleSpeakerTts({
        apiKey: auth.apiKey,
        isOwner: auth.mode === 'owner-server-secret',
        model: model as GeminiTtsModel,
        text: text.trim(),
        styleInstruction:
          typeof styleInstruction === 'string' ? styleInstruction.slice(0, 2500) : '',
        voiceName: resolvedVoice,
      });

      return res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err, model);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        code: classified.code,
        retryable: classified.retryable,
      });
    } finally {
      if (dedupeKey) activeGenerationKeys.delete(dedupeKey);
    }
  });

  // =========================================================================
  // 3. GEMINI TTS DUAL-SPEAKER GENERATION (NATIVE MULTI-SPEAKER)
  // =========================================================================

  app.post('/api/tts/multi-speaker', async (req, res) => {
    const auth = resolveAuthForRequest(req);
    if (!auth) {
      return res.status(401).json({
        error: 'Gemini API is not connected. Please connect your API key first.',
        code: 'INVALID_API_KEY',
      });
    }

    const { model, speakers, turns } = req.body ?? {};

    if (model !== 'gemini-3.8-flash-tts') {
      return res.status(400).json({
        error:
          'Native dual-speaker dialogue requires gemini-3.8-flash-tts. Switch to Flash TTS or use sequential character synthesis.',
        code: 'BAD_REQUEST',
      });
    }

    if (!Array.isArray(speakers) || speakers.length !== 2) {
      return res.status(400).json({
        error:
          'Native Gemini multiSpeakerVoiceConfig requires exactly 2 speakers. For 3+ characters, use sequential character synthesis.',
        code: 'BAD_REQUEST',
      });
    }

    if (!Array.isArray(turns) || turns.length === 0 || turns.length > 30) {
      return res.status(400).json({
        error: 'Provide between 1 and 30 dialogue turns for native dual-speaker generation.',
        code: 'BAD_REQUEST',
      });
    }

    const sanitizedSpeakers = speakers.map((s: { speaker?: string; voiceName?: PrebuiltVoiceName }) => ({
      speaker: String(s?.speaker || 'Speaker').trim().slice(0, 60),
      voiceName: ALLOWED_VOICES.has(s?.voiceName as PrebuiltVoiceName)
        ? (s.voiceName as PrebuiltVoiceName)
        : 'Charon',
    })) as [
      { speaker: string; voiceName: PrebuiltVoiceName },
      { speaker: string; voiceName: PrebuiltVoiceName },
    ];

    const sanitizedTurns = turns.map((t: { speaker?: string; text?: string; styleInstruction?: string }) => ({
      speaker: String(t?.speaker || sanitizedSpeakers[0].speaker).trim().slice(0, 60),
      text: String(t?.text || '').trim().slice(0, 1200),
      styleInstruction: String(t?.styleInstruction || '').trim().slice(0, 800),
    })).filter((t) => t.text.length > 0);

    if (sanitizedTurns.length === 0) {
      return res.status(400).json({
        error: 'Dialogue turns cannot be empty.',
        code: 'BAD_REQUEST',
      });
    }

    try {
      const result = await generateDualSpeakerTts({
        apiKey: auth.apiKey,
        isOwner: auth.mode === 'owner-server-secret',
        model: 'gemini-3.8-flash-tts',
        speakers: sanitizedSpeakers,
        turns: sanitizedTurns,
      });
      return res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err, model);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        code: classified.code,
        retryable: classified.retryable,
      });
    }
  });

  // =========================================================================
  // 4. VOICE DIRECTOR: AUTO-EMOTION TIMELINE SUGGESTIONS (gemini-4-hydrogen)
  // =========================================================================

  app.post('/api/director/analyze', async (req, res) => {
    const auth = resolveAuthForRequest(req);
    if (!auth) {
      return res.status(401).json({
        error: 'Gemini API is not connected.',
        code: 'INVALID_API_KEY',
      });
    }

    const { paragraphs } = req.body ?? {};
    if (!Array.isArray(paragraphs) || paragraphs.length === 0 || paragraphs.length > 40) {
      return res.status(400).json({
        error: 'Provide between 1 and 40 paragraphs for Voice Director analysis.',
        code: 'BAD_REQUEST',
      });
    }

    const cleanParagraphs = paragraphs.map((p) => String(p ?? '').trim().slice(0, 2000));

    try {
      const suggestions = await analyzeStoryEmotionTimeline({
        apiKey: auth.apiKey,
        isOwner: auth.mode === 'owner-server-secret',
        paragraphs: cleanParagraphs,
      });
      return res.json({ suggestions });
    } catch (err) {
      const classified = classifyGeminiError(err, 'gemini-4-hydrogen');
      return res.status(classified.httpStatus).json({
        error: classified.message,
        code: classified.code,
      });
    }
  });

  // =========================================================================
  // 5. SERVER-SIDE GENUINE MP3 CONVERSION ENDPOINT (Backup / Large Audio)
  // =========================================================================

  app.post('/api/audio/encode-mp3', (req, res) => {
    try {
      const { wavBase64, bitrateKbps } = req.body ?? {};
      if (typeof wavBase64 !== 'string' || wavBase64.length === 0) {
        return res.status(400).json({ error: 'Missing WAV audio data.' });
      }
      const allowedBitrate: 128 | 192 | 320 =
        bitrateKbps === 128 || bitrateKbps === 320 ? bitrateKbps : 192;
      const wavBytes = new Uint8Array(Buffer.from(wavBase64, 'base64'));
      const mp3Bytes = encodeWavToMp3(wavBytes, allowedBitrate);
      return res.json({
        mp3Base64: Buffer.from(mp3Bytes).toString('base64'),
        mimeType: 'audio/mpeg',
        byteLength: mp3Bytes.byteLength,
        bitrateKbps: allowedBitrate,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'MP3 encoding failed.',
      });
    }
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
  // =========================================================================

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_PATH));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_PATH, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `AI Hindi Horror Voice Studio running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'dev'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
