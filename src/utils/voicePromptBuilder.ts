import type {
  EmotionCategory,
  EmotionDirectionConfig,
  EmotionStyle,
  GeminiTtsModel,
  PrebuiltVoiceName,
  PronunciationEntry,
  SceneBlock,
  VoiceAge,
  VoiceAccent,
  VoiceCharacter,
  VoiceControlSettings,
  VoiceGender,
  VoiceProfile,
} from '../types/studio';
import { buildPronunciationGuidance } from './storyParser';

export const EMOTION_CATALOG: Record<EmotionCategory, EmotionStyle[]> = {
  Horror: [
    'Terrified',
    'Extremely frightened',
    'Paranormal suspense',
    'Creepy whisper',
    'Chilling narration',
    'Nervous',
    'Disturbed',
    'Shocked',
    'Panicked',
  ],
  Positive: [
    'Happy',
    'Excited',
    'Joyful',
    'Enthusiastic',
    'Friendly',
    'Amused',
  ],
  Negative: [
    'Sad',
    'Deeply emotional',
    'Crying',
    'Heartbroken',
    'Lonely',
    'Grief',
  ],
  Other: [
    'Angry',
    'Furious',
    'Romantic',
    'Calm',
    'Serious',
    'Mysterious',
    'Curious',
    'Confident',
    'Documentary',
    'News broadcast',
    'Cinematic narration',
    'Neutral conversation',
  ],
};

export const PREBUILT_GEMINI_VOICES: Array<{
  name: PrebuiltVoiceName;
  genderHint: 'Male' | 'Female';
  tone: string;
  recommendedFor: string;
}> = [
  {
    name: 'Charon',
    genderHint: 'Male',
    tone: 'Deep, grounded, resonant',
    recommendedFor: 'Hindi horror narrator, nocturnal paranormal storytelling',
  },
  {
    name: 'Fenrir',
    genderHint: 'Male',
    tone: 'Gritty, dramatic, intense',
    recommendedFor: 'Shocking twists, terrified male protagonist, thriller',
  },
  {
    name: 'Puck',
    genderHint: 'Male',
    tone: 'Expressive, youthful, dynamic',
    recommendedFor: 'Podcast co-host, conversational stories, younger characters',
  },
  {
    name: 'Orus',
    genderHint: 'Male',
    tone: 'Mature, steady, authoritative',
    recommendedFor: 'Documentary, elderly narrator, investigative mystery',
  },
  {
    name: 'Kore',
    genderHint: 'Female',
    tone: 'Firm, expressive, emotionally rich',
    recommendedFor: 'Hindi female storyteller, emotional drama, suspense lead',
  },
  {
    name: 'Zephyr',
    genderHint: 'Female',
    tone: 'Soft, airy, intimate',
    recommendedFor: 'Creepy whisper, ghostly voice, tender emotional moments',
  },
  {
    name: 'Aoede',
    genderHint: 'Female',
    tone: 'Warm, lyrical, natural',
    recommendedFor: 'Audiobooks, romantic or nostalgic storytelling',
  },
  {
    name: 'Leda',
    genderHint: 'Female',
    tone: 'Clear, youthful, articulate',
    recommendedFor: 'Young female / child character, bright podcast narration',
  },
];

export const OFFICIAL_VOCAL_TAGS: Array<{
  tag: string;
  label: string;
  description: string;
  supportedOn: GeminiTtsModel[];
}> = [
  {
    tag: '<breath>',
    label: 'Audible Breath',
    description: 'Natural human inhale before a tense reveal',
    supportedOn: ['gemini-3.8-flash-tts'],
  },
  {
    tag: '<gasp>',
    label: 'Sudden Gasp',
    description: 'Sharp startled gasp for horror shock moments',
    supportedOn: ['gemini-3.8-flash-tts'],
  },
  {
    tag: '<laugh>',
    label: 'Vocal Laugh',
    description: 'Natural laugh or eerie chuckle depending on style prompt',
    supportedOn: ['gemini-3.8-flash-tts'],
  },
  {
    tag: '|mhm|',
    label: 'Backchannel mhm',
    description: 'Conversational listener acknowledgement in dual-speaker dialogue',
    supportedOn: ['gemini-3.8-flash-tts'],
  },
  {
    tag: '|yeah|',
    label: 'Backchannel yeah',
    description: 'Natural agreement interjection in podcast/dialogue mode',
    supportedOn: ['gemini-3.8-flash-tts'],
  },
];

/**
 * Translates structured Voice Studio parameters into a natural language
 * Voice Design instruction optimized for authentic Indian Hindi storytelling.
 */
