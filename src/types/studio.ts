export type GeminiTtsModel =
  | 'gemini-3.8-flash-tts'
  | 'gemini-3.8-flash-lite-tts';

export type PrebuiltVoiceName =
  | 'Charon'
  | 'Fenrir'
  | 'Puck'
  | 'Kore'
  | 'Zephyr'
  | 'Aoede'
  | 'Orus'
  | 'Leda';

export type VoiceGender = 'Indian Male' | 'Indian Female' | 'Neutral';
export type VoiceAge = 'Young' | 'Adult' | 'Mature' | 'Elderly';

export type VoiceCharacter =
  | 'Deep'
  | 'Heavy'
  | 'Soft'
  | 'Husky'
  | 'Rough'
  | 'Warm'
  | 'Breathless'
  | 'Smooth'
  | 'Raspy'
  | 'Mature'
  | 'Cinematic';

export type VoiceAccent =
  | 'Natural Indian Hindi'
  | 'Standard Hindi Pronunciation'
  | 'North Indian Storytelling Hindi'
  | 'Mumbai Urban Hindi'
  | 'Hinglish Conversational';

export interface VoiceControlSettings {
  pitch: number; // -10 to +10 (0 = natural)
  pitchVariation: number; // 0 to 100
  vocalDepth: number; // 0 to 100
  speakingSpeed: number; // 0.6 to 1.4
  vocalTexture: number; // 0 to 100 (smooth to raspy/husky)
  warmth: number; // 0 to 100
  breathiness: number; // 0 to 100
  stability: number; // 0 to 100
  expressiveness: number; // 0 to 100
  pronunciationClarity: number; // 0 to 100
  pauseDuration: number; // 0 to 100 (ms multiplier / natural pause emphasis)
  breathingIntensity: number; // 0 to 100
  emotionalIntensity: number; // 0 to 100
  vocalEnergy: number; // 0 to 100
  whisperIntensity: number; // 0 to 100
}

export interface ModelSpecificSettings {
  preferredModel: GeminiTtsModel;
  preferredSpeakerVoice: PrebuiltVoiceName;
  useNativeVocalTags: boolean;
  customStyleOverride?: string;
}

export interface VoiceProfile {
  id: string;
  name: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
  // Universal settings (preserved untouched when switching models)
  gender: VoiceGender;
  age: VoiceAge;
  characters: VoiceCharacter[];
  accent: VoiceAccent;
  controls: VoiceControlSettings;
  voiceDesignPrompt: string;
  pronunciationInstructions: string;
  defaultEmotion: EmotionStyle;
  customPrompts: string;
  referenceAudioMeta?: {
    fileName: string;
    durationSeconds: number;
    consentConfirmed: boolean;
  };
  // Model-specific settings (kept separate from universal profile)
  modelSettings: Record<GeminiTtsModel, ModelSpecificSettings>;
  preferredModel: GeminiTtsModel;
}

export type EmotionCategory = 'Horror' | 'Positive' | 'Negative' | 'Other';

export type EmotionStyle =
  // Horror
  | 'Terrified'
  | 'Extremely frightened'
  | 'Paranormal suspense'
  | 'Creepy whisper'
  | 'Chilling narration'
  | 'Nervous'
  | 'Disturbed'
  | 'Shocked'
  | 'Panicked'
  // Positive
  | 'Happy'
  | 'Excited'
  | 'Joyful'
  | 'Enthusiastic'
  | 'Friendly'
  | 'Amused'
  // Negative
  | 'Sad'
  | 'Deeply emotional'
  | 'Crying'
  | 'Heartbroken'
  | 'Lonely'
  | 'Grief'
  // Other
  | 'Angry'
  | 'Furious'
  | 'Romantic'
  | 'Calm'
  | 'Serious'
  | 'Mysterious'
  | 'Curious'
  | 'Confident'
  | 'Documentary'
  | 'News broadcast'
  | 'Cinematic narration'
  | 'Neutral conversation';

export interface EmotionDirectionConfig {
  primaryEmotion: EmotionStyle;
  secondaryEmotion?: EmotionStyle | '';
  intensity: number; // 0 to 100
  whisper: boolean;
  breathingDirection: 'Natural' | 'Shallow nervous' | 'Heavy tense' | 'Held breath pause' | 'Trembling';
  customDirectorNote: string;
}

