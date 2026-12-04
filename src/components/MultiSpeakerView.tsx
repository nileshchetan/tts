import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  CharacterRole,
  EmotionStyle,
  GeminiTtsModel,
  MultiSpeakerCastMember,
  MultiSpeakerLine,
  Project,
  VoiceProfile,
} from '../types/studio';
import { EMOTION_CATALOG } from '../utils/voicePromptBuilder';

interface MultiSpeakerViewProps {
  project: Project;
  voiceProfiles: VoiceProfile[];
  activeModel: GeminiTtsModel;
  onUpdateProject: (updated: Project) => void;
  onGenerateMultiSpeaker: (mode: 'native-dual' | 'sequential-merge') => Promise<void>;
}

const CHARACTER_ROLES: CharacterRole[] = [
  'Narrator',
  'Male Character',
  'Female Character',
  'Ghost',
  'Child Character',
  'Elderly Character',
];

export const MultiSpeakerView: React.FC<MultiSpeakerViewProps> = ({
  project,
  voiceProfiles,
  activeModel,
  onUpdateProject,
  onGenerateMultiSpeaker,
}) => {
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const uniqueRolesInScript = useMemo(() => {
    const roles = new Set(project.multiSpeakerLines.map((l) => l.role));
    return Array.from(roles);
  }, [project.multiSpeakerLines]);

  const canUseNativeDual =
    activeModel === 'gemini-3.8-flash-tts' && uniqueRolesInScript.length === 2;

  const updateCastMember = (role: CharacterRole, patch: Partial<MultiSpeakerCastMember>) => {
    const nextCast = project.multiSpeakerCast.map((member) =>
      member.role === role ? { ...member, ...patch } : member
    );
    const nextLines = project.multiSpeakerLines.map((line) =>
      line.role === role && patch.characterName
        ? { ...line, characterName: patch.characterName }
        : line
    );
    onUpdateProject({
      ...project,
      multiSpeakerCast: nextCast,
      multiSpeakerLines: nextLines,
      updatedAt: new Date().toISOString(),
    });
  };

  const addDialogueLine = () => {
    const defaultMember = project.multiSpeakerCast[0] ?? {
      role: 'Narrator' as CharacterRole,
      characterName: 'Narrator',
      voiceProfileId: voiceProfiles[0]?.id ?? '',
    };
    const newLine: MultiSpeakerLine = {
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: defaultMember.role,
      characterName: defaultMember.characterName,
      text: '',
      emotion: 'Paranormal suspense',
      intensity: 75,
      whisper: false,
      pauseAfterMs: 450,
    };
    onUpdateProject({
      ...project,
      multiSpeakerLines: [...project.multiSpeakerLines, newLine],
      updatedAt: new Date().toISOString(),
    });
  };

  const updateLine = (id: string, patch: Partial<MultiSpeakerLine>) => {
    const nextLines = project.multiSpeakerLines.map((line) => {
      if (line.id !== id) return line;
      const merged = { ...line, ...patch };
      if (patch.role) {
        const cast = project.multiSpeakerCast.find((c) => c.role === patch.role);
        if (cast) merged.characterName = cast.characterName;
      }
      return merged;
    });
    onUpdateProject({
      ...project,
      multiSpeakerLines: nextLines,
      updatedAt: new Date().toISOString(),
    });
  };

  const deleteLine = (id: string) => {
    onUpdateProject({
      ...project,
      multiSpeakerLines: project.multiSpeakerLines.filter((l) => l.id !== id),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleGenerate = async (mode: 'native-dual' | 'sequential-merge') => {
    setFeedback(null);
    setGenerating(true);
    try {
      await onGenerateMultiSpeaker(mode);
      setFeedback({
        type: 'ok',
        text:
          mode === 'native-dual'
            ? 'Native dual-speaker dialogue rendered with gemini-3.8-flash-tts.'
            : 'All character dialogue turns synthesized in sequence and merged into one audio file.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Multi-speaker generation failed.',
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Multi-Character Audio Drama Studio
          </h1>
          <p className="text-sm text-[#A39EB8]">
            Cast distinct Indian voice profiles for Narrator, Male, Female, Ghost, Child, and
            Elderly roles with per-line emotional direction.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canUseNativeDual && (
            <button
              type="button"
              disabled={generating || project.multiSpeakerLines.length === 0}
              onClick={() => handleGenerate('native-dual')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-600/20 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600 hover:text-white disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Users className="h-3.5 w-3.5" />
              )}
              <span>Native 2-Speaker Flash TTS</span>
            </button>
          )}

          <button
            type="button"
            disabled={generating || project.multiSpeakerLines.length === 0}
            onClick={() => handleGenerate('sequential-merge')}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Users className="h-3.5 w-3.5" />
            )}
            <span>
              {generating ? 'Synthesizing Cast...' : 'Generate & Merge All Character Turns'}
            </span>
          </button>
        </div>
      </div>

      {/* Honest Architecture Explanation */}
      <div className="rounded-xl border border-white/[0.08] bg-[#161322] px-4 py-3 text-xs text-[#B7B2CC] flex items-start gap-2.5">
        <Info className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
        <p>
          Gemini <span className="font-mono text-white">multiSpeakerVoiceConfig</span> natively
          supports exactly 2 speakers on <span className="font-mono text-white">gemini-3.8-flash-tts</span>.
          For casts with 3+ characters (Narrator + Male + Female + Ghost + Child + Elderly) or
          custom per-character Voice Design profiles, the studio generates each character turn
          individually with its own voice profile and merges the WAV tracks in exact order with
          configured pauses.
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

      {/* Character Cast Board */}
      <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
        <h2 className="font-display text-base font-semibold text-white">
          Character Voice Cast (6 Roles)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {CHARACTER_ROLES.map((role) => {
            const member = project.multiSpeakerCast.find((c) => c.role === role) ?? {
              role,
              characterName: role,
              voiceProfileId: voiceProfiles[0]?.id ?? '',
            };
            return (
              <div
                key={role}
                className="rounded-lg border border-white/[0.08] bg-[#0D0B14] p-3.5 space-y-2.5"
              >
                <p className="text-xs font-semibold text-violet-300">{role}</p>
                <div className="space-y-2">
                  <input
                    type="text"
                    aria-label={`${role} character name`}
                    value={member.characterName}
                    onChange={(e) =>
                      updateCastMember(role, { characterName: e.target.value })
                    }
                    className="w-full rounded-md border border-white/[0.1] bg-[#13111C] px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    aria-label={`${role} voice profile`}
                    value={member.voiceProfileId}
                    onChange={(e) =>
                      updateCastMember(role, { voiceProfileId: e.target.value })
                    }
                    className="w-full rounded-md border border-white/[0.1] bg-[#13111C] px-2.5 py-1.5 text-xs text-white"
                  >
                    {voiceProfiles.map((vp) => (
                      <option key={vp.id} value={vp.id}>
                        {vp.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Dialogue Script Lines */}
      <section className="rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Dialogue Script ({project.multiSpeakerLines.length} turns)
            </h2>
            <p className="text-xs text-[#8E88A6]">
              Active speakers in script: {uniqueRolesInScript.length}
            </p>
          </div>
          <button
            type="button"
            onClick={addDialogueLine}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1A1726] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#242036]"
          >
            <Plus className="h-3.5 w-3.5 text-violet-400" />
            <span>Add Dialogue Line</span>
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {project.multiSpeakerLines.map((line, idx) => (
            <div key={line.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-[#8E88A6]">#{idx + 1}</span>
                  <select
                    aria-label={`Line ${idx + 1} speaker role`}
                    value={line.role}
                    onChange={(e) =>
                      updateLine(line.id, { role: e.target.value as CharacterRole })
                    }
                    className="rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1.5 text-xs text-white"
                  >
                    {CHARACTER_ROLES.map((role) => {
                      const m = project.multiSpeakerCast.find((c) => c.role === role);
                      return (
                        <option key={role} value={role}>
                          {role} ({m?.characterName ?? role})
                        </option>
                      );
                    })}
                  </select>

                  <select
                    aria-label={`Line ${idx + 1} emotion`}
                    value={line.emotion}
                    onChange={(e) =>
                      updateLine(line.id, { emotion: e.target.value as EmotionStyle })
                    }
                    className="rounded-md border border-white/[0.1] bg-[#0D0B14] px-2.5 py-1.5 text-xs text-white"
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

                  <label className="inline-flex items-center gap-1.5 text-xs text-[#C8C3DA] ml-1">
                    <input
                      type="checkbox"
                      checked={line.whisper}
                      onChange={(e) =>
                        updateLine(line.id, { whisper: e.target.checked })
                      }
                      className="accent-violet-600"
                    />
                    <span>Whisper</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-[#8E88A6] flex items-center gap-1.5">
                    <span>Pause (ms)</span>
                    <input
                      type="number"
                      min={0}
                      max={3000}
                      step={50}
                      value={line.pauseAfterMs}
                      onChange={(e) =>
                        updateLine(line.id, {
                          pauseAfterMs: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-16 rounded border border-white/[0.1] bg-[#0D0B14] px-2 py-1 text-xs font-mono text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => deleteLine(line.id)}
                    aria-label={`Delete dialogue line ${idx + 1}`}
                    className="rounded p-1.5 text-[#8E88A6] hover:text-red-400 hover:bg-red-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                aria-label={`Line ${idx + 1} Hindi dialogue`}
                rows={2}
                value={line.text}
                onChange={(e) => updateLine(line.id, { text: e.target.value })}
                placeholder="पात्र का हिंदी संवाद यहाँ लिखें..."
                className="hindi-prose w-full rounded-lg border border-white/[0.08] bg-[#0D0B14] p-3 text-sm text-white placeholder:text-[#5F5977] focus:border-violet-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
