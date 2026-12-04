import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Download,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  PronunciationEntry,
  VoiceProfile,
} from '../types/studio';
import { exportStudioBackupJson } from '../services/storageService';

interface AppSettingsViewProps {
  settings: AppSettings;
  voiceProfiles: VoiceProfile[];
  pronunciationDict: PronunciationEntry[];
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onSavePronunciation: (entry: PronunciationEntry) => Promise<void>;
  onDeletePronunciation: (id: string) => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export const AppSettingsView: React.FC<AppSettingsViewProps> = ({
  settings,
  voiceProfiles,
  pronunciationDict,
  onUpdateSettings,
  onSavePronunciation,
  onDeletePronunciation,
  onClearAllData,
}) => {
  const [word, setWord] = useState('');
  const [phoneticHint, setPhoneticHint] = useState('');
  const [category, setCategory] = useState<PronunciationEntry['category']>('Place');
  const [notes, setNotes] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const handleAddPronunciation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !phoneticHint.trim()) return;
    await onSavePronunciation({
      id: `pron-${Date.now()}`,
      word: word.trim(),
      phoneticHint: phoneticHint.trim(),
      category,
      notes: notes.trim(),
    });
    setWord('');
    setPhoneticHint('');
    setNotes('');
  };

  const handleDownloadFullBackup = async () => {
    const json = await exportStudioBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hindi-horror-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/[0.08]">
        <h1 className="font-display text-2xl font-semibold text-white">
          Application Settings &amp; Hindi Pronunciation Dictionary
        </h1>
        <p className="text-sm text-[#A39EB8]">
          Configure studio defaults, manage custom Devanagari pronunciation guidance, and back up
          local IndexedDB projects.
        </p>
      </div>

      {/* Hindi Pronunciation Dictionary */}
      <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-400" />
              <span>Hindi Pronunciation Dictionary</span>
            </h2>
            <p className="text-xs text-[#8E88A6] mt-0.5">
              Guides Gemini pronunciation for Indian names, places, dates, and difficult Devanagari
              words—without altering your original Hindi story text.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddPronunciation}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <input
            type="text"
            aria-label="Hindi word"
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder="Devanagari word (e.g., भानगढ़)"
            className="hindi-prose rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white placeholder:text-[#5F5977]"
          />
          <input
            type="text"
            aria-label="Phonetic pronunciation hint"
            value={phoneticHint}
            onChange={(e) => setPhoneticHint(e.target.value)}
            placeholder="Pronunciation guide (e.g., Bhaan-gadh)"
            className="rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white placeholder:text-[#5F5977]"
          />
          <select
            aria-label="Pronunciation category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as PronunciationEntry['category'])
            }
            className="rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white"
          >
            <option value="Name">Hindi Name</option>
            <option value="Place">Place Name</option>
            <option value="Difficult Word">Difficult Word</option>
            <option value="Number / Date">Number / Date</option>
            <option value="Custom">Custom</option>
          </select>
          <input
            type="text"
            aria-label="Optional pronunciation note"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Note (optional)"
            className="rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-xs text-white placeholder:text-[#5F5977]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Entry</span>
          </button>
        </form>

        <div className="divide-y divide-white/[0.06] border-t border-white/[0.08]">
          {pronunciationDict.map((entry) => (
            <div
              key={entry.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="hindi-prose font-semibold text-white text-sm">
                  {entry.word}
                </span>
                <span aria-hidden="true" className="text-[#5F5977]">→</span>
                <span className="font-mono text-violet-300">{entry.phoneticHint}</span>
                <span aria-hidden="true" className="text-[#5F5977]">·</span>
                <span className="text-[#8E88A6]">{entry.category}</span>
                {entry.notes && (
                  <>
                    <span aria-hidden="true" className="text-[#5F5977]">·</span>
                    <span className="text-[#8E88A6]">{entry.notes}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDeletePronunciation(entry.id)}
                aria-label={`Remove pronunciation entry for ${entry.word}`}
                className="self-start sm:self-center rounded p-1.5 text-[#8E88A6] hover:text-red-400 hover:bg-red-950/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Studio Preferences & Local Storage Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Studio Production Defaults
          </h2>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="pref-default-voice" className="text-[#C8C3DA]">
                Default Narrator Voice Profile
              </label>
              <select
                id="pref-default-voice"
                value={settings.defaultVoiceProfileId}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultVoiceProfileId: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-white"
              >
                {voiceProfiles.map((vp) => (
                  <option key={vp.id} value={vp.id}>
                    {vp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pref-mp3-bitrate" className="text-[#C8C3DA]">
                  MP3 Export Bitrate
                </label>
                <select
                  id="pref-mp3-bitrate"
                  value={settings.mp3BitrateKbps}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      mp3BitrateKbps: Number(e.target.value) as 128 | 192 | 320,
                    })
                  }
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-white font-mono"
                >
                  <option value={128}>128 kbps</option>
                  <option value={192}>192 kbps (Recommended)</option>
                  <option value={320}>320 kbps (Broadcast)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="pref-gap-ms" className="text-[#C8C3DA]">
                  Default Paragraph Pause (ms)
                </label>
                <input
                  id="pref-gap-ms"
                  type="number"
                  min={0}
                  max={3000}
                  step={50}
                  value={settings.defaultPauseBetweenParagraphsMs}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      defaultPauseBetweenParagraphsMs: Math.max(
                        0,
                        Number(e.target.value)
                      ),
                    })
                  }
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0D0B14] px-3 py-2 text-white font-mono"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0D0B14] px-3.5 py-2.5 cursor-pointer">
              <div>
                <p className="font-medium text-white">Automatic Project Saving</p>
                <p className="text-[11px] text-[#8E88A6]">
                  Continuously saves Hindi scripts and scene timelines to IndexedDB
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSaveEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    autoSaveEnabled: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-violet-600"
              />
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Local Storage Backup &amp; Reset
          </h2>
          <p className="text-xs text-[#A39EB8] leading-relaxed">
            All voice profiles, story projects, pronunciation rules, and generated WAV audio clips
            are stored privately in your browser&apos;s IndexedDB—never uploaded without your
            consent. Export a JSON backup before clearing browser storage.
          </p>

          <button
            type="button"
            onClick={handleDownloadFullBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#1A1726] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#242036]"
          >
            <Download className="h-4 w-4 text-violet-400" />
            <span>Download Full Studio Backup (JSON)</span>
          </button>

          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Danger Zone: Reset Local IndexedDB Studio Storage</span>
            </div>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="rounded-lg border border-red-500/35 bg-red-950/25 px-3.5 py-2 text-xs font-medium text-red-200 hover:bg-red-950/50"
              >
                Clear Local Data &amp; Restore Starter Templates
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAllData();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Confirm Permanent Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-white/[0.1] px-3 py-2 text-xs text-[#C8C3DA]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
