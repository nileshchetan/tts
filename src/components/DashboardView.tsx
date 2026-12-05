import React from 'react';
import {
  ArrowRight,
  Copy,
  FileAudio2,
  Flame,
  Mic2,
  Play,
  Plus,
  Radio,
  Trash2,
} from 'lucide-react';
import type {
  ApiConnectionState,
  AudioAsset,
  NavigationTab,
  Project,
  VoiceProfile,
} from '../types/studio';
import { analyzeStoryMetrics, formatDuration } from '../utils/storyParser';

interface DashboardViewProps {
  connection: ApiConnectionState;
  projects: Project[];
  activeProjectId: string;
  voiceProfiles: VoiceProfile[];
  audioAssets: AudioAsset[];
  onOpenProject: (projectId: string, targetTab?: NavigationTab) => void;
  onCreateProject: (preset: 'horror' | 'podcast' | 'blank') => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onPlayAudio: (assetId: string) => void;
  onNavigate: (tab: NavigationTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  connection,
  projects,
  activeProjectId,
  voiceProfiles,
  audioAssets,
  onOpenProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onPlayAudio,
  onNavigate,
}) => {
  return (
    <div className="space-y-8">
      {/* Atmospheric Hero Banner with Quick Start Actions */}
      <section className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#13111C]">
        <img
          src={`${import.meta.env.BASE_URL}src/assets/images/studio_hero_backdrop_1796393340462.jpg`}
          alt="Hindi horror voice production booth"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0A10] via-[#0B0A10]/85 to-[#0B0A10]/45" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium text-violet-400">
              AI Hindi Horror & Emotional Storytelling Production
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Direct human-like Hindi narration with scene-level emotion control.
            </h1>
            <p className="text-sm text-[#B7B2CC] leading-relaxed">
              Write or import Devanagari horror stories, shape custom Indian narrator profiles,
              assign paragraph-by-paragraph suspense or whispers, and master broadcast WAV & MP3
              audio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onCreateProject('horror')}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
            >
              <Flame className="h-4 w-4" />
              <span>Quick Horror Narration</span>
            </button>
            <button
              type="button"
              onClick={() => onCreateProject('podcast')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.14] bg-[#1A1726]/90 px-4 py-2.5 text-sm font-medium text-[#E5E2F0] hover:bg-[#242036] transition-colors whitespace-nowrap"
            >
              <Radio className="h-4 w-4 text-violet-400" />
              <span>Quick Podcast Narration</span>
            </button>
          </div>
        </div>
      </section>

      {/* Studio Metrics Strip (clean hairline divider layout, no nested cards) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 space-y-1">
          <p className="text-xs text-[#8E88A6]">API Connection</p>
          <p
            className={`text-base font-semibold ${
              connection.connected ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {connection.connected ? 'Verified & Ready' : 'Action Required'}
          </p>
          <p className="text-xs text-[#8E88A6] truncate">
            {connection.mode === 'owner-server-secret'
              ? 'Server Secret Mode'
              : connection.mode === 'user-byok-session'
                ? `Session Key ${connection.maskedKey ?? ''}`
                : 'Not connected'}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 space-y-1">
          <p className="text-xs text-[#8E88A6]">Active TTS Model</p>
          <p className="text-sm font-mono font-medium text-white truncate">
            {connection.activeModel}
          </p>
          <p className="text-xs text-[#8E88A6]">
            {connection.activeModel === 'gemini-3.8-flash-tts'
              ? 'Expressive Horror & Voice Design'
              : 'Fast Batch Narration'}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 space-y-1">
          <p className="text-xs text-[#8E88A6]">Saved Voice Profiles</p>
          <p className="text-2xl font-display font-semibold tabular-nums text-white">
            {voiceProfiles.length}
          </p>
          <p className="text-xs text-[#8E88A6]">Stored locally in IndexedDB</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 space-y-1">
          <p className="text-xs text-[#8E88A6]">Generated Audio Files</p>
          <p className="text-2xl font-display font-semibold tabular-nums text-white">
            {audioAssets.length}
          </p>
          <p className="text-xs text-[#8E88A6]">Ready for WAV / MP3 export</p>
        </div>
      </section>

      {/* Main 2-column content: Recent Projects + Saved Voices & Recent Audio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Projects (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Story Projects
              </h2>
              <p className="text-xs text-[#8E88A6]">
                Locally persisted Hindi scripts, timelines, and character casts
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCreateProject('blank')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1A1726] px-3 py-2 text-xs font-medium text-white hover:bg-[#242036] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-violet-400" />
              <span>New Project</span>
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-[#A39EB8]">
                No story projects yet. Start with a Hindi horror template or blank script.
              </p>
              <button
                type="button"
                onClick={() => onCreateProject('horror')}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create First Horror Project</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {projects.map((proj) => {
                const metrics = analyzeStoryMetrics(proj.originalText);
                const voice = voiceProfiles.find((v) => v.id === proj.selectedVoiceProfileId);
                const isSelected = proj.id === activeProjectId;

                return (
                  <div
                    key={proj.id}
                    className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isSelected ? 'bg-violet-600/[0.07]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj.id, 'text-to-audio')}
                          className="text-sm font-semibold text-white hover:text-violet-300 text-left truncate transition-colors"
                        >
                          {proj.name}
                        </button>
                      </div>
                      <p className="text-xs text-[#8E88A6] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{proj.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{metrics.words} words</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.scenes.length} scenes</span>
                        <span aria-hidden="true">·</span>
                        <span>Est. {formatDuration(metrics.estimatedDurationSec)}</span>
                        {voice && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[160px]">{voice.name}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id, 'text-to-audio')}
                        className="inline-flex items-center gap-1 rounded-md bg-[#1A1726] border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-[#E5E2F0] hover:bg-violet-600 hover:border-violet-500 hover:text-white transition-colors whitespace-nowrap"
                      >
                        <span>Open Studio</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id, 'scene-editor')}
                        className="rounded-md border border-white/[0.08] px-2.5 py-1.5 text-xs text-[#B2ACC7] hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
                      >
                        Scenes
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        aria-label={`Duplicate project ${proj.name}`}
                        className="rounded-md p-1.5 text-[#8E88A6] hover:text-white hover:bg-white/[0.06]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete project ${proj.name}`}
                          className="rounded-md p-1.5 text-[#8E88A6] hover:text-red-400 hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Saved Voices + Recent Audio (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          {/* Saved Voices */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display text-base font-semibold text-white">
                Saved Voice Profiles
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('voice-studio')}
                className="text-xs font-medium text-violet-400 hover:text-violet-300"
              >
                Design Voice
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {voiceProfiles.slice(0, 4).map((vp) => (
                <div
                  key={vp.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{vp.name}</p>
                    <p className="text-xs text-[#8E88A6] truncate">
                      {vp.gender} · {vp.age} · Voice {vp.modelSettings[connection.activeModel]?.preferredSpeakerVoice ?? 'Charon'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('voice-profiles')}
                    className="inline-flex items-center gap-1 text-xs text-[#B2ACC7] hover:text-white shrink-0"
                  >
                    <Mic2 className="h-3.5 w-3.5 text-violet-400" />
                    <span>Inspect</span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Audio Renders */}
          <section className="rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display text-base font-semibold text-white">
                Recent Audio Renders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('audio-library')}
                className="text-xs font-medium text-violet-400 hover:text-violet-300"
              >
                Audio Library
              </button>
            </div>

            {audioAssets.length === 0 ? (
              <div className="px-5 py-6 text-center space-y-2">
                <FileAudio2 className="h-6 w-6 text-[#68627F] mx-auto" />
                <p className="text-xs text-[#8E88A6]">
                  No audio generated yet. Open Text to Audio or Scene Editor to synthesize your
                  first Hindi narration.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {audioAssets.slice(0, 4).map((clip) => (
                  <div
                    key={clip.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{clip.title}</p>
                      <p className="text-xs text-[#8E88A6] font-mono tabular-nums">
                        {formatDuration(clip.durationSeconds)} · {clip.prebuiltVoice} ·{' '}
                        {clip.isEditedCopy ? 'Mastered' : 'Original'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlayAudio(clip.id)}
                      aria-label={`Play ${clip.title}`}
                      className="h-8 w-8 rounded-md bg-violet-600/20 border border-violet-500/30 text-violet-300 flex items-center justify-center hover:bg-violet-600 hover:text-white transition-colors shrink-0"
                    >
                      <Play className="h-3.5 w-3.5 ml-0.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
