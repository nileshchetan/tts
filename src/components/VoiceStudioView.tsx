import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import type {
  EmotionStyle,
  GeminiTtsModel,
  PrebuiltVoiceName,
  VoiceAccent,
  VoiceAge,
  VoiceCharacter,
  VoiceControlSettings,
  VoiceGender,
  VoiceProfile,
} from '../types/studio';
import {
  EMOTION_CATALOG,
  generateVoiceDesignPrompt,
  PREBUILT_GEMINI_VOICES,
} from '../utils/voicePromptBuilder';

interface VoiceStudioViewProps {
  activeModel: GeminiTtsModel;
  editingProfile: VoiceProfile | null;
  onSaveProfile: (profile: VoiceProfile) => Promise<void>;
  onPreviewVoice: (profile: VoiceProfile, sampleText: string) => Promise<void>;
  onClearEditing: () => void;
}

const GENDERS: VoiceGender[] = ['Indian Male', 'Indian Female', 'Neutral'];
const AGES: VoiceAge[] = ['Young', 'Adult', 'Mature', 'Elderly'];
const CHARACTERS: VoiceCharacter[] = [
  'Deep',
  'Heavy',
  'Soft',
  'Husky',
  'Rough',
  'Warm',
  'Breathless',
  'Smooth',
  'Raspy',
  'Mature',
  'Cinematic',
];
const ACCENTS: VoiceAccent[] = [
  'Natural Indian Hindi',
  'Standard Hindi Pronunciation',
  'North Indian Storytelling Hindi',
  'Mumbai Urban Hindi',
  'Hinglish Conversational',
];

const DEFAULT_CONTROLS: VoiceControlSettings = {
  pitch: -2,
  pitchVariation: 68,
  vocalDepth: 80,
  speakingSpeed: 0.92,
  vocalTexture: 65,
  warmth: 58,
  breathiness: 54,
  stability: 66,
  expressiveness: 85,
  pronunciationClarity: 94,
  pauseDuration: 72,
  breathingIntensity: 62,
  emotionalIntensity: 80,
  vocalEnergy: 56,
  whisperIntensity: 30,
};

const CONTROL_FIELDS: Array<{
  key: keyof VoiceControlSettings;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}> = [
  { key: 'pitch', label: '1. Pitch', min: -10, max: 10, step: 1 },
  { key: 'pitchVariation', label: '2. Pitch Variation', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'vocalDepth', label: '3. Vocal Depth', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'speakingSpeed', label: '4. Speaking Speed', min: 0.6, max: 1.4, step: 0.02, unit: 'x' },
  { key: 'vocalTexture', label: '5. Vocal Texture', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'warmth', label: '6. Warmth', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'breathiness', label: '7. Breathiness', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'stability', label: '8. Stability', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'expressiveness', label: '9. Expressiveness', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'pronunciationClarity', label: '10. Pronunciation Clarity', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'pauseDuration', label: '11. Pause Duration', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'breathingIntensity', label: '12. Breathing Intensity', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'emotionalIntensity', label: '13. Emotional Intensity', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'vocalEnergy', label: '14. Vocal Energy', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'whisperIntensity', label: '15. Whisper Intensity', min: 0, max: 100, step: 1, unit: '%' },
];

