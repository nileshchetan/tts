import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Info,
  Loader2,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GeminiTtsModel, VoiceProfile } from '../types/studio';

interface VoiceProfilesViewProps {
  profiles: VoiceProfile[];
  activeModel: GeminiTtsModel;
  onCreateNew: () => void;
  onEditProfile: (profile: VoiceProfile) => void;
  onRenameProfile: (id: string, newName: string) => Promise<void>;
  onDuplicateProfile: (profile: VoiceProfile) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onToggleFavorite: (profile: VoiceProfile) => Promise<void>;
  onImportProfiles: (imported: VoiceProfile[]) => Promise<void>;
  onPreviewProfile: (profile: VoiceProfile) => Promise<void>;
}

export const VoiceProfilesView: React.FC<VoiceProfilesViewProps> = ({
  profiles,
  activeModel,
  onCreateNew,
  onEditProfile,
  onRenameProfile,
  onDuplicateProfile,
  onDeleteProfile,
  onToggleFavorite,
  onImportProfiles,
  onPreviewProfile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'male' | 'female'>('all');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filterMode === 'favorites' && !p.isFavorite) return false;
      if (filterMode === 'male' && p.gender !== 'Indian Male') return false;
      if (filterMode === 'female' && p.gender !== 'Indian Female') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.gender.toLowerCase().includes(q) ||
        p.accent.toLowerCase().includes(q) ||
        p.characters.some((c) => c.toLowerCase().includes(q)) ||
        p.voiceDesignPrompt.toLowerCase().includes(q)
      );
    });
  }, [profiles, search, filterMode]);

  const handleExportJson = (subset: VoiceProfile[], filename: string) => {
    const payload = JSON.stringify(
      {
        schemaVersion: 1,
        type: 'hindi-horror-voice-profiles',
        exportedAt: new Date().toISOString(),
        profiles: subset,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const parsed = JSON.parse(await file.text());
      const list: VoiceProfile[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.profiles)
          ? parsed.profiles
          : [];
      if (list.length === 0) {
        setNotice('No valid voice profile records found in that JSON file.');
        return;
      }
      await onImportProfiles(list);
      setNotice(`Imported ${list.length} voice profile${list.length > 1 ? 's' : ''} into IndexedDB.`);
    } catch {
      setNotice('Invalid JSON file. Please choose a Voice Profile backup JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCommitRename = async (id: string) => {
    if (renameDraft.trim()) {
      await onRenameProfile(id, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handlePreview = async (vp: VoiceProfile) => {
    setPreviewingId(vp.id);
    setNotice(null);
    try {
      await onPreviewProfile(vp);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setPreviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Permanent Voice Profile Library
          </h1>
          <p className="text-sm text-[#A39EB8]">
            {profiles.length} local Indian narrator profiles · Stored in IndexedDB and preserved
            across model changes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleExportJson(
                profiles,
                `voice-profiles-backup-${new Date().toISOString().slice(0, 10)}.json`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export All JSON</span>
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Voice Profile</span>
          </button>
        </div>
      </div>

      {/* Backup & Model Safety Notice */}
      <div className="rounded-xl border border-white/[0.08] bg-[#161322] px-4 py-3 text-xs text-[#B7B2CC] flex items-start gap-2.5">
        <Info className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
        <p>
          Profiles live permanently in your browser&apos;s IndexedDB database and are never
          overwritten when changing Gemini models. Clearing browser site storage will remove local
          profiles—use <strong className="text-white">Export All JSON</strong> periodically to keep
          a backup.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-violet-500/30 bg-violet-950/30 px-4 py-3 text-xs text-violet-200"
        >
          {notice}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#7D7796] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search voice profiles"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search narrator name, trait, or Hindi accent..."
            className="w-full rounded-lg border border-white/[0.1] bg-[#13111C] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#68627F] focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#13111C] border border-white/[0.08]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'male', label: 'Indian Male' },
              { id: 'female', label: 'Indian Female' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterMode === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'text-[#A39EB8] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Profiles Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-10 text-center space-y-3">
          <p className="text-sm text-[#A39EB8]">No voice profiles match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilterMode('all');
            }}
            className="text-xs font-medium text-violet-400 hover:text-violet-300"
          >
            Clear search &amp; filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((vp) => {
            const activeVoiceSpeaker =
              vp.modelSettings[activeModel]?.preferredSpeakerVoice ?? 'Charon';

            return (
              <article
                key={vp.id}
                className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {renamingId === vp.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            aria-label="Rename voice profile"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRename(vp.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="flex-1 rounded border border-violet-500 bg-[#0D0B14] px-2.5 py-1 text-sm text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitRename(vp.id)}
                            className="rounded bg-violet-600 px-2.5 py-1 text-xs text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <h2 className="font-display text-base font-semibold text-white truncate">
                          {vp.name}
                        </h2>
                      )}
                      <p className="text-xs text-[#8E88A6] mt-0.5">
                        {vp.gender} · {vp.age} · {vp.accent}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(vp)}
                      aria-label={
                        vp.isFavorite
                          ? `Remove ${vp.name} from favorites`
                          : `Favorite ${vp.name}`
                      }
                      className={`p-1.5 rounded-md transition-colors ${
                        vp.isFavorite
                          ? 'text-amber-400 bg-amber-500/10'
                          : 'text-[#68627F] hover:text-amber-300'
                      }`}
                    >
                      <Star className="h-4 w-4" fill={vp.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <p className="text-xs text-[#C6C2D6] leading-relaxed line-clamp-3">
                    {vp.voiceDesignPrompt}
                  </p>

                  {/* Universal vs Model-specific summary (unboxed typographic metadata) */}
                  <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                    <div>
                      <span className="text-[#7D7796]">Universal traits: </span>
                      <span className="text-[#C8C3DA]">
                        Pitch {vp.controls.pitch > 0 ? `+${vp.controls.pitch}` : vp.controls.pitch} · Speed{' '}
                        {vp.controls.speakingSpeed.toFixed(2)}x · Depth {vp.controls.vocalDepth}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[#7D7796]">Speaker ({activeModel === 'gemini-3.8-flash-tts' ? 'Flash' : 'Lite'}): </span>
                      <span className="font-mono text-violet-300">{activeVoiceSpeaker}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                  <button
                    type="button"
                    disabled={previewingId === vp.id}
                    onClick={() => handlePreview(vp)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-violet-600/20 border border-violet-500/35 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600 hover:text-white disabled:opacity-50 transition-colors"
                  >
                    {previewingId === vp.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>{previewingId === vp.id ? 'Synthesizing...' : 'Preview'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditProfile(vp)}
                      className="rounded-md px-2.5 py-1.5 text-xs text-[#C8C3DA] hover:text-white hover:bg-white/[0.06]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(vp.id);
                        setRenameDraft(vp.name);
                      }}
                      aria-label={`Rename ${vp.name}`}
                      className="rounded-md p-1.5 text-[#8E88A6] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProfile(vp)}
                      aria-label={`Duplicate ${vp.name}`}
                      className="rounded-md p-1.5 text-[#8E88A6] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportJson([vp], `${vp.name.toLowerCase().replace(/\s+/g, '-')}.json`)
                      }
                      aria-label={`Export ${vp.name} JSON`}
                      className="rounded-md p-1.5 text-[#8E88A6] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(vp.id)}
                        aria-label={`Delete ${vp.name}`}
                        className="rounded-md p-1.5 text-[#8E88A6] hover:text-red-400 hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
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
