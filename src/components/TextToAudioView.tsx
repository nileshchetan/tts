import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Play,
  Redo2,
  RefreshCw,
  Save,
  Scissors,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  EmotionStyle,
  GeminiTtsModel,
  Project,
  PronunciationEntry,
  VoiceProfile,
} from '../types/studio';
import {
  analyzeStoryMetrics,
  formatDuration,
  splitIntoParagraphs,
  splitIntoSentences,
} from '../utils/storyParser';
import {
  EMOTION_CATALOG,
  OFFICIAL_VOCAL_TAGS,
} from '../utils/voicePromptBuilder';

interface TextToAudioViewProps {
  project: Project;
  voiceProfiles: VoiceProfile[];
  activeModel: GeminiTtsModel;
  pronunciationDict: PronunciationEntry[];
  generationProgress: {
    active: boolean;
    label: string;
    current: number;
    total: number;
  };
  lastSavedAt: string | null;
  onUpdateProject: (updated: Project) => void;
  onSaveProjectNow: (project: Project) => Promise<void>;
  onGenerateParagraph: (paragraphIndex: number) => Promise<void>;
  onGenerateFullStory: () => Promise<void>;
  onPlayAudioAsset: (assetId: string) => void;
  onOpenSceneEditor: () => void;
}

export const TextToAudioView: React.FC<TextToAudioViewProps> = ({
  project,
  voiceProfiles,
  activeModel,
  pronunciationDict,
  generationProgress,
  lastSavedAt,
  onUpdateProject,
  onSaveProjectNow,
  onGenerateParagraph,
  onGenerateFullStory,
  onPlayAudioAsset,
  onOpenSceneEditor,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [selectedParagraphIdx, setSelectedParagraphIdx] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'paragraphs' | 'sentences'>('paragraphs');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyIndex, setBusyIndex] = useState<number | null>(null);

  const selectedVoice = useMemo(
    () =>
      voiceProfiles.find((v) => v.id === project.selectedVoiceProfileId) ??
      voiceProfiles[0],
    [voiceProfiles, project.selectedVoiceProfileId]
  );

  const metrics = useMemo(
    () =>
      analyzeStoryMetrics(
        project.originalText,
        selectedVoice?.controls.speakingSpeed ?? 0.94
      ),
    [project.originalText, selectedVoice]
  );

  const paragraphs = useMemo(
    () => splitIntoParagraphs(project.originalText),
    [project.originalText]
  );

  const sentences = useMemo(
    () => splitIntoSentences(project.originalText),
    [project.originalText]
  );

  const commitTextChange = (nextText: string) => {
    setUndoStack((prev) => [...prev.slice(-24), project.originalText]);
    setRedoStack([]);
    onUpdateProject({
      ...project,
      originalText: nextText,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, project.originalText]);
    onUpdateProject({
      ...project,
      originalText: previous,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, project.originalText]);
    onUpdateProject({
      ...project,
      originalText: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleImportTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      if (content.trim()) {
        commitTextChange(content);
      }
    } catch {
      setErrorMsg('Unable to read the selected TXT file.');
    } finally {
      e.target.value = '';
    }
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      commitTextChange(`${project.originalText} ${snippet}`.trim());
      return;
    }
    const start = el.selectionStart ?? project.originalText.length;
    const end = el.selectionEnd ?? project.originalText.length;
    const before = project.originalText.slice(0, start);
    const after = project.originalText.slice(end);
    const updated = `${before}${snippet}${after}`;
    commitTextChange(updated);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSplitSentencesToParagraphs = () => {
    if (sentences.length <= 1) return;
    commitTextChange(sentences.join('\n\n'));
  };

  const handleManualSave = async () => {
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveProjectNow(project);
      setSaveNotice('Project saved to local IndexedDB');
      setTimeout(() => setSaveNotice(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleRunParagraph = async (idx: number) => {
    setErrorMsg(null);
    setBusyIndex(idx);
    try {
      await onGenerateParagraph(idx);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate audio.');
    } finally {
      setBusyIndex(null);
    }
  };

  const handleRunFullStory = async () => {
    setErrorMsg(null);
    try {
      await onGenerateFullStory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate complete story.');
    }
  };

  const activeScene = project.scenes[selectedParagraphIdx];

  const handleAssignSceneEmotion = (emotion: EmotionStyle) => {
    const updatedScenes = project.scenes.map((sc, i) =>
      i === selectedParagraphIdx
        ? { ...sc, emotion, userLockedEmotion: true }
        : sc
    );
    onUpdateProject({
      ...project,
      scenes: updatedScenes,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAssignSceneVoice = (voiceProfileId: string) => {
    const updatedScenes = project.scenes.map((sc, i) =>
      i === selectedParagraphIdx ? { ...sc, voiceProfileId } : sc
    );
    onUpdateProject({
      ...project,
      scenes: updatedScenes,
      updatedAt: new Date().toISOString(),
    });
  };

  const matchedPronunciations = useMemo(
    () =>
      pronunciationDict.filter(
        (p) => p.word.trim() && project.originalText.includes(p.word.trim())
      ),
    [pronunciationDict, project.originalText]
  );

  return (
    <div className="space-y-6">
      {/* Project Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="flex-1 min-w-0 space-y-1">
          <label htmlFor="project-name-input" className="sr-only">
            Project name
          </label>
          <input
            id="project-name-input"
            type="text"
            value={project.name}
            onChange={(e) =>
              onUpdateProject({
                ...project,
                name: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            className="w-full max-w-xl bg-transparent font-display text-xl font-semibold text-white focus:outline-none focus:border-b focus:border-violet-500 pb-0.5"
          />
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8E88A6] tabular-nums">
            <span>{metrics.words} words</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.characters} chars</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.paragraphs} paragraphs</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.sentences} sentences</span>
            <span aria-hidden="true">·</span>
            <span>Est. audio {formatDuration(metrics.estimatedDurationSec)}</span>
            {lastSavedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">Auto-saved</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            onChange={handleImportTxt}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import TXT</span>
          </button>

          <button
            type="button"
            onClick={handleManualSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] transition-colors whitespace-nowrap"
          >
            {saveNotice ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saveNotice ? 'Saved' : 'Save Project'}</span>
          </button>

          <button
            type="button"
            disabled={generationProgress.active || paragraphs.length === 0}
            onClick={handleRunFullStory}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {generationProgress.active ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {generationProgress.active
                ? `Generating (${generationProgress.current}/${generationProgress.total})...`
                : 'Generate Complete Story'}
            </span>
          </button>
        </div>
      </div>

      {/* Progress / Error banners */}
      {generationProgress.active && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-950/25 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-violet-200">
            <span className="font-medium">{generationProgress.label}</span>
            <span className="font-mono tabular-nums">
              {generationProgress.current} / {generationProgress.total} segments
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#1C182B] overflow-hidden">
            <div
              className="h-full bg-violet-500 transition-all duration-300"
              style={{
                width: `${
                  generationProgress.total > 0
                    ? Math.round(
                        (generationProgress.current / generationProgress.total) * 100
                      )
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-950/35 px-4 py-3 text-sm text-red-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs text-red-300 hover:text-white shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Workspace: Hindi Story Editor (left) + Paragraph Inspector (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Hindi Story Editor (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
          {/* Editor toolbar */}
          <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#161322]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo text edit"
                className="rounded-md p-1.5 text-[#C8C3DA] hover:text-white hover:bg-white/[0.06] disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo text edit"
                className="rounded-md p-1.5 text-[#C8C3DA] hover:text-white hover:bg-white/[0.06] disabled:opacity-35"
              >
                <Redo2 className="h-4 w-4" />
              </button>
              <span className="h-4 w-px bg-white/10 mx-1" aria-hidden="true" />
              <button
                type="button"
                onClick={() => insertAtCursor(' ... ')}
                className="rounded-md px-2.5 py-1 text-xs text-[#C8C3DA] hover:text-white hover:bg-white/[0.06] whitespace-nowrap"
              >
                + Pause (...)
              </button>
              <button
                type="button"
                onClick={handleSplitSentencesToParagraphs}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-[#C8C3DA] hover:text-white hover:bg-white/[0.06] whitespace-nowrap"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Split Sentences</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {OFFICIAL_VOCAL_TAGS.slice(0, 3).map((tagItem) => {
                const supported = tagItem.supportedOn.includes(activeModel);
                return (
                  <button
                    key={tagItem.tag}
                    type="button"
                    disabled={!supported}
                    onClick={() => insertAtCursor(` ${tagItem.tag} `)}
                    title={
                      supported
                        ? `${tagItem.label}: ${tagItem.description}`
                        : `Requires gemini-3.8-flash-tts`
                    }
                    className="rounded-md border border-white/[0.1] bg-[#1D192B] px-2 py-1 text-[11px] font-mono text-violet-300 hover:bg-violet-600/20 disabled:opacity-35 transition-colors whitespace-nowrap"
                  >
                    {tagItem.tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comfortable Devanagari Editor */}
          <div className="p-4">
            <label htmlFor="hindi-story-editor" className="sr-only">
              Hindi Story Script Editor
            </label>
            <textarea
              ref={textareaRef}
              id="hindi-story-editor"
              value={project.originalText}
              onChange={(e) => commitTextChange(e.target.value)}
              rows={15}
              placeholder="अपनी हिंदी हॉरर या भावनात्मक कहानी यहाँ लिखें या पेस्ट करें... (अलग-अलग दृश्य बनाने के लिए पैराग्राफ़ के बीच एक खाली लाइन छोड़ें)"
              className="hindi-prose w-full resize-y rounded-lg border border-white/[0.06] bg-[#0D0B14] p-4 text-base text-[#F4F3F8] placeholder:text-[#5F5977] focus:border-violet-500/60 focus:outline-none"
            />
          </div>

          {/* Default Story Voice & Pronunciation Footer */}
          <div className="px-4 py-3.5 border-t border-white/[0.08] bg-[#161322] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <label
                htmlFor="default-story-voice"
                className="text-xs text-[#8E88A6] whitespace-nowrap"
              >
                Default Narrator
              </label>
              <select
                id="default-story-voice"
                value={project.selectedVoiceProfileId}
                onChange={(e) =>
                  onUpdateProject({
                    ...project,
                    selectedVoiceProfileId: e.target.value,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="rounded-lg border border-white/[0.1] bg-[#13111C] px-3 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none max-w-[260px]"
              >
                {voiceProfiles.map((vp) => (
                  <option key={vp.id} value={vp.id}>
                    {vp.name} ({vp.modelSettings[activeModel]?.preferredSpeakerVoice ?? 'Charon'})
                  </option>
                ))}
              </select>
            </div>

            <p className="text-xs text-[#8E88A6]">
              {matchedPronunciations.length > 0
                ? `${matchedPronunciations.length} Hindi pronunciation guide${
                    matchedPronunciations.length > 1 ? 's' : ''
                  } active`
                : 'Original Hindi text is never modified during TTS'}
            </p>
          </div>
        </section>

        {/* Right: Segmented Paragraph / Sentence Controls (5 cols) */}
        <section className="xl:col-span-5 rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#161322]">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0D0B14] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setViewMode('paragraphs')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'paragraphs'
                    ? 'bg-violet-600 text-white'
                    : 'text-[#A39EB8] hover:text-white'
                }`}
              >
                Paragraphs ({paragraphs.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('sentences')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'sentences'
                    ? 'bg-violet-600 text-white'
                    : 'text-[#A39EB8] hover:text-white'
                }`}
              >
                Sentences ({sentences.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenSceneEditor}
              className="text-xs font-medium text-violet-400 hover:text-violet-300 whitespace-nowrap"
            >
              Open Full Scene Editor
            </button>
          </div>

          {/* Quick Inspector for Selected Paragraph */}
          {viewMode === 'paragraphs' && activeScene && (
            <div className="p-4 border-b border-white/[0.08] bg-[#181426]/60 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-violet-300">
                  Selected Paragraph #{selectedParagraphIdx + 1}
                </p>
                <div className="flex items-center gap-2">
                  {activeScene.audioAssetId && (
                    <button
                      type="button"
                      onClick={() => onPlayAudioAsset(activeScene.audioAssetId!)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-950/50"
                    >
                      <Play className="h-3 w-3" />
                      <span>Play</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyIndex === selectedParagraphIdx || generationProgress.active}
                    onClick={() => handleRunParagraph(selectedParagraphIdx)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {busyIndex === selectedParagraphIdx ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    <span>
                      {activeScene.audioAssetId ? 'Regenerate' : 'Generate Paragraph'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="quick-scene-voice"
                    className="text-[11px] text-[#8E88A6]"
                  >
                    Voice Profile
                  </label>
                  <select
                    id="quick-scene-voice"
                    value={activeScene.voiceProfileId}
                    onChange={(e) => handleAssignSceneVoice(e.target.value)}
                    className="w-full rounded-md border border-white/[0.1] bg-[#13111C] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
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
                    htmlFor="quick-scene-emotion"
                    className="text-[11px] text-[#8E88A6]"
                  >
                    Emotion Style
                  </label>
                  <select
                    id="quick-scene-emotion"
                    value={activeScene.emotion}
                    onChange={(e) =>
                      handleAssignSceneEmotion(e.target.value as EmotionStyle)
                    }
                    className="w-full rounded-md border border-white/[0.1] bg-[#13111C] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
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
            </div>
          )}

          {/* Scrollable Paragraph / Sentence List */}
          <div className="max-h-[440px] overflow-y-auto divide-y divide-white/[0.06]">
            {viewMode === 'paragraphs' ? (
              project.scenes.length === 0 ? (
                <p className="p-6 text-xs text-center text-[#8E88A6]">
                  Type or paste Hindi text in the editor to automatically build playable paragraphs.
                </p>
              ) : (
                project.scenes.map((scene, idx) => {
                  const isSelected = idx === selectedParagraphIdx;
                  const vp = voiceProfiles.find((v) => v.id === scene.voiceProfileId);
                  return (
                    <div
                      key={scene.id}
                      className={`p-4 space-y-2 transition-colors ${
                        isSelected ? 'bg-violet-600/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedParagraphIdx(idx)}
                          className="text-left text-xs font-medium text-[#C8C3DA] hover:text-white"
                        >
                          Scene {idx + 1} · {scene.emotion}
                          {scene.whisper ? ' · Whisper' : ''}
                          {vp ? ` · ${vp.name.split('—')[0].trim()}` : ''}
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {scene.audioAssetId && (
                            <button
                              type="button"
                              onClick={() => onPlayAudioAsset(scene.audioAssetId!)}
                              aria-label={`Play paragraph ${idx + 1}`}
                              className="rounded p-1 text-emerald-400 hover:bg-emerald-950/40"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyIndex === idx || generationProgress.active}
                            onClick={() => {
                              setSelectedParagraphIdx(idx);
                              handleRunParagraph(idx);
                            }}
                            aria-label={`Generate paragraph ${idx + 1}`}
                            className="rounded border border-white/[0.1] bg-[#1A1726] px-2 py-1 text-[11px] text-[#E5E2F0] hover:bg-violet-600 hover:text-white disabled:opacity-40"
                          >
                            {busyIndex === idx
                              ? 'Working...'
                              : scene.audioAssetId
                                ? 'Regen'
                                : 'Generate'}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedParagraphIdx(idx)}
                        className="hindi-prose text-left text-sm text-[#D8D4E8] line-clamp-3 w-full"
                      >
                        {scene.originalText}
                      </button>
                    </div>
                  );
                })
              )
            ) : (
              sentences.map((sent, idx) => (
                <div key={idx} className="p-4 space-y-1">
                  <p className="text-[11px] font-mono text-[#8E88A6]">
                    Sentence {idx + 1}
                  </p>
                  <p className="hindi-prose text-sm text-[#D8D4E8]">{sent}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
