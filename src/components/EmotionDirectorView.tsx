import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Flame, Loader2, Play } from 'lucide-react';
import type {
  EmotionCategory,
  EmotionDirectionConfig,
  EmotionStyle,
  GeminiTtsModel,
  PronunciationEntry,
  VoiceProfile,
} from '../types/studio';
import {
  buildPerformanceStyleInstruction,
  EMOTION_CATALOG,
  intensityToDescriptor,
  OFFICIAL_VOCAL_TAGS,
} from '../utils/voicePromptBuilder';

interface EmotionDirectorViewProps {
  voiceProfiles: VoiceProfile[];
  defaultVoiceProfileId: string;
  activeModel: GeminiTtsModel;
  pronunciationDict: PronunciationEntry[];
  onAuditionEmotion: (params: {
    voiceProfile: VoiceProfile;
    emotionConfig: EmotionDirectionConfig;
    text: string;
  }) => Promise<void>;
  onApplyToAllUnlockedScenes: (emotionConfig: EmotionDirectionConfig) => void;
}

const PRESET_BLENDS: Array<{
  label: string;
  primary: EmotionStyle;
  secondary: EmotionStyle;
  intensity: number;
  whisper: boolean;
  breathing: EmotionDirectionConfig['breathingDirection'];
  sampleHindi: string;
}> = [
  {
    label: 'Fear + Whisper',
    primary: 'Terrified',
    secondary: 'Creepy whisper',
    intensity: 88,
    whisper: true,
    breathing: 'Held breath pause',
    sampleHindi: 'चुप रहो... <breath> वो दरवाज़े के ठीक बाहर खड़ा है, अपनी साँसें भी धीमी रखो।',
  },
  {
    label: 'Suspense + Mystery',
    primary: 'Paranormal suspense',
    secondary: 'Mysterious',
    intensity: 76,
    whisper: false,
    breathing: 'Shallow nervous',
    sampleHindi: 'उस बंद तहख़ाने से हर अमावस्या की रात किसी पुराने घुँघरू की आवाज़ आती थी।',
  },
  {
    label: 'Shock + Panic',
    primary: 'Shocked',
    secondary: 'Panicked',
    intensity: 94,
    whisper: false,
    breathing: 'Heavy tense',
    sampleHindi: '<gasp> अरे नहीं! आईने में जो चेहरा खड़ा है... वो मेरा नहीं है!',
  },
  {
    label: 'Sadness + Crying',
    primary: 'Deeply emotional',
    secondary: 'Crying',
    intensity: 84,
    whisper: false,
    breathing: 'Trembling',
    sampleHindi: '<breath> माँ, तुमने वादा किया था कि तुम कभी इस घर को छोड़कर नहीं जाओगी।',
  },
  {
    label: 'Happiness + Excitement',
    primary: 'Happy',
    secondary: 'Excited',
    intensity: 80,
    whisper: false,
    breathing: 'Natural',
    sampleHindi: '<laugh> वाह! आख़िरकार हम उस पुराने रहस्य को सुलझाने में कामयाब हो ही गए!',
  },
];

