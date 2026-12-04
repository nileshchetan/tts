import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileAudio2,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { AudioAsset, PostProductionSettings } from '../types/studio';
import { DEFAULT_POST_PRODUCTION } from '../services/seedData';
import {
  downloadAudioFile,
  processAudioPostProduction,
} from '../services/audioProcessingService';
import { concatWavClips } from '../utils/audioCodec';
import { formatDuration } from '../utils/storyParser';

interface AudioLibraryViewProps {
  audioAssets: AudioAsset[];
  selectedAssetId: string | null;
  mp3BitrateKbps: 128 | 192 | 320;
  onSelectAsset: (assetId: string) => void;
  onPlayAsset: (assetId: string) => void;
  onSaveNewAsset: (asset: AudioAsset) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
}

export const AudioLibraryView: React.FC<AudioLibraryViewProps> = ({
  audioAssets,
  selectedAssetId,
  mp3BitrateKbps,
  onSelectAsset,
  onPlayAsset,
  onSaveNewAsset,
  onDeleteAsset,
}) => {
  const [settings, setSettings] = useState<PostProductionSettings>(DEFAULT_POST_PRODUCTION);
  const [joinSelectedIds, setJoinSelectedIds] = useState<string[]>([]);
  const [joinPauseMs, setJoinPauseMs] = useState(500);
  const [processing, setProcessing] = useState(false);
  const [encodingMp3Id, setEncodingMp3Id] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeAsset = useMemo(
    () => audioAssets.find((a) => a.id === selectedAssetId) ?? audioAssets[0] ?? null,
    [audioAssets, selectedAssetId]
  );

  const toggleJoinSelection = (id: string) => {
    setJoinSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyPostProduction = async () => {
    if (!activeAsset) return;
    setFeedback(null);
    setProcessing(true);
    try {
      const processed = await processAudioPostProduction(
        activeAsset.audioData,
        settings
      );
      const editedAsset: AudioAsset = {
        ...activeAsset,
        id: `audio-edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `${activeAsset.title.replace(/ \(Mastered\)$/i, '')} (Mastered)`,
        durationSeconds: processed.durationSeconds,
        sampleRate: processed.sampleRate,
        byteLength: processed.wavBuffer.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: true,
        sourceAssetId: activeAsset.id,
        postProduction: { ...settings },
        audioData: processed.wavBuffer,
      };

      await onSaveNewAsset(editedAsset);
      onSelectAsset(editedAsset.id);
      onPlayAsset(editedAsset.id);
      setFeedback({
        type: 'ok',
        text: `Saved mastered copy "${editedAsset.title}" (${formatDuration(
          editedAsset.durationSeconds
        )}). Original Gemini audio remains preserved untouched.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Post-production rendering failed.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleJoinSegments = async () => {
    if (joinSelectedIds.length < 2) return;
    setFeedback(null);
    setProcessing(true);
    try {
      const clips = joinSelectedIds
        .map((id) => audioAssets.find((a) => a.id === id))
        .filter((a): a is AudioAsset => Boolean(a));
      if (clips.length < 2) return;

      const merged = concatWavClips(
        clips.map((c, idx) => ({
          wavBytes: new Uint8Array(c.audioData),
          pauseAfterMs: idx < clips.length - 1 ? joinPauseMs : 0,
        }))
      );

      const joinedAsset: AudioAsset = {
        id: `audio-join-${Date.now()}`,
        projectId: clips[0].projectId,
        title: `Joined Master (${clips.length} segments)`,
        model: clips[0].model,
        voiceProfileName: clips[0].voiceProfileName,
        prebuiltVoice: clips[0].prebuiltVoice,
        mimeType: 'audio/wav',
        durationSeconds: Math.round(merged.durationSeconds * 100) / 100,
        sampleRate: merged.sampleRate,
        byteLength: merged.wavBytes.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: true,
        audioData: merged.wavBytes.buffer as ArrayBuffer,
      };

      await onSaveNewAsset(joinedAsset);
      onSelectAsset(joinedAsset.id);
      onPlayAsset(joinedAsset.id);
      setJoinSelectedIds([]);
      setFeedback({
        type: 'ok',
        text: `Joined ${clips.length} audio clips into "${joinedAsset.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to join audio segments.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleDownload = (asset: AudioAsset, format: 'wav' | 'mp3') => {
    if (format === 'mp3') {
      setEncodingMp3Id(asset.id);
      setTimeout(() => {
        try {
          const info = downloadAudioFile(
            asset.audioData,
            asset.title,
            'mp3',
            mp3BitrateKbps
          );
          setFeedback({
            type: 'ok',
            text: `Encoded genuine ${mp3BitrateKbps}kbps MP3 (${info.fileName}, ${(
              info.byteLength / 1024
            ).toFixed(1)} KB).`,
          });
        } finally {
          setEncodingMp3Id(null);
        }
      }, 20);
    } else {
      const info = downloadAudioFile(asset.audioData, asset.title, 'wav');
      setFeedback({
        type: 'ok',
        text: `Exported lossless broadcast WAV (${info.fileName}, ${(
          info.byteLength / 1024
        ).toFixed(1)} KB).`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Audio Library &amp; Broadcast Post-Production
          </h1>
          <p className="text-sm text-[#A39EB8]">
            Inspect generated Gemini WAV renders, apply non-destructive Web Audio mastering, join
            segments, and export valid WAV or genuinely encoded MP3.
          </p>
        </div>

        {joinSelectedIds.length >= 2 && (
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs text-[#A39EB8] flex items-center gap-1.5">
              <span>Gap (ms)</span>
              <input
                type="number"
                min={0}
                max={3000}
                step={100}
                value={joinPauseMs}
                onChange={(e) => setJoinPauseMs(Math.max(0, Number(e.target.value)))}
                className="w-16 rounded border border-white/[0.1] bg-[#13111C] px-2 py-1.5 text-xs font-mono text-white"
              />
            </label>
            <button
              type="button"
              disabled={processing}
              onClick={handleJoinSegments}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Join {joinSelectedIds.length} Clips</span>
            </button>
          </div>
        )}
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
        {/* Left: Saved Audio Clips List (5 cols) */}
        <section className="xl:col-span-5 rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between bg-[#161322]">
            <h2 className="font-display text-sm font-semibold text-white">
              Recorded Audio Clips ({audioAssets.length})
            </h2>
            <span className="text-[11px] text-[#8E88A6]">
              Check 2+ to join segments
            </span>
          </div>

          {audioAssets.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <FileAudio2 className="h-7 w-7 text-[#68627F] mx-auto" />
              <p className="text-sm text-[#A39EB8]">No audio clips generated yet.</p>
              <p className="text-xs text-[#7D7796]">
                Generate a paragraph or full Hindi story to unlock waveform playback, post-production
                EQ, and WAV/MP3 export.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-[620px] overflow-y-auto">
              {audioAssets.map((clip) => {
                const isSelected = activeAsset?.id === clip.id;
                const checked = joinSelectedIds.includes(clip.id);
                return (
                  <div
                    key={clip.id}
                    className={`p-4 space-y-2.5 transition-colors ${
                      isSelected ? 'bg-violet-600/12' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${clip.title} to join`}
                        checked={checked}
                        onChange={() => toggleJoinSelection(clip.id)}
                        className="mt-1 accent-violet-600"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectAsset(clip.id)}
                        className="flex-1 min-w-0 text-left space-y-0.5"
                      >
                        <p className="text-sm font-medium text-white truncate">
                          {clip.title}
                        </p>
                        <p className="text-[11px] text-[#8E88A6] font-mono tabular-nums">
                          {formatDuration(clip.durationSeconds)} · {(clip.byteLength / 1024).toFixed(0)} KB ·{' '}
                          {clip.sampleRate / 1000}kHz · {clip.isEditedCopy ? 'Post-Processed' : 'Original Gemini'}
                        </p>
                      </button>
                    </div>

                    <div className="flex items-center justify-between pl-6 gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectAsset(clip.id);
                            onPlayAsset(clip.id);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-violet-600/20 border border-violet-500/35 px-2.5 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-600 hover:text-white"
                        >
                          <Play className="h-3 w-3" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(clip, 'wav')}
                          className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#1A1726] px-2 py-1 text-[11px] text-[#E5E2F0] hover:bg-[#242036]"
                        >
                          <Download className="h-3 w-3" />
                          <span>WAV</span>
                        </button>
                        <button
                          type="button"
                          disabled={encodingMp3Id === clip.id}
                          onClick={() => handleDownload(clip, 'mp3')}
                          className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#1A1726] px-2 py-1 text-[11px] text-[#E5E2F0] hover:bg-[#242036] disabled:opacity-40"
                        >
                          <Download className="h-3 w-3" />
                          <span>{encodingMp3Id === clip.id ? 'MP3...' : 'MP3'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteAsset(clip.id)}
                        aria-label={`Delete ${clip.title}`}
                        className="rounded p-1 text-[#8E88A6] hover:text-red-400 hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Non-Destructive Audio Editor & Broadcast Settings (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-violet-400" />
                <span>Voice Editor &amp; Broadcast Mastering</span>
              </h2>
              <p className="text-xs text-[#8E88A6]">
                {activeAsset
                  ? `Editing: ${activeAsset.title} (original file is always preserved)`
                  : 'Select or generate an audio clip to enable mastering controls'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettings(DEFAULT_POST_PRODUCTION)}
              className="inline-flex items-center gap-1 text-xs text-[#A39EB8] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Flat (Preserve Natural Dynamics)</span>
            </button>
          </div>

          {/* Section A vs Section B clarity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-white/[0.06] bg-[#0D0B14] p-3 space-y-1">
              <p className="font-semibold text-violet-300">
                A. Applied During Gemini Generation
              </p>
              <p className="text-[#9E98B5]">
                Model: <span className="font-mono text-white">{activeAsset?.model ?? '—'}</span> ·
                Voice: <span className="text-white">{activeAsset?.voiceProfileName ?? '—'}</span> ·
                Speaker: <span className="font-mono text-white">{activeAsset?.prebuiltVoice ?? '—'}</span>
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#0D0B14] p-3 space-y-1">
              <p className="font-semibold text-emerald-300">
                B. Post-Processing Applied Below (Web Audio API)
              </p>
              <p className="text-[#9E98B5]">
                Non-destructive DSP: Pitch, Speed, Volume, 3-Band EQ, Noise Cleanup, Compression,
                Loudness Normalization, Peak Limiter, Trim &amp; Fades.
              </p>
            </div>
          </div>

          {/* Post-Processing Controls Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-pitch" className="text-[#C8C3DA]">Pitch Adjust</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.pitchSemitones > 0
                    ? `+${settings.pitchSemitones}`
                    : settings.pitchSemitones}{' '}
                  st
                </span>
              </div>
              <input
                id="pp-pitch"
                type="range"
                min={-6}
                max={6}
                step={0.5}
                value={settings.pitchSemitones}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, pitchSemitones: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-speed" className="text-[#C8C3DA]">Speed Adjust</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.playbackRate.toFixed(2)}x
                </span>
              </div>
              <input
                id="pp-speed"
                type="range"
                min={0.75}
                max={1.4}
                step={0.05}
                value={settings.playbackRate}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, playbackRate: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-vol" className="text-[#C8C3DA]">Output Volume</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.volumeDb > 0 ? `+${settings.volumeDb}` : settings.volumeDb} dB
                </span>
              </div>
              <input
                id="pp-vol"
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={settings.volumeDb}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, volumeDb: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-bass" className="text-[#C8C3DA]">EQ Bass (180Hz)</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.bassGainDb > 0 ? `+${settings.bassGainDb}` : settings.bassGainDb} dB
                </span>
              </div>
              <input
                id="pp-bass"
                type="range"
                min={-10}
                max={10}
                step={1}
                value={settings.bassGainDb}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, bassGainDb: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-mid" className="text-[#C8C3DA]">EQ Presence (1.2kHz)</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.midGainDb > 0 ? `+${settings.midGainDb}` : settings.midGainDb} dB
                </span>
              </div>
              <input
                id="pp-mid"
                type="range"
                min={-10}
                max={10}
                step={1}
                value={settings.midGainDb}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, midGainDb: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-treble" className="text-[#C8C3DA]">EQ Treble (5.2kHz)</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.trebleGainDb > 0 ? `+${settings.trebleGainDb}` : settings.trebleGainDb} dB
                </span>
              </div>
              <input
                id="pp-treble"
                type="range"
                min={-10}
                max={10}
                step={1}
                value={settings.trebleGainDb}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, trebleGainDb: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-comp" className="text-[#C8C3DA]">Compression</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.compressionAmount === 0 ? 'Off' : `${settings.compressionAmount}%`}
                </span>
              </div>
              <input
                id="pp-comp"
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.compressionAmount}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, compressionAmount: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label htmlFor="pp-limit" className="text-[#C8C3DA]">Peak Limiter</label>
                <span className="font-mono tabular-nums text-violet-300">
                  {settings.peakLimitDb.toFixed(1)} dBFS
                </span>
              </div>
              <input
                id="pp-limit"
                type="range"
                min={-3}
                max={-0.1}
                step={0.1}
                value={settings.peakLimitDb}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, peakLimitDb: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="pp-fade-in" className="text-xs text-[#C8C3DA]">
                Fade In / Fade Out (ms)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="pp-fade-in"
                  type="number"
                  aria-label="Fade in milliseconds"
                  min={0}
                  max={5000}
                  step={100}
                  value={settings.fadeInMs}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, fadeInMs: Math.max(0, Number(e.target.value)) }))
                  }
                  placeholder="In"
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2 py-1 text-xs font-mono text-white"
                />
                <input
                  type="number"
                  aria-label="Fade out milliseconds"
                  min={0}
                  max={5000}
                  step={100}
                  value={settings.fadeOutMs}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, fadeOutMs: Math.max(0, Number(e.target.value)) }))
                  }
                  placeholder="Out"
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2 py-1 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="pp-lead-sil" className="text-xs text-[#C8C3DA]">
                Insert Silence Lead / Trail (ms)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="pp-lead-sil"
                  type="number"
                  aria-label="Leading silence milliseconds"
                  min={0}
                  max={5000}
                  step={100}
                  value={settings.insertLeadingSilenceMs}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      insertLeadingSilenceMs: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2 py-1 text-xs font-mono text-white"
                />
                <input
                  type="number"
                  aria-label="Trailing silence milliseconds"
                  min={0}
                  max={5000}
                  step={100}
                  value={settings.insertTrailingSilenceMs}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      insertTrailingSilenceMs: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2 py-1 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="pp-trim-start" className="text-xs text-[#C8C3DA]">
                Manual Audio Trim Start / End (sec, 0 = end)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="pp-trim-start"
                  type="number"
                  min={0}
                  step={0.1}
                  value={settings.trimStartSec}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      trimStartSec: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1 text-xs font-mono text-white"
                />
                <input
                  type="number"
                  aria-label="Trim end seconds"
                  min={0}
                  step={0.1}
                  value={settings.trimEndSec}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      trimEndSec: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="rounded border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1 text-xs font-mono text-white"
                />
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-white/[0.06] text-xs text-[#D8D4E8]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.loudnessNormalize}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, loudnessNormalize: e.target.checked }))
                }
                className="accent-violet-600"
              />
              <span>Broadcast Loudness Normalization (-16 LUFS target)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.noiseReduction}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, noiseReduction: e.target.checked }))
                }
                className="accent-violet-600"
              />
              <span>Voice Band Noise Cleanup</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.trimSilence}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, trimSilence: e.target.checked }))
                }
                className="accent-violet-600"
              />
              <span>Auto-Trim Head/Tail Silence</span>
            </label>
          </div>

          {/* Save Mastered Copy Action */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!activeAsset || processing}
              onClick={handleApplyPostProduction}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>
                {processing ? 'Rendering Mastered WAV...' : 'Render & Save Edited Copy'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