export interface SceneBlock {
  id: string;
  index: number;
  originalText: string;
  voiceProfileId: string;
  emotion: EmotionStyle;
  secondaryEmotion?: EmotionStyle | '';
  emotionIntensity: number; // 0 to 100
  speakingSpeed: number; // 0.6 to 1.4
  pitchPreference: number; // -10 to +10
  speakingStyle: string;
  pauseBeforeMs: number;
  pauseAfterMs: number;
  whisper: boolean;
  breathingDirection: 'Natural' | 'Shallow nervous' | 'Heavy tense' | 'Held breath pause' | 'Trembling';
  userLockedEmotion: boolean;
  audioAssetId?: string;
  status: 'idle' | 'generating' | 'ready' | 'error';
  errorMessage?: string;
}

export type CharacterRole =
  | 'Narrator'
  | 'Male Character'
  | 'Female Character'
  | 'Ghost'
  | 'Child Character'
  | 'Elderly Character';

export interface MultiSpeakerCastMember {
  role: CharacterRole;
  characterName: string;
  voiceProfileId: string;
}

export interface MultiSpeakerLine {
  id: string;
  role: CharacterRole;
  characterName: string;
  text: string;
  emotion: EmotionStyle;
  intensity: number;
  whisper: boolean;
  pauseAfterMs: number;
}

export interface Project {
  id: string;
  name: string;
  category: 'Horror Narration' | 'Emotional Story' | 'Podcast' | 'YouTube Script' | 'Multi-Speaker Drama';
  originalText: string;
  selectedVoiceProfileId: string;
  modelName: GeminiTtsModel;
  scenes: SceneBlock[];
  multiSpeakerCast: MultiSpeakerCastMember[];
  multiSpeakerLines: MultiSpeakerLine[];
  generatedAudioIds: string[];
  latestMergedAudioId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostProductionSettings {
  pitchSemitones: number; // -6 to +6
  playbackRate: number; // 0.75 to 1.5
  volumeDb: number; // -12 to +12
  bassGainDb: number; // -10 to +10
  midGainDb: number; // -10 to +10
  trebleGainDb: number; // -10 to +10
  noiseReduction: boolean;
  compressionAmount: number; // 0 to 100 (0 = off / preserve dynamics)
  loudnessNormalize: boolean;
  peakLimitDb: number; // -3 to -0.1
  trimSilence: boolean;
  insertLeadingSilenceMs: number;
  insertTrailingSilenceMs: number;
  fadeInMs: number;
  fadeOutMs: number;
  trimStartSec: number;
  trimEndSec: number; // 0 means full length
}

export interface AudioAsset {
  id: string;
  projectId: string;
  sceneId?: string;
  title: string;
  model: GeminiTtsModel;
  voiceProfileName: string;
  prebuiltVoice: PrebuiltVoiceName;
  mimeType: string;
  durationSeconds: number;
  sampleRate: number;
  byteLength: number;
  createdAt: string;
  isEditedCopy: boolean;
  sourceAssetId?: string;
  postProduction?: PostProductionSettings;
  audioData: ArrayBuffer;
}

export interface PronunciationEntry {
  id: string;
  word: string;
  phoneticHint: string;
  category: 'Name' | 'Place' | 'Difficult Word' | 'Number / Date' | 'Custom';
  notes: string;
}

export interface ApiConnectionState {
  connected: boolean;
  mode: 'owner-server-secret' | 'user-byok-session' | 'disconnected';
  serverSecretConfigured: boolean;
  staticHostMode?: boolean;
  maskedKey: string | null;
  activeModel: GeminiTtsModel;
  lastVerifiedAt: string | null;
  errorMessage: string | null;
}

export interface ApiUsageEntry {
  id: string;
  timestamp: string;
  endpoint: 'tts' | 'multi-speaker' | 'voice-director' | 'verify';
  model: string;
  status: 'success' | 'quota_error' | 'auth_error' | 'model_error' | 'error';
  estimatedDurationSec: number;
  actualDurationSec?: number;
  generationMs: number;
  errorDetail?: string;
}

export interface AppSettings {
  defaultModel: GeminiTtsModel;
  defaultVoiceProfileId: string;
  autoSaveEnabled: boolean;
  autoSaveIntervalSec: number;
  defaultExportFormat: 'wav' | 'mp3';
  mp3BitrateKbps: 128 | 192 | 320;
  defaultPauseBetweenParagraphsMs: number;
}

export type NavigationTab =
  | 'dashboard'
  | 'text-to-audio'
  | 'voice-studio'
  | 'voice-profiles'
  | 'emotion-director'
  | 'scene-editor'
  | 'multi-speaker'
  | 'audio-library'
  | 'api-settings'
  | 'app-settings';