export const EmotionDirectorView: React.FC<EmotionDirectorViewProps> = ({
  voiceProfiles,
  defaultVoiceProfileId,
  activeModel,
  pronunciationDict,
  onAuditionEmotion,
  onApplyToAllUnlockedScenes,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<EmotionCategory>('Horror');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(defaultVoiceProfileId);
  const [config, setConfig] = useState<EmotionDirectionConfig>({
    primaryEmotion: 'Paranormal suspense',
    secondaryEmotion: 'Creepy whisper',
    intensity: 82,
    whisper: false,
    breathingDirection: 'Shallow nervous',
    customDirectorNote:
      'Begin steadily, pause subtly before the Hindi reveal, and let genuine human dread color the final words.',
  });
  const [auditionText, setAuditionText] = useState(
    '<breath> उस पुराने कमरे का दरवाज़ा अपने आप बंद हो गया... और अँधेरे में किसी ने धीरे से मेरा नाम पुकारा।'
  );
  const [auditioning, setAuditioning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedVoice = useMemo(
    () => voiceProfiles.find((v) => v.id === selectedVoiceId) ?? voiceProfiles[0],
    [voiceProfiles, selectedVoiceId]
  );

  const compiledDirection = useMemo(() => {
    if (!selectedVoice) return '';
    return buildPerformanceStyleInstruction({
      voiceProfile: selectedVoice,
      emotionConfig: config,
      pronunciationEntries: pronunciationDict,
      storyText: auditionText,
      model: activeModel,
    });
  }, [selectedVoice, config, pronunciationDict, auditionText, activeModel]);

  const handleAudition = async () => {
    if (!selectedVoice) return;
    setFeedback(null);
    setAuditioning(true);
    try {
      await onAuditionEmotion({
        voiceProfile: selectedVoice,
        emotionConfig: config,
        text: auditionText,
      });
      setFeedback({
        type: 'ok',
        text: 'Emotional direction audition generated and loaded into the audio player.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Audition generation failed.',
      });
    } finally {
      setAuditioning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Emotion Director
          </h1>
          <p className="text-sm text-[#A39EB8]">
            Blend horror, emotional, and documentary delivery styles with intensity, breathing, and
            supported Gemini vocal bursts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onApplyToAllUnlockedScenes(config);
            setFeedback({
              type: 'ok',
              text: 'Applied this emotion direction to unlocked scenes in your active story project.',
            });
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-600/20 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600 hover:text-white transition-colors whitespace-nowrap"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>Apply to Active Story Scenes</span>
        </button>
      </div>

      {/* Quick Emotion Blend Presets */}
      <section className="space-y-2.5">
        <p className="text-xs font-medium text-[#8E88A6]">Signature Storytelling Blends</p>
        <div className="flex flex-wrap gap-2">
          {PRESET_BLENDS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setConfig((prev) => ({
                  ...prev,
                  primaryEmotion: preset.primary,
                  secondaryEmotion: preset.secondary,
                  intensity: preset.intensity,
                  whisper: preset.whisper,
                  breathingDirection: preset.breathing,
                }));
                setAuditionText(preset.sampleHindi);
              }}
              className="rounded-lg border border-white/[0.1] bg-[#161322] px-3.5 py-2 text-xs font-medium text-[#E5E2F0] hover:border-violet-500/50 hover:bg-[#1E1A2E] transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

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
        {/* Left: Emotion Palette & Blending Controls (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-5">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D0B14] border border-white/[0.06] w-fit">
            {(['Horror', 'Positive', 'Negative', 'Other'] as EmotionCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  selectedCategory === cat
                    ? 'bg-violet-600 text-white'
                    : 'text-[#A39EB8] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Primary Emotion Grid */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#C8C3DA]">
              Primary Emotion ({selectedCategory})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EMOTION_CATALOG[selectedCategory].map((emo) => {
                const active = config.primaryEmotion === emo;
                return (
                  <button
                    key={emo}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        primaryEmotion: emo,
                        whisper: emo === 'Creepy whisper' ? true : prev.whisper,
                      }))
                    }
                    className={`rounded-lg px-3 py-2.5 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#1A1726] text-[#C8C3DA] border border-white/[0.06] hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {emo}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Secondary Emotion Blending + Intensity + Breathing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.08]">
            <div className="space-y-1.5">
              <label htmlFor="blend-secondary" className="text-xs font-medium text-[#C8C3DA]">
                Secondary Emotion Blend (Optional)
              </label>
              <select
                id="blend-secondary"
                value={config.secondaryEmotion ?? ''}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    secondaryEmotion: e.target.value as EmotionStyle | '',
                  }))
                }
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="">None (Single Emotion)</option>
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

            <div className="space-y-1.5">
              <label htmlFor="breathing-dir" className="text-xs font-medium text-[#C8C3DA]">
                Breathing Direction
              </label>
              <select
                id="breathing-dir"
                value={config.breathingDirection}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    breathingDirection: e.target
                      .value as EmotionDirectionConfig['breathingDirection'],
                  }))
                }
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Natural">Natural</option>
                <option value="Shallow nervous">Shallow nervous</option>
                <option value="Heavy tense">Heavy tense</option>
                <option value="Held breath pause">Held breath pause</option>
                <option value="Trembling">Trembling</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="emotion-intensity-slider" className="text-[#C8C3DA] font-medium">
                  Emotion Intensity (Subtle → Extreme)
                </label>
                <span className="font-mono tabular-nums text-violet-300">
                  {config.intensity}% · {intensityToDescriptor(config.intensity)}
                </span>
              </div>
              <input
                id="emotion-intensity-slider"
                type="range"
                min={10}
                max={100}
                value={config.intensity}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, intensity: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0D0B14] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-white">Low-Volume Whisper Mode</p>
                <p className="text-[11px] text-[#8E88A6]">
                  Hushes delivery into a tense close-mic whisper for eerie reveals
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Enable low-volume whisper mode"
                checked={config.whisper}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, whisper: e.target.checked }))
                }
                className="h-4 w-4 accent-violet-600"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="director-note" className="text-xs font-medium text-[#C8C3DA]">
                Voice Director Performance Note
              </label>
              <textarea
                id="director-note"
                rows={3}
                value={config.customDirectorNote}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, customDirectorNote: e.target.value }))
                }
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] p-3 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Right: Official Vocal Tags, Compiled Style Metadata & Live Audition (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Official Gemini 3.8 Inline Vocal Tags
            </h2>
            <p className="text-xs text-[#8E88A6]">
              Only verified Gemini 3.8 Flash TTS vocal bursts &amp; backchannel markers are shown
              below—never unverified invented tags.
            </p>
            <div className="space-y-2">
              {OFFICIAL_VOCAL_TAGS.map((t) => {
                const supported = t.supportedOn.includes(activeModel);
                return (
                  <div
                    key={t.tag}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0D0B14] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-violet-300">
                        {t.tag}{' '}
                        <span className="font-sans text-[#C8C3DA]">— {t.label}</span>
                      </p>
                      <p className="text-[11px] text-[#7D7796]">{t.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!supported}
                      onClick={() => setAuditionText((prev) => `${prev} ${t.tag}`)}
                      className="rounded border border-white/[0.1] bg-[#1A1726] px-2.5 py-1 text-[11px] text-white hover:bg-violet-600 disabled:opacity-35 whitespace-nowrap"
                    >
                      Insert
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Audition Emotional Direction
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="audition-voice-select" className="text-xs text-[#8E88A6]">
                Narrator Voice Profile
              </label>
              <select
                id="audition-voice-select"
                value={selectedVoiceId}
                onChange={(e) => setSelectedVoiceId(e.target.value)}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white"
              >
                {voiceProfiles.map((vp) => (
                  <option key={vp.id} value={vp.id}>
                    {vp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="audition-hindi-text" className="text-xs text-[#8E88A6]">
                Hindi Audition Line
              </label>
              <textarea
                id="audition-hindi-text"
                rows={3}
                value={auditionText}
                onChange={(e) => setAuditionText(e.target.value)}
                className="hindi-prose w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] p-3 text-sm text-white"
              />
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[#8E88A6]">
                Compiled `speechMetadata.style` sent to Gemini
              </p>
              <p className="rounded-lg border border-white/[0.06] bg-[#0D0B14] p-2.5 text-[11px] leading-relaxed text-[#A39EB8] max-h-28 overflow-y-auto">
                {compiledDirection}
              </p>
            </div>

            <button
              type="button"
              disabled={auditioning || !auditionText.trim()}
              onClick={handleAudition}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {auditioning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>
                {auditioning ? 'Generating Emotional Audition...' : 'Audition with Gemini TTS'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