export function generateVoiceDesignPrompt(params: {
  gender: VoiceGender;
  age: VoiceAge;
  characters: VoiceCharacter[];
  accent: VoiceAccent;
  controls: VoiceControlSettings;
  defaultEmotion: EmotionStyle;
}): string {
  const { gender, age, characters, accent, controls, defaultEmotion } = params;

  const characterList =
    characters.length > 0 ? characters.map((c) => c.toLowerCase()).join(', ') : 'natural, expressive';

  const pitchDesc =
    controls.pitch <= -4
      ? 'low-pitched, resonant'
      : controls.pitch <= -1
        ? 'slightly low-pitched'
        : controls.pitch >= 4
          ? 'elevated, lighter pitch'
          : controls.pitch >= 1
            ? 'slightly higher pitch'
            : 'natural mid-range pitch';

  const speedDesc =
    controls.speakingSpeed <= 0.85
      ? 'deliberately slow, atmospheric pacing'
      : controls.speakingSpeed <= 0.96
        ? 'measured, unhurried storytelling pace'
        : controls.speakingSpeed >= 1.15
          ? 'brisk, urgent delivery'
          : 'natural conversational pace';

  const depthDesc =
    controls.vocalDepth >= 70
      ? 'rich chest resonance and vocal weight'
      : controls.vocalDepth <= 35
        ? 'light, delicate vocal projection'
        : 'balanced vocal presence';

  const textureDesc =
    controls.vocalTexture >= 65
      ? 'textured, slightly husky timbre'
      : controls.vocalTexture <= 30
        ? 'clean, smooth vocal clarity'
        : 'organic natural grain';

  const breathDesc =
    controls.whisperIntensity >= 65
      ? 'intimate near-whisper volume with close-mic airiness'
      : controls.breathiness >= 60 || controls.breathingIntensity >= 65
        ? 'noticeable human breathing and subtle breathless pauses'
        : 'controlled, natural breathing';

  const expressDesc =
    controls.expressiveness >= 75
      ? 'highly expressive dynamic pitch contour that avoids monotone reading'
      : controls.expressiveness >= 45
        ? 'believable human emotional inflection with natural sentence endings'
        : 'steady, composed narrative restraint';

  const pauseDesc =
    controls.pauseDuration >= 65
      ? 'lingering suspenseful pauses around punctuation'
      : 'natural Hindi punctuation-aware phrasing';

  const accentLine =
    accent === 'Natural Indian Hindi'
      ? 'fluent Hindi with authentic natural Indian pronunciation, crisp retroflex consonants, and native Devanagari cadence'
      : accent === 'Standard Hindi Pronunciation'
        ? 'clear standard Shuddh Hindi pronunciation with precise diction and authentic Indian phrasing'
        : `${accent} delivery with authentic Indian Hindi pronunciation`;

  return (
    `Speak as a ${age.toLowerCase()} ${gender.toLowerCase()} storyteller with a ${characterList} voice. ` +
    `Maintain a ${pitchDesc} with ${depthDesc} and ${textureDesc}. ` +
    `Speak ${accentLine}. ` +
    `Use ${speedDesc}, ${breathDesc}, ${expressDesc}, and ${pauseDesc}. ` +
    `Default emotional tone: ${defaultEmotion.toLowerCase()} (emotional intensity ${controls.emotionalIntensity}/100, warmth ${controls.warmth}/100, vocal energy ${controls.vocalEnergy}/100). ` +
    `Perform the story like a real human narrator living the moment, never sounding robotic or mechanical.`
  );
}

/**
 * Maps emotion intensity (0-100) to human director adverbs.
 */
export function intensityToDescriptor(intensity: number): string {
  if (intensity >= 85) return 'extreme, gripping';
  if (intensity >= 65) return 'strong, vivid';
  if (intensity >= 40) return 'moderate, believable';
  if (intensity >= 20) return 'subtle, understated';
  return 'very faint, restrained';
}

/**
 * Generates a rich natural language performance direction combining a
 * VoiceProfile, EmotionDirectionConfig (or SceneBlock), and Hindi pronunciation notes.
 */
