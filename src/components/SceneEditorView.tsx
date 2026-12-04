import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type {
  EmotionStyle,
  GeminiTtsModel,
  Project,
  SceneBlock,
  VoiceProfile,
} from '../types/studio';
import { EMOTION_CATALOG } from '../utils/voicePromptBuilder';

interface SceneEditorViewProps {
  project: Project;
  voiceProfiles: VoiceProfile[];
  activeModel: GeminiTtsModel;
  generationProgress: {
    active: boolean;
    label: string;
    current: number;
    total: number;
  };
  onUpdateScene: (sceneId: string, patch: Partial<SceneBlock>) => void;
  onAutoSuggestEmotions: () => Promise<{ updatedCount: number; skippedLocked: number }>;
  onGenerateScene: (sceneIndex: number) => Promise<void>;
  onGenerateAndMergeAll: () => Promise<void>;
  onPlayAudioAsset: (assetId: string) => void;
}

export const SceneEditorView: React.FC<SceneEditorViewProps> = ({
  project,
  voiceProfiles,
  activeModel,
  generationProgress,
  onUpdateScene,
  onAutoSuggestEmotions,
  onGenerateScene,
  onGenerateAndMergeAll,
  onPlayAudioAsset,
}) => {
  const [analyzing, setAnalyzing] = useState(false);
  const [busySceneId, setBusySceneId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleAutoSuggest = async () => {
    setFeedback(null);
    setAnalyzing(true);
    try {
      const res = await onAutoSuggestEmotions();
      setFeedback({
        type: 'ok',
        text: `Voice Director updated ${res.updatedCount} scene${
          res.updatedCount === 1 ? '' : 's'
        }${
          res.skippedLocked > 0
            ? ` (${res.skippedLocked} user-locked scene${
                res.skippedLocked === 1 ? '' : 's'
              } preserved untouched)`
            : ''
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Auto-emotion analysis failed.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateOne = async (scene: SceneBlock, idx: number) => {
    setFeedback(null);
    setBusySceneId(scene.id);
    try {
      await onGenerateScene(idx);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : `Failed to generate Scene ${idx + 1}.`,
      });
    } finally {
      setBusySceneId(null);
    }
  };

  const handleGenerateAll = async () => {
    setFeedback(null);
    try {
      await onGenerateAndMergeAll();
      setFeedback({
        type: 'ok',
        text: 'All scenes generated in order and merged into a continuous story master.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Complete timeline generation failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Emotion Timeline &amp; Scene Editor
          </h1>
          <p className="text-sm text-[#A39EB8]">
            {project.name} · {project.scenes.length} ordered scenes · Fine-tune voice, emotion,
            whisper, breathing, and pauses per paragraph
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={analyzing || project.scenes.length === 0}
            onClick={handleAutoSuggest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1A1726] px-3.5 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] disabled:opacity-50 whitespace-nowrap"
          >
            {analyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
            )}
            <span>{analyzing ? 'Directing Scenes...' : 'Auto-Suggest Emotions'}</span>
          </button>

          <button
            type="button"
            disabled={generationProgress.active || project.scenes.length === 0}
            onClick={handleGenerateAll}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
          >
            {generationProgress.active ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Layers className="h-3.5 w-3.5" />
            )}
            <span>
              {generationProgress.active
                ? `Rendering ${generationProgress.current}/${generationProgress.total}...`
                : 'Render & Stitch Full Timeline'}
            </span>
          </button>
        </div>
      </div>

      {/* Emotional Arc Overview Strip */}
      {project.scenes.length > 0 && (
        <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#C8C3DA]">Story Emotional Arc</span>
            <span className="text-[#8E88A6] font-mono">
              Model: {activeModel}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {project.scenes.map((sc, idx) => (
              <div
                key={sc.id}
                className="rounded-lg border border-white/[0.06] bg-[#0D0B14] px-3 py-2 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-[#8E88A6]">
                  <span>Scene {idx + 1}</span>
                  <span>{sc.emotionIntensity}%</span>
                </div>
                <p className="text-xs font-medium text-white truncate">{sc.emotion}</p>
                <div className="h-1 w-full rounded-full bg-[#211C33] overflow-hidden">
                  <div
                    className={`h-full ${
                      sc.whisper
                        ? 'bg-sky-400'
                        : sc.emotionIntensity >= 80
                          ? 'bg-red-500'
                          : 'bg-violet-500'
                    }`}
                    style={{ width: `${sc.emotionIntensity}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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

      {/* Scene List */}
      {project.scenes.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-10 text-center text-sm text-[#8E88A6]">
          Add Hindi paragraphs in Text to Audio to populate your Scene Timeline.
        </div>
      ) : (
        <div className="space-y-4">
          {project.scenes.map((scene, idx) => {
            const isBusy = busySceneId === scene.id || scene.status === 'generating';
            return (
              <article
                key={scene.id}
                data-testid={`scene-card-${idx}`}
                className="rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden"
              >
                {/* Scene Header */}
                <div className="px-5 py-3 border-b border-white/[0.06] bg-[#161322] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono font-semibold text-violet-300">
                      Scene {idx + 1}
                    </span>
                    <span aria-hidden="true" className="text-[#5F5977]">·</span>
                    <span className="text-white font-medium">
                      {scene.emotion}
                      {scene.secondaryEmotion ? ` + ${scene.secondaryEmotion}` : ''}
                    </span>
                    {scene.whisper && (
                      <>
                        <span aria-hidden="true" className="text-[#5F5977]">·</span>
                        <span className="text-sky-300">Whisper</span>
                      </>
                    )}
                    {scene.status === 'ready' && (
                      <>
                        <span aria-hidden="true" className="text-[#5F5977]">·</span>
                        <span className="text-emerald-400">Audio Ready</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene(scene.id, {
                          userLockedEmotion: !scene.userLockedEmotion,
                        })
                      }
                      aria-label={
                        scene.userLockedEmotion
                          ? `Unlock Scene ${idx + 1} emotion`
                          : `Lock Scene ${idx + 1} emotion against auto-suggest`
                      }
                      title={
                        scene.userLockedEmotion
                          ? 'Emotion locked (protected from Auto-Suggest)'
                          : 'Click to lock manual emotion'
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs border transition-colors ${
                        scene.userLockedEmotion
                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                          : 'border-white/[0.08] text-[#8E88A6] hover:text-white'
                      }`}
                    >
                      {scene.userLockedEmotion ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                      <span>{scene.userLockedEmotion ? 'Locked' : 'Auto OK'}</span>
                    </button>

                    {scene.audioAssetId && (
                      <button
                        type="button"
                        onClick={() => onPlayAudioAsset(scene.audioAssetId!)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/30 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-950/60"
                      >
                        <Play className="h-3 w-3" />
                        <span>Preview</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy || generationProgress.active}
                      onClick={() => handleGenerateOne(scene, idx)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>
                        {isBusy
                          ? 'Generating...'
                          : scene.audioAssetId
                            ? 'Regenerate'
                            : 'Generate'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Scene Content & Controls */}
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Original Hindi Text (Protected from automatic alteration) */}
                  <div className="lg:col-span-5 space-y-2">
                    <p className="text-[11px] font-medium text-[#8E88A6]">
                      Original Paragraph Text (preserved verbatim)
                    </p>
                    <p className="hindi-prose rounded-lg border border-white/[0.06] bg-[#0D0B14] p-3.5 text-sm text-[#ECE9F7]">
                      {scene.originalText}
                    </p>
                    {scene.errorMessage && (
                      <p className="text-xs text-red-300">{scene.errorMessage}</p>
                    )}
                  </div>

                  {/* Per-Scene Performance Controls */}
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor={`scene-voice-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Assigned Voice
                      </label>
                      <select
                        id={`scene-voice-${scene.id}`}
                        value={scene.voiceProfileId}
                        onChange={(e) =>
                          onUpdateScene(scene.id, { voiceProfileId: e.target.value })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1.5 text-xs text-white"
                      >
                        {voiceProfiles.map((vp) => (
                          <option key={vp.id} value={vp.id}>
                            {vp.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`scene-emotion-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Primary Emotion
                      </label>
                      <select
                        id={`scene-emotion-${scene.id}`}
                        value={scene.emotion}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            emotion: e.target.value as EmotionStyle,
                            userLockedEmotion: true,
                          })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1.5 text-xs text-white"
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

                    <div className="space-y-1">
                      <label
                        htmlFor={`scene-breathing-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Breathing Direction
                      </label>
                      <select
                        id={`scene-breathing-${scene.id}`}
                        value={scene.breathingDirection}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            breathingDirection: e.target
                              .value as SceneBlock['breathingDirection'],
                          })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="Natural">Natural</option>
                        <option value="Shallow nervous">Shallow nervous</option>
                        <option value="Heavy tense">Heavy tense</option>
                        <option value="Held breath pause">Held breath pause</option>
                        <option value="Trembling">Trembling</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`scene-int-${scene.id}`} className="text-[#8E88A6]">
                          Intensity
                        </label>
                        <span className="font-mono tabular-nums text-violet-300">
                          {scene.emotionIntensity}%
                        </span>
                      </div>
                      <input
                        id={`scene-int-${scene.id}`}
                        type="range"
                        min={10}
                        max={100}
                        value={scene.emotionIntensity}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            emotionIntensity: Number(e.target.value),
                            userLockedEmotion: true,
                          })
                        }
                        className="w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`scene-speed-${scene.id}`} className="text-[#8E88A6]">
                          Speed
                        </label>
                        <span className="font-mono tabular-nums text-violet-300">
                          {scene.speakingSpeed.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id={`scene-speed-${scene.id}`}
                        type="range"
                        min={0.7}
                        max={1.3}
                        step={0.02}
                        value={scene.speakingSpeed}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            speakingSpeed: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`scene-pitch-${scene.id}`} className="text-[#8E88A6]">
                          Pitch Pref
                        </label>
                        <span className="font-mono tabular-nums text-violet-300">
                          {scene.pitchPreference > 0
                            ? `+${scene.pitchPreference}`
                            : scene.pitchPreference}
                        </span>
                      </div>
                      <input
                        id={`scene-pitch-${scene.id}`}
                        type="range"
                        min={-8}
                        max={8}
                        step={1}
                        value={scene.pitchPreference}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            pitchPreference: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`scene-pb-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Pause Before (ms)
                      </label>
                      <input
                        id={`scene-pb-${scene.id}`}
                        type="number"
                        min={0}
                        max={3000}
                        step={50}
                        value={scene.pauseBeforeMs}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            pauseBeforeMs: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1 text-xs font-mono tabular-nums text-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`scene-pa-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Pause After (ms)
                      </label>
                      <input
                        id={`scene-pa-${scene.id}`}
                        type="number"
                        min={0}
                        max={4000}
                        step={50}
                        value={scene.pauseAfterMs}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            pauseAfterMs: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1 text-xs font-mono tabular-nums text-white"
                      />
                    </div>

                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs text-[#E5E2F0] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scene.whisper}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              whisper: e.target.checked,
                              userLockedEmotion: true,
                            })
                          }
                          className="h-4 w-4 accent-violet-600"
                        />
                        <span>Whisper Delivery</span>
                      </label>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3 space-y-1">
                      <label
                        htmlFor={`scene-style-${scene.id}`}
                        className="text-[11px] text-[#8E88A6]"
                      >
                        Speaking Style / Director Note
                      </label>
                      <input
                        id={`scene-style-${scene.id}`}
                        type="text"
                        value={scene.speakingStyle}
                        onChange={(e) =>
                          onUpdateScene(scene.id, { speakingStyle: e.target.value })
                        }
                        className="w-full rounded-md border border-white/[0.1] bg-[#0D0B14] px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
