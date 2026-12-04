import type {
  EmotionStyle,
  PronunciationEntry,
  SceneBlock,
} from '../types/studio';

export interface TextMetrics {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  paragraphs: number;
  sentences: number;
  estimatedDurationSec: number;
  devanagariRatio: number;
}

/**
 * Counts words accurately for both Devanagari Hindi and Latin/Hinglish text.
 */
export function countWords(text: string): number {
  const cleaned = text
    .replace(/[।॥,.;:!?()[\]{}"'“”‘’—–-]+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/**
 * Splits Hindi/English text into clean paragraphs without mutating wording.
 */
export function splitIntoParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Splits text into individual sentences, respecting Hindi purna viram (।),
 * double danda (॥), ellipses, question marks, and exclamation marks.
 */
export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const raw = normalized.split(/(?<=[।॥.!?])\s+|\n+/);
  return raw.map((s) => s.trim()).filter((s) => s.length > 0);
}

/**
 * Computes word/character counts, Devanagari script ratio, and realistic Hindi
 * horror storytelling duration estimate (~130 WPM baseline for atmospheric delivery).
 */
export function analyzeStoryMetrics(
  text: string,
  speakingSpeed = 1.0,
  extraPauseMs = 0
): TextMetrics {
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const words = countWords(text);
  const paragraphs = splitIntoParagraphs(text).length;
  const sentences = splitIntoSentences(text).length;

  const devanagariMatches = text.match(/[\u0900-\u097F]/g) ?? [];
  const devanagariRatio =
    charactersNoSpaces > 0 ? devanagariMatches.length / charactersNoSpaces : 0;

  const clampedSpeed = Math.max(0.5, Math.min(1.6, speakingSpeed || 1));
  const baseWordsPerMin = 130;
  const speechSeconds = (words / baseWordsPerMin) * 60 / clampedSpeed;
  const punctuationPauseSec = Math.max(0, paragraphs - 1) * 0.65;
  const estimatedDurationSec = Math.max(
    0,
    Math.round((speechSeconds + punctuationPauseSec + extraPauseMs / 1000) * 10) / 10
  );

  return {
    characters,
    charactersNoSpaces,
    words,
    paragraphs,
    sentences,
    estimatedDurationSec,
    devanagariRatio,
  };
}

/**
 * Splits a long paragraph or story segment into ordered chunks within the TTS
 * request limit (~1400 chars per call for optimal expressiveness and latency),
 * preferring Hindi/Latin sentence boundaries without altering original words.
 */
export function chunkTextForTts(text: string, maxChars = 1400): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const sentences = splitIntoSentences(trimmed);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      // Split overly long sentence on commas/spaces safely
      const words = sentence.split(/\s+/);
      let piece = '';
      for (const word of words) {
        if ((piece + ' ' + word).trim().length > maxChars) {
          if (piece) chunks.push(piece.trim());
          piece = word;
        } else {
          piece = piece ? `${piece} ${word}` : word;
        }
      }
      if (piece) chunks.push(piece.trim());
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxChars) {
      if (current) chunks.push(current.trim());
      current = sentence;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

/**
 * Builds pronunciation guidance notes from user's Hindi pronunciation dictionary
 * for terms that actually appear in the text—without modifying the original text!
 */
export function buildPronunciationGuidance(
  text: string,
  dictionary: PronunciationEntry[]
): string {
  if (!text || !dictionary.length) return '';
  const matched = dictionary.filter(
    (entry) => entry.word.trim().length > 0 && text.includes(entry.word.trim())
  );
  if (matched.length === 0) return '';
  const pairs = matched.map(
    (e) => `"${e.word}" pronounced as "${e.phoneticHint}"${e.notes ? ` (${e.notes})` : ''}`
  );
  return `Hindi pronunciation guidance: ${pairs.join('; ')}.`;
}

/**
 * Syncs paragraph text into ordered SceneBlocks while preserving user-locked
 * emotions and manually configured settings for matching paragraphs.
 */
export function syncParagraphsToScenes(
  text: string,
  existingScenes: SceneBlock[],
  defaultVoiceProfileId: string,
  defaultEmotion: EmotionStyle = 'Paranormal suspense'
): SceneBlock[] {
  const paragraphs = splitIntoParagraphs(text);
  return paragraphs.map((paragraph, index) => {
    const exactMatch = existingScenes.find(
      (s) => s.originalText.trim() === paragraph
    );
    const positionalMatch = existingScenes[index];
    const base = exactMatch ?? positionalMatch;

    if (base) {
      return {
        ...base,
        index,
        originalText: paragraph,
      };
    }

    return {
      id: `scene-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      index,
      originalText: paragraph,
      voiceProfileId: defaultVoiceProfileId,
      emotion: defaultEmotion,
      secondaryEmotion: '',
      emotionIntensity: 68,
      speakingSpeed: 0.94,
      pitchPreference: -1,
      speakingStyle: 'Intimate late-night Indian storytelling with measured pauses',
      pauseBeforeMs: index === 0 ? 150 : 450,
      pauseAfterMs: 650,
      whisper: false,
      breathingDirection: 'Natural',
      userLockedEmotion: false,
      status: 'idle',
    };
  });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