export const VoiceStudioView: React.FC<VoiceStudioViewProps> = ({
  activeModel,
  editingProfile,
  onSaveProfile,
  onPreviewVoice,
  onClearEditing,
}) => {
  const [name, setName] = useState(editingProfile?.name ?? '');
  const [gender, setGender] = useState<VoiceGender>(editingProfile?.gender ?? 'Indian Male');
  const [age, setAge] = useState<VoiceAge>(editingProfile?.age ?? 'Mature');
  const [characters, setCharacters] = useState<VoiceCharacter[]>(
    editingProfile?.characters ?? ['Deep', 'Husky', 'Cinematic']
  );
  const [accent, setAccent] = useState<VoiceAccent>(
    editingProfile?.accent ?? 'Natural Indian Hindi'
  );
  const [defaultEmotion, setDefaultEmotion] = useState<EmotionStyle>(
    editingProfile?.defaultEmotion ?? 'Paranormal suspense'
  );
  const [controls, setControls] = useState<VoiceControlSettings>(
    editingProfile?.controls ?? DEFAULT_CONTROLS
  );
  const [flashVoice, setFlashVoice] = useState<PrebuiltVoiceName>(
    editingProfile?.modelSettings['gemini-3.8-flash-tts']?.preferredSpeakerVoice ?? 'Charon'
  );
  const [liteVoice, setLiteVoice] = useState<PrebuiltVoiceName>(
    editingProfile?.modelSettings['gemini-3.8-flash-lite-tts']?.preferredSpeakerVoice ?? 'Charon'
  );
  const [pronunciationInstructions, setPronunciationInstructions] = useState(
    editingProfile?.pronunciationInstructions ??
      'Natural Indian Hindi pronunciation with crisp retroflex consonants and organic storytelling pauses'
  );
  const [customPrompts, setCustomPrompts] = useState(editingProfile?.customPrompts ?? '');
  const [manualDesignPrompt, setManualDesignPrompt] = useState<string | null>(
    editingProfile ? editingProfile.voiceDesignPrompt : null
  );
  const [sampleText, setSampleText] = useState(
    'अमावस्या की उस रात हवेली का दरवाज़ा अपने आप खुल गया... और भीतर से किसी के धीमे कदमों की आवाज़ आई।'
  );

  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const generatedPrompt = useMemo(
    () =>
      generateVoiceDesignPrompt({
        gender,
        age,
        characters,
        accent,
        controls,
        defaultEmotion,
      }),
    [gender, age, characters, accent, controls, defaultEmotion]
  );

  const effectivePrompt = manualDesignPrompt ?? generatedPrompt;

  const toggleCharacter = (ch: VoiceCharacter) => {
    setCharacters((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  };

  const buildDraftProfile = (): VoiceProfile => {
    const now = new Date().toISOString();
    return {
      id: editingProfile?.id ?? `vp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || `${age} ${gender} Narrator`,
      isFavorite: editingProfile?.isFavorite ?? false,
      createdAt: editingProfile?.createdAt ?? now,
      updatedAt: now,
      gender,
      age,
      characters,
      accent,
      controls,
      voiceDesignPrompt: effectivePrompt,
      pronunciationInstructions,
      defaultEmotion,
      customPrompts,
      preferredModel: activeModel,
      modelSettings: {
        'gemini-3.8-flash-tts': {
          preferredModel: 'gemini-3.8-flash-tts',
          preferredSpeakerVoice: flashVoice,
          useNativeVocalTags: true,
        },
        'gemini-3.8-flash-lite-tts': {
          preferredModel: 'gemini-3.8-flash-lite-tts',
          preferredSpeakerVoice: liteVoice,
          useNativeVocalTags: false,
        },
      },
    };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!name.trim()) {
      setFeedback({ type: 'err', text: 'Please enter a voice profile name before saving.' });
      return;
    }
    setSaving(true);
    try {
      const profile = buildDraftProfile();
      await onSaveProfile(profile);
      setFeedback({
        type: 'ok',
        text: `Voice profile "${profile.name}" saved permanently to IndexedDB.`,
      });
      if (!editingProfile) {
        setName('');
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save voice profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    setFeedback(null);
    setPreviewing(true);
    try {
      const draft = buildDraftProfile();
      await onPreviewVoice(draft, sampleText);
      setFeedback({
        type: 'ok',
        text: `Preview generated using ${activeModel} (${draft.modelSettings[activeModel].preferredSpeakerVoice}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Voice preview failed.',
      });
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            {editingProfile ? `Edit Voice: ${editingProfile.name}` : 'Advanced Indian Voice Studio'}
          </h1>
          <p className="text-sm text-[#A39EB8]">
            Design reusable Indian Hindi narrator profiles with 15 vocal controls and model-safe
            settings.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {editingProfile && (
            <button
              type="button"
              onClick={onClearEditing}
              className="rounded-lg border border-white/[0.1] bg-[#1A1726] px-3.5 py-2 text-xs font-medium text-[#C8C3DA] hover:text-white"
            >
              Create New Instead
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{editingProfile ? 'Update Voice Profile' : 'Save Voice Profile'}</span>
          </button>
        </div>
      </div>

      {/* Honest Gemini Capability Note */}
      <div className="rounded-xl border border-white/[0.08] bg-[#161322] px-4 py-3 text-xs text-[#B7B2CC] flex items-start gap-2.5">
        <Info className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
        <p>
          Gemini 3.8 TTS combines your selected official prebuilt speaker voice with rich natural
          language Voice Design &amp; `speechMetadata.style` direction. Universal voice traits stay
          intact if you later switch between <span className="font-mono text-white">gemini-3.8-flash-tts</span> and{' '}
          <span className="font-mono text-white">gemini-3.8-flash-lite-tts</span>.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
            feedback.type === 'err'
              ? 'border-red-500/30 bg-red-950/35 text-red-200'
              : 'border-emerald-500/30 bg-emerald-950/35 text-emerald-200'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Persona Identity & 15 Vocal Sliders (7 cols) */}
        <div className="xl:col-span-7 space-y-6">
          {/* Identity & Base Persona */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-5">
            <h2 className="font-display text-base font-semibold text-white">
              Narrator Identity &amp; Persona
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="voice-profile-name" className="text-xs font-medium text-[#C8C3DA]">
                  Profile Name
                </label>
                <input
                  id="voice-profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Kabir — Midnight Bhangarh Storyteller"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#5F5977] focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="voice-gender" className="text-xs font-medium text-[#C8C3DA]">
                  Gender
                </label>
                <select
                  id="voice-gender"
                  value={gender}
                  onChange={(e) => {
                    const g = e.target.value as VoiceGender;
                    setGender(g);
                    if (g === 'Indian Female' && (flashVoice === 'Charon' || flashVoice === 'Fenrir')) {
                      setFlashVoice('Kore');
                      setLiteVoice('Kore');
                    } else if (g === 'Indian Male' && (flashVoice === 'Kore' || flashVoice === 'Zephyr')) {
                      setFlashVoice('Charon');
                      setLiteVoice('Charon');
                    }
                  }}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="voice-age" className="text-xs font-medium text-[#C8C3DA]">
                  Voice Age
                </label>
                <select
                  id="voice-age"
                  value={age}
                  onChange={(e) => setAge(e.target.value as VoiceAge)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {AGES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="voice-accent" className="text-xs font-medium text-[#C8C3DA]">
                  Hindi Accent &amp; Diction
                </label>
                <select
                  id="voice-accent"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value as VoiceAccent)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {ACCENTS.map((ac) => (
                    <option key={ac} value={ac}>
                      {ac}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="voice-default-emotion" className="text-xs font-medium text-[#C8C3DA]">
                  Default Emotional Baseline
                </label>
                <select
                  id="voice-default-emotion"
                  value={defaultEmotion}
                  onChange={(e) => setDefaultEmotion(e.target.value as EmotionStyle)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {Object.entries(EMOTION_CATALOG).map(([cat, list]) => (
                    <optgroup key={cat} label={cat}>
                      {list.map((emo) => (
                        <option key={emo} value={emo}>
                          {emo}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            {/* Voice Character toggles */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#C8C3DA]">Voice Character</p>
              <div className="flex flex-wrap gap-2">
                {CHARACTERS.map((ch) => {
                  const selected = characters.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleCharacter(ch)}
                      aria-pressed={selected}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#1A1726] text-[#B2ACC7] border border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 15 Vocal Settings */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                15-Parameter Vocal Shaping
              </h2>
              <button
                type="button"
                onClick={() => {
                  setControls(DEFAULT_CONTROLS);
                  setManualDesignPrompt(null);
                }}
                className="inline-flex items-center gap-1 text-xs text-[#A39EB8] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Sliders</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-4">
              {CONTROL_FIELDS.map((field) => {
                const value = controls[field.key];
                return (
                  <div key={field.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor={`ctrl-${field.key}`} className="text-[#C8C3DA]">
                        {field.label}
                      </label>
                      <span className="font-mono tabular-nums text-violet-300">
                        {field.key === 'speakingSpeed'
                          ? `${value.toFixed(2)}x`
                          : field.key === 'pitch'
                            ? `${value > 0 ? '+' : ''}${value}`
                            : `${value}${field.unit ?? ''}`}
                      </span>
                    </div>
                    <input
                      id={`ctrl-${field.key}`}
                      type="range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={value}
                      onChange={(e) => {
                        setControls((prev) => ({
                          ...prev,
                          [field.key]: Number(e.target.value),
                        }));
                      }}
                      className="w-full"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right: Model Speaker Mapping, Generated Voice Design Prompt & Live Preview (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          {/* Model-Specific Prebuilt Voice Mapping */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Model-Specific Prebuilt Speakers
            </h2>
            <p className="text-xs text-[#8E88A6]">
              Kept separate from your universal profile so switching models never overwrites your
              voice design.
            </p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="flash-voice-select" className="text-xs font-medium text-[#C8C3DA]">
                  gemini-3.8-flash-tts Base Speaker
                </label>
                <select
                  id="flash-voice-select"
                  value={flashVoice}
                  onChange={(e) => setFlashVoice(e.target.value as PrebuiltVoiceName)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  {PREBUILT_GEMINI_VOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.genderHint}) — {v.tone}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lite-voice-select" className="text-xs font-medium text-[#C8C3DA]">
                  gemini-3.8-flash-lite-tts Base Speaker
                </label>
                <select
                  id="lite-voice-select"
                  value={liteVoice}
                  onChange={(e) => setLiteVoice(e.target.value as PrebuiltVoiceName)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  {PREBUILT_GEMINI_VOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.genderHint}) — {v.tone}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Editable Voice Design Prompt */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="voice-design-prompt"
                className="font-display text-base font-semibold text-white"
              >
                Voice Design Instruction
              </label>
              {manualDesignPrompt !== null && (
                <button
                  type="button"
                  onClick={() => setManualDesignPrompt(null)}
                  className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Auto-sync from sliders</span>
                </button>
              )}
            </div>

            <textarea
              id="voice-design-prompt"
              rows={5}
              value={effectivePrompt}
              onChange={(e) => setManualDesignPrompt(e.target.value)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] p-3 text-xs leading-relaxed text-[#E5E2F0] focus:border-violet-500 focus:outline-none"
            />

            <div className="space-y-1.5">
              <label htmlFor="voice-pron-instr" className="text-xs font-medium text-[#C8C3DA]">
                Hindi Pronunciation Instructions
              </label>
              <input
                id="voice-pron-instr"
                type="text"
                value={pronunciationInstructions}
                onChange={(e) => setPronunciationInstructions(e.target.value)}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="voice-custom-note" className="text-xs font-medium text-[#C8C3DA]">
                Extra Storyteller Persona Note (optional)
              </label>
              <input
                id="voice-custom-note"
                type="text"
                value={customPrompts}
                onChange={(e) => setCustomPrompts(e.target.value)}
                placeholder="e.g., Speak like an intimate campfire horror narrator..."
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white placeholder:text-[#5F5977] focus:border-violet-500 focus:outline-none"
              />
            </div>
          </section>

          {/* Live Gemini TTS Audition */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Audition Voice on Hindi Line
            </h2>
            <textarea
              aria-label="Hindi audition sample line"
              rows={3}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              className="hindi-prose w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] p-3 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={previewing || !sampleText.trim()}
              onClick={handlePreview}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-violet-500/40 bg-violet-600/20 px-4 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-600 hover:text-white disabled:opacity-50 transition-colors"
            >
              {previewing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>
                {previewing ? 'Synthesizing Preview via Gemini...' : 'Preview Voice with Gemini TTS'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </form>
  );
};
