import React from 'react';
import {
  AudioLines,
  BookmarkCheck,
  Clapperboard,
  FileAudio2,
  Flame,
  KeyRound,
  LayoutDashboard,
  Mic2,
  Settings,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { ApiConnectionState, NavigationTab } from '../types/studio';

interface SidebarProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  connection: ApiConnectionState;
  profileCount: number;
  audioCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'text-to-audio', label: 'Text to Audio', icon: AudioLines },
  { id: 'voice-studio', label: 'Voice Studio', icon: Mic2 },
  { id: 'voice-profiles', label: 'My Voice Profiles', icon: BookmarkCheck },
  { id: 'emotion-director', label: 'Emotion Director', icon: Flame },
  { id: 'scene-editor', label: 'Scene Editor', icon: Clapperboard },
  { id: 'multi-speaker', label: 'Multi-Speaker Studio', icon: Users },
  { id: 'audio-library', label: 'Audio Library', icon: FileAudio2 },
  { id: 'api-settings', label: 'API Settings', icon: KeyRound },
  { id: 'app-settings', label: 'Application Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  connection,
  profileCount,
  audioCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#0F0D16] border-r border-white/[0.08]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}src/assets/images/studio_brand_emblem_1796393350295.jpg`}
            alt="AI Hindi Horror Voice Studio logo"
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover border border-white/10 shrink-0 bg-[#1A1726]"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-white truncate">
              Hindi Horror Studio
            </p>
            <p className="text-[11px] text-[#8E88A6] truncate">
              Voice & Drama Production
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1.5 text-[#A39EB8] hover:text-white hover:bg-white/[0.06]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation list */}
      <nav aria-label="Studio navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const count =
            item.id === 'voice-profiles'
              ? profileCount
              : item.id === 'audio-library'
                ? audioCount
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-violet-600/20 text-violet-200 border border-violet-500/30'
                  : 'text-[#B2ACC7] hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-violet-400' : 'text-[#7D7796]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {count !== null && (
                <span className="text-xs font-mono tabular-nums text-[#8E88A6]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet API connection & model summary */}
      <div className="border-t border-white/[0.08] px-4 py-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#8E88A6]">Gemini API</span>
          <span
            className={
              connection.connected
                ? 'font-medium text-emerald-400'
                : 'font-medium text-amber-400'
            }
          >
            {connection.connected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#8E88A6]">TTS Model</span>
          <span className="font-mono text-[11px] text-[#C8C3DA] truncate max-w-[140px]">
            {connection.activeModel === 'gemini-3.8-flash-tts'
              ? '3.8-flash-tts'
              : '3.8-flash-lite-tts'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onSelectTab('api-settings');
            onCloseMobile();
          }}
          className="mt-1.5 w-full flex items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#161322] px-2.5 py-1.5 text-xs font-medium text-[#C8C3DA] hover:bg-[#1E1A2E] hover:text-white transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Manage API & Model</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