export function buildPerformanceStyleInstruction(options: {
  voiceProfile: VoiceProfile;
  emotionConfig: EmotionDirectionConfig;
  speakingSpeed?: number;
  pitchPreference?: number;
  sceneStyleNote?: string;
  pronunciationEntries?: PronunciationEntry[];
  storyText?: string;
  model: GeminiTtsModel;
}): string {
  const {
    voiceProfile,
    emotionConfig,
    speakingSpeed,
    pitchPreference,
    sceneStyleNote,
    pronunciationEntries = [],
    storyText = '',
    model,
  } = options;

  const parts: string[] = [];

  // 1. Voice persona base
  if (voiceProfile.voiceDesignPrompt.trim()) {
    parts.push(voiceProfile.voiceDesignPrompt.trim());
  }

  // 2. Emotion & blending
  const intensityLabel = intensityToDescriptor(emotionConfig.intensity);
  const emotionBlend = emotionConfig.secondaryEmotion
    ? `${emotionConfig.primaryEmotion} blended with ${emotionConfig.secondaryEmotion}`
    : emotionConfig.primaryEmotion;
  parts.push(
    `Emotional performance: ${intensityLabel} ${emotionBlend.toLowerCase()} (intensity ${emotionConfig.intensity}/100).`
  );

  // 3. Whisper & breathing
  if (emotionConfig.whisper) {
    parts.push(
      'Delivery volume: hush into an intimate, tense close-mic whisper with audible breathiness and hushed consonants.'
    );
  }
  if (emotionConfig.breathingDirection !== 'Natural') {
    parts.push(`Breathing direction: ${emotionConfig.breathingDirection.toLowerCase()} breathing between phrases.`);
  }

  // 4. Scene pacing & pitch override
  const effectiveSpeed = speakingSpeed ?? voiceProfile.controls.speakingSpeed;
  if (effectiveSpeed <= 0.85) {
    parts.push('Pacing: slow, suspenseful, letting silence linger after punctuation.');
  } else if (effectiveSpeed >= 1.15) {
    parts.push('Pacing: urgent, quickened cadence reflecting rising adrenaline.');
  }

  const effectivePitch = pitchPreference ?? voiceProfile.controls.pitch;
  if (effectivePitch <= -3) {
    parts.push('Pitch register: noticeably darker and lower.');
  } else if (effectivePitch >= 3) {
    parts.push('Pitch register: slightly lifted and lighter.');
  }

  // 5. Scene director note & model-specific style override
  if (sceneStyleNote?.trim()) {
    parts.push(`Scene direction: ${sceneStyleNote.trim()}.`);
  }
  if (emotionConfig.customDirectorNote?.trim()) {
    parts.push(emotionConfig.customDirectorNote.trim());
  }
  if (voiceProfile.customPrompts?.trim()) {
    parts.push(voiceProfile.customPrompts.trim());
  }

  const modelSpec = voiceProfile.modelSettings?.[model];
  if (modelSpec?.customStyleOverride?.trim()) {
    parts.push(modelSpec.customStyleOverride.trim());
  }

  // 6. Hindi pronunciation fidelity
  if (voiceProfile.pronunciationInstructions?.trim()) {
    parts.push(`Pronunciation: ${voiceProfile.pronunciationInstructions.trim()}.`);
  }
  const dictGuidance = buildPronunciationGuidance(storyText, pronunciationEntries);
  if (dictGuidance) {
    parts.push(dictGuidance);
  }

  parts.push(
    'Read the exact Hindi/Devanagari words verbatim without translating or adding extra words. Vary pitch and sentence endings naturally like an authentic Indian storyteller.'
  );

  return parts.join(' ');
}

/**
 * Prepares the text payload for the selected Gemini TTS model.
 * - Never changes or translates the user's original Hindi story words.
 * - Preserves official inline vocal tags (<breath>, <gasp>, <laugh>, |mhm|, |yeah|)
 *   only when running on `gemini-3.8-flash-tts`, and cleanly strips them on
 *   `gemini-3.8-flash-lite-tts` so unsupported tags are never spoken literally.
 */
export function prepareTextForModel(
  rawText: string,
  model: GeminiTtsModel
): string {
  const cleaned = rawText.trim();
  if (model === 'gemini-3.8-flash-tts') {
    return cleaned;
  }
  // On Lite model, remove Flash-only inline vocal burst / backchannel tags cleanly
  return cleaned
    .replace(/<(breath|gasp|laugh)>/gi, '')
    .replace(/\|(mhm|yeah)\|/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function sceneToEmotionConfig(scene: SceneBlock): EmotionDirectionConfig {
  return {
    primaryEmotion: scene.emotion,
    secondaryEmotion: scene.secondaryEmotion ?? '',
    intensity: scene.emotionIntensity,
    whisper: scene.whisper,
    breathingDirection: scene.breathingDirection,
    customDirectorNote: scene.speakingStyle,
  };
}
