import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Menu, Plus } from 'lucide-react';
import type {
  ApiConnectionState,
  ApiUsageEntry,
  AppSettings,
  AudioAsset,
  EmotionDirectionConfig,
  EmotionStyle,
  GeminiTtsModel,
  NavigationTab,
  Project,
  PronunciationEntry,
  SceneBlock,
  VoiceProfile,
} from './types/studio';
import {
  clearAllLocalStudioData,
  deleteAudioAsset,
  deleteProject,
  deletePronunciationEntry,
  deleteVoiceProfile,
  initializeStudioStorage,
  saveAppSettings,
  saveAudioAsset,
  saveProject,
  savePronunciationEntry,
  saveUsageLog,
  saveVoiceProfile,
} from './services/storageService';
import {
  base64ToArrayBuffer,
  connectByokApiKey,
  disconnectByokSession,
  fetchAuthStatus,
  requestDirectorAnalysis,
  requestDualSpeakerTts,
  requestSingleSpeakerTts,
  StudioApiError,
  verifyConnection,
} from './services/apiClient';
import {
  DEFAULT_APP_SETTINGS,
  SAMPLE_HORROR_PARAGRAPHS,
} from './services/seedData';
import {
  analyzeStoryMetrics,
  chunkTextForTts,
  syncParagraphsToScenes,
} from './utils/storyParser';
import {
  buildPerformanceStyleInstruction,
  EMOTION_CATALOG,
  prepareTextForModel,
  sceneToEmotionConfig,
} from './utils/voicePromptBuilder';
import { concatWavClips } from './utils/audioCodec';

import { ApiKeySetupScreen } from './components/ApiKeySetupScreen';
import { Sidebar } from './components/Sidebar';
import { AudioPlayerDock } from './components/AudioPlayerDock';
import { DashboardView } from './components/DashboardView';
import { TextToAudioView } from './components/TextToAudioView';
import { VoiceStudioView } from './components/VoiceStudioView';
import { VoiceProfilesView } from './components/VoiceProfilesView';
import { EmotionDirectorView } from './components/EmotionDirectorView';
import { SceneEditorView } from './components/SceneEditorView';
import { MultiSpeakerView } from './components/MultiSpeakerView';
import { AudioLibraryView } from './components/AudioLibraryView';
import { ApiSettingsView } from './components/ApiSettingsView';
import { AppSettingsView } from './components/AppSettingsView';

const ALL_EMOTIONS: ReadonlySet<string> = new Set(
  Object.values(EMOTION_CATALOG).flat()
);

const TAB_LABELS: Record<NavigationTab, string> = {
  dashboard: 'Dashboard',
  'text-to-audio': 'Text to Audio',
  'voice-studio': 'Voice Studio',
  'voice-profiles': 'My Voice Profiles',
  'emotion-director': 'Emotion Director',
  'scene-editor': 'Scene Editor',
  'multi-speaker': 'Multi-Speaker Studio',
  'audio-library': 'Audio Library',
  'api-settings': 'API Settings',
  'app-settings': 'Application Settings',
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Explicit setup screen toggle (Mode B or ?view=setup)
  const [forceSetupScreen, setForceSetupScreen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'setup';
  });

  const [connection, setConnection] = useState<ApiConnectionState>({
    connected: false,
    mode: 'disconnected',
    serverSecretConfigured: false,
    maskedKey: null,
    activeModel: 'gemini-3.8-flash-tts',
    lastVerifiedAt: null,
    errorMessage: null,
  });

  const [voiceProfiles, setVoiceProfiles] = useState<VoiceProfile[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);
  const [pronunciationDict, setPronunciationDict] = useState<PronunciationEntry[]>([]);
  const [usageLogs, setUsageLogs] = useState<ApiUsageEntry[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  const [editingProfile, setEditingProfile] = useState<VoiceProfile | null>(null);
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);
  const [selectedLibraryAssetId, setSelectedLibraryAssetId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [generationProgress, setGenerationProgress] = useState({
    active: false,
    label: '',
    current: 0,
    total: 0,
  });

  const autoSaveTimerRef = useRef<number | null>(null);

  // Boot: load IndexedDB studio state + check backend Gemini API auth status
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const [storage, auth] = await Promise.all([
          initializeStudioStorage(),
          fetchAuthStatus().catch(() => ({
            connected: false,
            mode: 'disconnected' as const,
            serverSecretConfigured: false,
            staticHostMode: true,
            maskedKey: null,
            supportedModels: [
              'gemini-3.8-flash-tts',
              'gemini-3.8-flash-lite-tts',
            ] as GeminiTtsModel[],
          })),
        ]);

        if (cancelled) return;

        setVoiceProfiles(storage.voiceProfiles);
        setProjects(storage.projects);
        setActiveProjectId(storage.projects[0]?.id ?? '');
        setAudioAssets(storage.audioAssets);
        setPronunciationDict(storage.pronunciationDict);
        setUsageLogs(storage.usageLogs);
        setAppSettings(storage.settings);

        setConnection((prev) => ({
          ...prev,
          connected: auth.connected,
          mode: auth.mode,
          serverSecretConfigured: auth.serverSecretConfigured,
          staticHostMode: Boolean(auth.staticHostMode),
          maskedKey: auth.maskedKey,
          activeModel: storage.settings.defaultModel || 'gemini-3.8-flash-tts',
          lastVerifiedAt: auth.connected ? new Date().toISOString() : null,
          errorMessage: null,
        }));
      } finally {
        if (!cancelled) setBooting(false);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const playingAsset = useMemo(
    () => audioAssets.find((a) => a.id === playingAssetId) ?? null,
    [audioAssets, playingAssetId]
  );

  const recordUsage = useCallback(async (entry: Omit<ApiUsageEntry, 'id' | 'timestamp'>) => {
    const fullEntry: ApiUsageEntry = {
      ...entry,
      id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setUsageLogs((prev) => [fullEntry, ...prev].slice(0, 100));
    await saveUsageLog(fullEntry).catch(() => {});
  }, []);

  // =========================================================================
  // API KEY CONNECTION HANDLERS
  // =========================================================================

  const handleConnectByokKey = async (apiKey: string) => {
    const start = Date.now();
    try {
      const res = await connectByokApiKey(apiKey);
      setConnection((prev) => ({
        ...prev,
        connected: true,
        mode: 'user-byok-session',
        maskedKey: res.maskedKey,
        lastVerifiedAt: new Date().toISOString(),
        errorMessage: null,
      }));
      setForceSetupScreen(false);
      await recordUsage({
        endpoint: 'verify',
        model: connection.activeModel,
        status: 'success',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to verify API key.';
      await recordUsage({
        endpoint: 'verify',
        model: connection.activeModel,
        status:
          err instanceof StudioApiError && err.code === 'QUOTA_EXCEEDED'
            ? 'quota_error'
            : 'auth_error',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
        errorDetail: message,
      });
      throw err;
    }
  };

  const handleVerifyActiveConnection = async () => {
    const start = Date.now();
    try {
      const res = await verifyConnection();
      setConnection((prev) => ({
        ...prev,
        connected: true,
        mode: res.mode,
        maskedKey: res.maskedKey,
        lastVerifiedAt: res.verifiedAt,
        errorMessage: null,
      }));
      setForceSetupScreen(false);
      await recordUsage({
        endpoint: 'verify',
        model: connection.activeModel,
        status: 'success',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection verification failed.';
      setConnection((prev) => ({ ...prev, errorMessage: message }));
      await recordUsage({
        endpoint: 'verify',
        model: connection.activeModel,
        status: 'auth_error',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
        errorDetail: message,
      });
      throw err;
    }
  };

  const handleDisconnectByok = async () => {
    const res = await disconnectByokSession();
    const refreshed = await fetchAuthStatus();
    setConnection((prev) => ({
      ...prev,
      connected: refreshed.connected,
      mode: refreshed.mode,
      serverSecretConfigured: res.serverSecretConfigured,
      maskedKey: refreshed.maskedKey,
      errorMessage: null,
    }));
    if (!refreshed.connected) {
      setForceSetupScreen(true);
    }
  };

  const handleChangeModel = async (model: GeminiTtsModel) => {
    // Switching models NEVER modifies or deletes any saved VoiceProfile!
    setConnection((prev) => ({ ...prev, activeModel: model }));
    const nextSettings: AppSettings = { ...appSettings, defaultModel: model };
    setAppSettings(nextSettings);
    await saveAppSettings(nextSettings);
    if (activeProject) {
      const updated = {
        ...activeProject,
        modelName: model,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      await saveProject(updated);
    }
  };

  // =========================================================================
  // PROJECT MANAGEMENT & AUTO-SAVE
  // =========================================================================

  const persistProject = useCallback(async (project: Project) => {
    await saveProject(project);
    setLastSavedAt(new Date().toISOString());
  }, []);

  const handleUpdateProject = useCallback(
    (updatedRaw: Project) => {
      const syncedScenes = syncParagraphsToScenes(
        updatedRaw.originalText,
        updatedRaw.scenes,
        updatedRaw.selectedVoiceProfileId,
        'Paranormal suspense'
      );
      const updated: Project = { ...updatedRaw, scenes: syncedScenes };
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

      if (appSettings.autoSaveEnabled) {
        if (autoSaveTimerRef.current) {
          window.clearTimeout(autoSaveTimerRef.current);
        }
        autoSaveTimerRef.current = window.setTimeout(() => {
          persistProject(updated).catch(() => {});
        }, 700);
      }
    },
    [appSettings.autoSaveEnabled, persistProject]
  );

  const handleCreateProject = async (preset: 'horror' | 'podcast' | 'blank') => {
    const now = new Date().toISOString();
    const defaultVoiceId =
      appSettings.defaultVoiceProfileId || voiceProfiles[0]?.id || 'vp-raat-kahaniwala';
    const podcastVoiceId =
      voiceProfiles.find((v) => v.id === 'vp-aarav-podcast')?.id ?? defaultVoiceId;

    const text =
      preset === 'horror'
        ? SAMPLE_HORROR_PARAGRAPHS.slice(0, 4).join('\n\n')
        : preset === 'podcast'
          ? 'नमस्कार दोस्तों, आज के इस ख़ास एपिसोड में हम भारत की सबसे रहस्यमयी लोककथा के पीछे के सच को जानने वाले हैं।\n\nक्या यह सिर्फ़ एक अफ़वाह थी, या आज भी उन पुराने खंडहरों में कुछ अनकहा मौजूद है?'
          : '';

    const chosenVoice = preset === 'podcast' ? podcastVoiceId : defaultVoiceId;
    const baseName =
      preset === 'horror'
        ? `नई हॉरर कहानी #${projects.length + 1}`
        : preset === 'podcast'
          ? `नया हिंदी पॉडकास्ट #${projects.length + 1}`
          : `Untitled Hindi Script #${projects.length + 1}`;

    const newProject: Project = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: baseName,
      category:
        preset === 'podcast'
          ? 'Podcast'
          : preset === 'horror'
            ? 'Horror Narration'
            : 'Emotional Story',
      originalText: text,
      selectedVoiceProfileId: chosenVoice,
      modelName: connection.activeModel,
      scenes: syncParagraphsToScenes(
        text,
        [],
        chosenVoice,
        preset === 'podcast' ? 'Curious' : 'Paranormal suspense'
      ),
      multiSpeakerCast: activeProject?.multiSpeakerCast ?? [
        { role: 'Narrator', characterName: 'Narrator', voiceProfileId: defaultVoiceId },
        { role: 'Male Character', characterName: 'Rohan', voiceProfileId: podcastVoiceId },
        {
          role: 'Female Character',
          characterName: 'Meera',
          voiceProfileId:
            voiceProfiles.find((v) => v.gender === 'Indian Female')?.id ?? defaultVoiceId,
        },
        {
          role: 'Ghost',
          characterName: 'Chhaya',
          voiceProfileId:
            voiceProfiles.find((v) => v.id === 'vp-chhaya-ghost')?.id ?? defaultVoiceId,
        },
        { role: 'Child Character', characterName: 'Child', voiceProfileId: defaultVoiceId },
        {
          role: 'Elderly Character',
          characterName: 'Pandit Ji',
          voiceProfileId:
            voiceProfiles.find((v) => v.age === 'Elderly')?.id ?? defaultVoiceId,
        },
      ],
      multiSpeakerLines: [],
      generatedAudioIds: [],
      createdAt: now,
      updatedAt: now,
    };

    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
    await saveProject(newProject);
    setActiveTab('text-to-audio');
  };

  const handleDuplicateProject = async (projectId: string) => {
    const source = projects.find((p) => p.id === projectId);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: Project = {
      ...source,
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (Copy)`,
      scenes: source.scenes.map((s, i) => ({
        ...s,
        id: `scene-${Date.now()}-${i}`,
        audioAssetId: undefined,
        status: 'idle',
      })),
      generatedAudioIds: [],
      latestMergedAudioId: undefined,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    await saveProject(copy);
  };

  const handleDeleteProject = async (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setActiveProjectId(remaining[0]?.id ?? '');
    }
    await deleteProject(projectId);
  };

  // =========================================================================
  // VOICE PROFILE MANAGEMENT (PERMANENT INDEXEDDB)
  // =========================================================================

  const handleSaveVoiceProfile = async (profile: VoiceProfile) => {
    await saveVoiceProfile(profile);
    setVoiceProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      return exists
        ? prev.map((p) => (p.id === profile.id ? profile : p))
        : [profile, ...prev];
    });
    setEditingProfile(null);
  };

  const handleRenameVoiceProfile = async (id: string, newName: string) => {
    const target = voiceProfiles.find((v) => v.id === id);
    if (!target) return;
    const updated: VoiceProfile = {
      ...target,
      name: newName,
      updatedAt: new Date().toISOString(),
    };
    await saveVoiceProfile(updated);
    setVoiceProfiles((prev) => prev.map((v) => (v.id === id ? updated : v)));
  };

  const handleDuplicateVoiceProfile = async (profile: VoiceProfile) => {
    const now = new Date().toISOString();
    const copy: VoiceProfile = {
      ...profile,
      id: `vp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${profile.name} (Copy)`,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
    };
    await saveVoiceProfile(copy);
    setVoiceProfiles((prev) => [copy, ...prev]);
  };

  const handleDeleteVoiceProfile = async (id: string) => {
    if (voiceProfiles.length <= 1) return;
    await deleteVoiceProfile(id);
    setVoiceProfiles((prev) => prev.filter((v) => v.id !== id));
  };

  const handleToggleFavoriteVoice = async (profile: VoiceProfile) => {
    const updated: VoiceProfile = {
      ...profile,
      isFavorite: !profile.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    await saveVoiceProfile(updated);
    setVoiceProfiles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
  };

  const handleImportVoiceProfiles = async (imported: VoiceProfile[]) => {
    for (const raw of imported) {
      if (!raw || typeof raw.name !== 'string') continue;
      const normalized: VoiceProfile = {
        ...raw,
        id: raw.id || `vp-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
      };
      await saveVoiceProfile(normalized);
    }
    const fresh = await initializeStudioStorage();
    setVoiceProfiles(fresh.voiceProfiles);
  };

  // =========================================================================
  // REAL GEMINI TTS SYNTHESIS ENGINE (SINGLE, SEGMENTED LONG-FORM, MULTI-SPEAKER)
  // =========================================================================

  const addAndPlayAudioAsset = useCallback(async (asset: AudioAsset) => {
    await saveAudioAsset(asset);
    setAudioAssets((prev) => [asset, ...prev]);
    setSelectedLibraryAssetId(asset.id);
    setPlayingAssetId(asset.id);
  }, []);

  const synthesizeChunkedText = async (params: {
    text: string;
    voiceProfile: VoiceProfile;
    emotionConfig: EmotionDirectionConfig;
    speakingSpeed?: number;
    pitchPreference?: number;
    sceneStyleNote?: string;
    pauseBeforeMs?: number;
    pauseAfterMs?: number;
    requestTag: string;
  }): Promise<{ wavBuffer: ArrayBuffer; durationSeconds: number; sampleRate: number }> => {
    const model = connection.activeModel;
    const prebuiltVoice =
      params.voiceProfile.modelSettings[model]?.preferredSpeakerVoice ?? 'Charon';

    const styleInstruction = buildPerformanceStyleInstruction({
      voiceProfile: params.voiceProfile,
      emotionConfig: params.emotionConfig,
      speakingSpeed: params.speakingSpeed,
      pitchPreference: params.pitchPreference,
      sceneStyleNote: params.sceneStyleNote,
      pronunciationEntries: pronunciationDict,
      storyText: params.text,
      model,
    });

    const preparedText = prepareTextForModel(params.text, model);
    const chunks = chunkTextForTts(preparedText, 1300);

    const renderedClips: Array<{
      wavBytes: Uint8Array;
      pauseBeforeMs?: number;
      pauseAfterMs?: number;
    }> = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const estSec = analyzeStoryMetrics(
        chunk,
        params.speakingSpeed ?? params.voiceProfile.controls.speakingSpeed
      ).estimatedDurationSec;

      const start = Date.now();
      try {
        const res = await requestSingleSpeakerTts({
          model,
          text: chunk,
          styleInstruction,
          voiceName: prebuiltVoice,
          requestId: `${params.requestTag}-c${i}-${Date.now()}`,
        });

        const wavBuf = base64ToArrayBuffer(res.audioBase64);
        renderedClips.push({
          wavBytes: new Uint8Array(wavBuf),
          pauseBeforeMs: i === 0 ? params.pauseBeforeMs ?? 0 : 0,
          pauseAfterMs: i === chunks.length - 1 ? params.pauseAfterMs ?? 0 : 220,
        });

        await recordUsage({
          endpoint: 'tts',
          model,
          status: 'success',
          estimatedDurationSec: estSec,
          actualDurationSec: res.durationSeconds,
          generationMs: res.generationMs,
        });
      } catch (err) {
        const isQuota = err instanceof StudioApiError && err.code === 'QUOTA_EXCEEDED';
        const isAuth = err instanceof StudioApiError && err.code === 'INVALID_API_KEY';
        const isModel = err instanceof StudioApiError && err.code === 'MODEL_UNAVAILABLE';
        await recordUsage({
          endpoint: 'tts',
          model,
          status: isQuota
            ? 'quota_error'
            : isAuth
              ? 'auth_error'
              : isModel
                ? 'model_error'
                : 'error',
          estimatedDurationSec: estSec,
          generationMs: Date.now() - start,
          errorDetail: err instanceof Error ? err.message : 'TTS generation failed',
        });
        throw err;
      }
    }

    if (
      renderedClips.length === 1 &&
      !renderedClips[0].pauseBeforeMs &&
      !renderedClips[0].pauseAfterMs
    ) {
      const single = renderedClips[0].wavBytes;
      const merged = concatWavClips([{ wavBytes: single }]);
      return {
        wavBuffer: merged.wavBytes.buffer as ArrayBuffer,
        durationSeconds: Math.round(merged.durationSeconds * 100) / 100,
        sampleRate: merged.sampleRate,
      };
    }

    const merged = concatWavClips(renderedClips);
    return {
      wavBuffer: merged.wavBytes.buffer as ArrayBuffer,
      durationSeconds: Math.round(merged.durationSeconds * 100) / 100,
      sampleRate: merged.sampleRate,
    };
  };

  const handleGenerateScene = async (sceneIndex: number) => {
    if (!activeProject) return;
    const scene = activeProject.scenes[sceneIndex];
    if (!scene) return;

    const voiceProfile =
      voiceProfiles.find((v) => v.id === scene.voiceProfileId) ??
      voiceProfiles.find((v) => v.id === activeProject.selectedVoiceProfileId) ??
      voiceProfiles[0];
    if (!voiceProfile) throw new Error('No voice profile available.');

    const markStatus = (patch: Partial<SceneBlock>) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                scenes: p.scenes.map((s) =>
                  s.id === scene.id ? { ...s, ...patch } : s
                ),
              }
            : p
        )
      );
    };

    markStatus({ status: 'generating', errorMessage: undefined });

    try {
      const rendered = await synthesizeChunkedText({
        text: scene.originalText,
        voiceProfile,
        emotionConfig: sceneToEmotionConfig(scene),
        speakingSpeed: scene.speakingSpeed,
        pitchPreference: scene.pitchPreference,
        sceneStyleNote: scene.speakingStyle,
        pauseBeforeMs: scene.pauseBeforeMs,
        pauseAfterMs: scene.pauseAfterMs,
        requestTag: `scene-${scene.id}`,
      });

      const prebuiltVoice =
        voiceProfile.modelSettings[connection.activeModel]?.preferredSpeakerVoice ??
        'Charon';

      const asset: AudioAsset = {
        id: `audio-sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: activeProject.id,
        sceneId: scene.id,
        title: `${activeProject.name} — Scene ${sceneIndex + 1} (${scene.emotion})`,
        model: connection.activeModel,
        voiceProfileName: voiceProfile.name,
        prebuiltVoice,
        mimeType: 'audio/wav',
        durationSeconds: rendered.durationSeconds,
        sampleRate: rendered.sampleRate,
        byteLength: rendered.wavBuffer.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: false,
        audioData: rendered.wavBuffer,
      };

      await addAndPlayAudioAsset(asset);

      const updatedProject: Project = {
        ...activeProject,
        scenes: activeProject.scenes.map((s) =>
          s.id === scene.id
            ? { ...s, status: 'ready', audioAssetId: asset.id, errorMessage: undefined }
            : s
        ),
        generatedAudioIds: [asset.id, ...activeProject.generatedAudioIds],
        updatedAt: new Date().toISOString(),
      };

      setProjects((prev) =>
        prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
      );
      await persistProject(updatedProject);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Scene generation failed.';
      markStatus({ status: 'error', errorMessage: msg });
      throw err;
    }
  };

  const handleGenerateFullStory = async () => {
    if (!activeProject || activeProject.scenes.length === 0) return;

    const total = activeProject.scenes.length;
    setGenerationProgress({
      active: true,
      label: `Synthesizing ${total} Hindi storytelling scenes in order...`,
      current: 0,
      total,
    });

    const stitchedClips: Array<{ wavBytes: Uint8Array }> = [];
    let workingProject: Project = { ...activeProject };

    try {
      for (let i = 0; i < workingProject.scenes.length; i++) {
        const scene = workingProject.scenes[i];
        setGenerationProgress({
          active: true,
          label: `Scene ${i + 1}/${total}: ${scene.emotion}${
            scene.whisper ? ' (Whisper)' : ''
          }`,
          current: i,
          total,
        });

        const voiceProfile =
          voiceProfiles.find((v) => v.id === scene.voiceProfileId) ??
          voiceProfiles.find((v) => v.id === workingProject.selectedVoiceProfileId) ??
          voiceProfiles[0];

        const rendered = await synthesizeChunkedText({
          text: scene.originalText,
          voiceProfile,
          emotionConfig: sceneToEmotionConfig(scene),
          speakingSpeed: scene.speakingSpeed,
          pitchPreference: scene.pitchPreference,
          sceneStyleNote: scene.speakingStyle,
          pauseBeforeMs: scene.pauseBeforeMs,
          pauseAfterMs: scene.pauseAfterMs,
          requestTag: `full-${workingProject.id}-s${i}`,
        });

        const prebuiltVoice =
          voiceProfile.modelSettings[connection.activeModel]?.preferredSpeakerVoice ??
          'Charon';

        // Save intermediate scene segment so individual regeneration always works
        const segmentAsset: AudioAsset = {
          id: `audio-seg-${Date.now()}-${i}`,
          projectId: workingProject.id,
          sceneId: scene.id,
          title: `${workingProject.name} — Scene ${i + 1}`,
          model: connection.activeModel,
          voiceProfileName: voiceProfile.name,
          prebuiltVoice,
          mimeType: 'audio/wav',
          durationSeconds: rendered.durationSeconds,
          sampleRate: rendered.sampleRate,
          byteLength: rendered.wavBuffer.byteLength,
          createdAt: new Date().toISOString(),
          isEditedCopy: false,
          audioData: rendered.wavBuffer,
        };

        await saveAudioAsset(segmentAsset);
        setAudioAssets((prev) => [segmentAsset, ...prev]);

        stitchedClips.push({ wavBytes: new Uint8Array(rendered.wavBuffer) });

        workingProject = {
          ...workingProject,
          scenes: workingProject.scenes.map((s) =>
            s.id === scene.id
              ? { ...s, status: 'ready', audioAssetId: segmentAsset.id, errorMessage: undefined }
              : s
          ),
          generatedAudioIds: [segmentAsset.id, ...workingProject.generatedAudioIds],
          updatedAt: new Date().toISOString(),
        };

        setProjects((prev) =>
          prev.map((p) => (p.id === workingProject.id ? workingProject : p))
        );
        await persistProject(workingProject);
      }

      // Stitch all ordered segments into one seamless master WAV
      const merged = concatWavClips(stitchedClips);
      const leadVoice =
        voiceProfiles.find((v) => v.id === workingProject.selectedVoiceProfileId) ??
        voiceProfiles[0];

      const masterAsset: AudioAsset = {
        id: `audio-master-${Date.now()}`,
        projectId: workingProject.id,
        title: `${workingProject.name} — Full Story Master`,
        model: connection.activeModel,
        voiceProfileName: leadVoice?.name ?? 'Narrator',
        prebuiltVoice:
          leadVoice?.modelSettings[connection.activeModel]?.preferredSpeakerVoice ?? 'Charon',
        mimeType: 'audio/wav',
        durationSeconds: Math.round(merged.durationSeconds * 100) / 100,
        sampleRate: merged.sampleRate,
        byteLength: merged.wavBytes.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: false,
        audioData: merged.wavBytes.buffer as ArrayBuffer,
      };

      await addAndPlayAudioAsset(masterAsset);

      workingProject = {
        ...workingProject,
        latestMergedAudioId: masterAsset.id,
        generatedAudioIds: [masterAsset.id, ...workingProject.generatedAudioIds],
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) =>
        prev.map((p) => (p.id === workingProject.id ? workingProject : p))
      );
      await persistProject(workingProject);

      setGenerationProgress({
        active: false,
        label: 'Complete',
        current: total,
        total,
      });
    } catch (err) {
      setGenerationProgress({
        active: false,
        label: '',
        current: 0,
        total: 0,
      });
      // Always preserve project state & any completed intermediate segments on quota/API errors
      await persistProject(workingProject).catch(() => {});
      throw err;
    }
  };

  const handlePreviewVoice = async (profile: VoiceProfile, sampleText: string) => {
    const rendered = await synthesizeChunkedText({
      text: sampleText,
      voiceProfile: profile,
      emotionConfig: {
        primaryEmotion: profile.defaultEmotion,
        secondaryEmotion: '',
        intensity: profile.controls.emotionalIntensity,
        whisper: profile.controls.whisperIntensity >= 70,
        breathingDirection: 'Natural',
        customDirectorNote: 'Natural Indian Hindi voice profile audition.',
      },
      requestTag: `preview-${profile.id}`,
    });

    const asset: AudioAsset = {
      id: `audio-prev-${Date.now()}`,
      projectId: activeProject?.id ?? 'preview',
      title: `Voice Preview — ${profile.name}`,
      model: connection.activeModel,
      voiceProfileName: profile.name,
      prebuiltVoice:
        profile.modelSettings[connection.activeModel]?.preferredSpeakerVoice ?? 'Charon',
      mimeType: 'audio/wav',
      durationSeconds: rendered.durationSeconds,
      sampleRate: rendered.sampleRate,
      byteLength: rendered.wavBuffer.byteLength,
      createdAt: new Date().toISOString(),
      isEditedCopy: false,
      audioData: rendered.wavBuffer,
    };

    await addAndPlayAudioAsset(asset);
  };

  const handleAuditionEmotion = async (params: {
    voiceProfile: VoiceProfile;
    emotionConfig: EmotionDirectionConfig;
    text: string;
  }) => {
    const rendered = await synthesizeChunkedText({
      text: params.text,
      voiceProfile: params.voiceProfile,
      emotionConfig: params.emotionConfig,
      requestTag: `emotion-audition`,
    });

    const asset: AudioAsset = {
      id: `audio-emo-${Date.now()}`,
      projectId: activeProject?.id ?? 'audition',
      title: `Emotion Audition — ${params.emotionConfig.primaryEmotion}`,
      model: connection.activeModel,
      voiceProfileName: params.voiceProfile.name,
      prebuiltVoice:
        params.voiceProfile.modelSettings[connection.activeModel]?.preferredSpeakerVoice ??
        'Charon',
      mimeType: 'audio/wav',
      durationSeconds: rendered.durationSeconds,
      sampleRate: rendered.sampleRate,
      byteLength: rendered.wavBuffer.byteLength,
      createdAt: new Date().toISOString(),
      isEditedCopy: false,
      audioData: rendered.wavBuffer,
    };

    await addAndPlayAudioAsset(asset);
  };

  const handleAutoSuggestEmotions = async () => {
    if (!activeProject || activeProject.scenes.length === 0) {
      return { updatedCount: 0, skippedLocked: 0 };
    }
    const start = Date.now();
    try {
      const { suggestions } = await requestDirectorAnalysis(
        activeProject.scenes.map((s) => s.originalText)
      );

      let updatedCount = 0;
      let skippedLocked = 0;

      const nextScenes = activeProject.scenes.map((scene, idx) => {
        if (scene.userLockedEmotion) {
          skippedLocked++;
          return scene;
        }
        const match = suggestions.find((s) => s.index === idx) ?? suggestions[idx];
        if (!match) return scene;
        updatedCount++;
        const safePrimary = ALL_EMOTIONS.has(match.emotion)
          ? (match.emotion as EmotionStyle)
          : scene.emotion;
        const safeSecondary: EmotionStyle | '' =
          match.secondaryEmotion && ALL_EMOTIONS.has(match.secondaryEmotion)
            ? (match.secondaryEmotion as EmotionStyle)
            : '';
        return {
          ...scene,
          emotion: safePrimary,
          secondaryEmotion: safeSecondary,
          emotionIntensity: Math.max(15, Math.min(98, Math.round(match.emotionIntensity || 72))),
          speakingSpeed: Math.max(0.75, Math.min(1.25, Number(match.speakingSpeed) || 0.94)),
          pitchPreference: Math.max(-6, Math.min(6, Math.round(match.pitchPreference || 0))),
          whisper: Boolean(match.whisper),
          breathingDirection: match.breathingDirection || scene.breathingDirection,
          speakingStyle: match.speakingStyle || scene.speakingStyle,
          pauseBeforeMs: Math.max(0, Math.min(2500, Math.round(match.pauseBeforeMs ?? scene.pauseBeforeMs))),
          pauseAfterMs: Math.max(0, Math.min(3000, Math.round(match.pauseAfterMs ?? scene.pauseAfterMs))),
        };
      });

      const updatedProject: Project = {
        ...activeProject,
        scenes: nextScenes,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) =>
        prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
      );
      await persistProject(updatedProject);

      await recordUsage({
        endpoint: 'voice-director',
        model: 'gemini-4-hydrogen',
        status: 'success',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
      });

      return { updatedCount, skippedLocked };
    } catch (err) {
      await recordUsage({
        endpoint: 'voice-director',
        model: 'gemini-4-hydrogen',
        status: 'error',
        estimatedDurationSec: 0,
        generationMs: Date.now() - start,
        errorDetail: err instanceof Error ? err.message : 'Director failed',
      });
      throw err;
    }
  };

  const handleGenerateMultiSpeaker = async (
    mode: 'native-dual' | 'sequential-merge'
  ) => {
    if (!activeProject) return;
    const validLines = activeProject.multiSpeakerLines.filter((l) => l.text.trim().length > 0);
    if (validLines.length === 0) {
      throw new Error('Add at least one Hindi dialogue line before generating.');
    }

    const resolveCastProfile = (role: string): VoiceProfile => {
      const cast = activeProject.multiSpeakerCast.find((c) => c.role === role);
      return (
        voiceProfiles.find((v) => v.id === cast?.voiceProfileId) ??
        voiceProfiles[0]
      );
    };

    if (mode === 'native-dual') {
      const start = Date.now();
      const uniqueRoles = Array.from(new Set(validLines.map((l) => l.role)));
      if (uniqueRoles.length !== 2) {
        throw new Error(
          'Native dual-speaker Flash TTS requires exactly 2 speakers in your dialogue script.'
        );
      }

      const speakerConfigs = uniqueRoles.map((role) => {
        const cast = activeProject.multiSpeakerCast.find((c) => c.role === role);
        const vp = resolveCastProfile(role);
        return {
          speaker: cast?.characterName || role,
          voiceName:
            vp.modelSettings['gemini-3.8-flash-tts']?.preferredSpeakerVoice ?? 'Charon',
        };
      }) as [
        { speaker: string; voiceName: 'Charon' },
        { speaker: string; voiceName: 'Kore' },
      ];

      const turns = validLines.map((line) => {
        const cast = activeProject.multiSpeakerCast.find((c) => c.role === line.role);
        const vp = resolveCastProfile(line.role);
        return {
          speaker: cast?.characterName || line.role,
          text: line.text.trim(),
          styleInstruction: buildPerformanceStyleInstruction({
            voiceProfile: vp,
            emotionConfig: {
              primaryEmotion: line.emotion,
              secondaryEmotion: '',
              intensity: line.intensity,
              whisper: line.whisper,
              breathingDirection: line.whisper ? 'Held breath pause' : 'Natural',
              customDirectorNote: `Character role: ${line.role}`,
            },
            pronunciationEntries: pronunciationDict,
            storyText: line.text,
            model: 'gemini-3.8-flash-tts',
          }),
        };
      });

      const res = await requestDualSpeakerTts({
        model: 'gemini-3.8-flash-tts',
        speakers: speakerConfigs,
        turns,
      });

      await recordUsage({
        endpoint: 'multi-speaker',
        model: 'gemini-3.8-flash-tts',
        status: 'success',
        estimatedDurationSec: analyzeStoryMetrics(
          validLines.map((l) => l.text).join(' ')
        ).estimatedDurationSec,
        actualDurationSec: res.durationSeconds,
        generationMs: Date.now() - start,
      });

      const wavBuf = base64ToArrayBuffer(res.audioBase64);
      const asset: AudioAsset = {
        id: `audio-ms-dual-${Date.now()}`,
        projectId: activeProject.id,
        title: `${activeProject.name} — Dual-Speaker Scene`,
        model: 'gemini-3.8-flash-tts',
        voiceProfileName: `${speakerConfigs[0].speaker} & ${speakerConfigs[1].speaker}`,
        prebuiltVoice: speakerConfigs[0].voiceName,
        mimeType: 'audio/wav',
        durationSeconds: res.durationSeconds,
        sampleRate: res.sampleRate,
        byteLength: wavBuf.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: false,
        audioData: wavBuf,
      };

      await addAndPlayAudioAsset(asset);
      return;
    }

    // Sequential multi-character synthesis + ordered WAV merging (supports 1..6+ distinct voices)
    setGenerationProgress({
      active: true,
      label: 'Synthesizing multi-character Hindi dialogue turns...',
      current: 0,
      total: validLines.length,
    });

    try {
      const clips: Array<{ wavBytes: Uint8Array; pauseAfterMs?: number }> = [];
      for (let i = 0; i < validLines.length; i++) {
        const line = validLines[i];
        const vp = resolveCastProfile(line.role);
        setGenerationProgress({
          active: true,
          label: `Turn ${i + 1}/${validLines.length}: ${line.characterName} (${line.emotion})`,
          current: i,
          total: validLines.length,
        });

        const rendered = await synthesizeChunkedText({
          text: line.text,
          voiceProfile: vp,
          emotionConfig: {
            primaryEmotion: line.emotion,
            secondaryEmotion: '',
            intensity: line.intensity,
            whisper: line.whisper,
            breathingDirection: line.whisper ? 'Held breath pause' : 'Natural',
            customDirectorNote: `Perform strictly as ${line.role} (${line.characterName}) in a Hindi horror audio drama.`,
          },
          requestTag: `ms-turn-${i}`,
        });

        clips.push({
          wavBytes: new Uint8Array(rendered.wavBuffer),
          pauseAfterMs: i < validLines.length - 1 ? line.pauseAfterMs : 200,
        });
      }

      const merged = concatWavClips(clips);
      const leadVp = resolveCastProfile(validLines[0].role);

      const asset: AudioAsset = {
        id: `audio-ms-${Date.now()}`,
        projectId: activeProject.id,
        title: `${activeProject.name} — Multi-Character Master (${validLines.length} turns)`,
        model: connection.activeModel,
        voiceProfileName: 'Multi-Character Cast',
        prebuiltVoice:
          leadVp.modelSettings[connection.activeModel]?.preferredSpeakerVoice ?? 'Charon',
        mimeType: 'audio/wav',
        durationSeconds: Math.round(merged.durationSeconds * 100) / 100,
        sampleRate: merged.sampleRate,
        byteLength: merged.wavBytes.byteLength,
        createdAt: new Date().toISOString(),
        isEditedCopy: false,
        audioData: merged.wavBytes.buffer as ArrayBuffer,
      };

      await addAndPlayAudioAsset(asset);
    } finally {
      setGenerationProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  // =========================================================================
  // RENDERING
  // =========================================================================

  if (booting) {
    return (
      <div className="min-h-screen bg-[#0B0A10] text-[#F4F3F8] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#A39EB8]">
          <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
          <span>Initializing AI Hindi Horror Voice Studio...</span>
        </div>
      </div>
    );
  }

  // First Screen: Gemini API Key Setup when disconnected or explicitly requested via BYOK / ?view=setup
  const autostart =
    new URLSearchParams(window.location.search).get('autostart') === '1';

  if ((!connection.connected && !autostart) || forceSetupScreen) {
    return (
      <ApiKeySetupScreen
        connection={connection}
        onConnectKey={handleConnectByokKey}
        onVerifyActive={handleVerifyActiveConnection}
        onReturnToServerMode={
          connection.serverSecretConfigured
            ? async () => {
                await disconnectByokSession().catch(() => {});
                const st = await fetchAuthStatus();
                setConnection((prev) => ({
                  ...prev,
                  connected: st.connected,
                  mode: st.mode,
                  maskedKey: st.maskedKey,
                  errorMessage: null,
                }));
                setForceSetupScreen(false);
              }
            : undefined
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0A10] text-[#F4F3F8] flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connection={connection}
        profileCount={voiceProfiles.length}
        audioCount={audioAssets.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-20 h-14 border-b border-white/[0.08] bg-[#0B0A10]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-[#A39EB8] hover:text-white hover:bg-white/[0.06]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#8E88A6] hidden sm:inline whitespace-nowrap">
                Studio
              </span>
              <span className="text-[#5F5977] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-white whitespace-nowrap truncate">
                {TAB_LABELS[activeTab]}
              </span>
              {activeProject &&
                (activeTab === 'text-to-audio' ||
                  activeTab === 'scene-editor' ||
                  activeTab === 'multi-speaker') && (
                  <>
                    <span className="text-[#5F5977] hidden md:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="text-xs text-[#A39EB8] hidden md:inline truncate max-w-[240px]">
                      {activeProject.name}
                    </span>
                  </>
                )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="header-model-select" className="sr-only">
              Select Gemini TTS Model
            </label>
            <select
              id="header-model-select"
              value={connection.activeModel}
              onChange={(e) => handleChangeModel(e.target.value as GeminiTtsModel)}
              className="hidden sm:block rounded-lg border border-white/[0.1] bg-[#13111C] px-2.5 py-1.5 text-xs font-mono text-[#E5E2F0] focus:border-violet-500 focus:outline-none"
            >
              <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts</option>
              <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts</option>
            </select>

            <button
              type="button"
              onClick={() => handleCreateProject('horror')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Story</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              connection={connection}
              projects={projects}
              activeProjectId={activeProjectId}
              voiceProfiles={voiceProfiles}
              audioAssets={audioAssets}
              onOpenProject={(id, targetTab = 'text-to-audio') => {
                setActiveProjectId(id);
                setActiveTab(targetTab);
              }}
              onCreateProject={handleCreateProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onPlayAudio={(assetId) => setPlayingAssetId(assetId)}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'text-to-audio' && activeProject && (
            <TextToAudioView
              project={activeProject}
              voiceProfiles={voiceProfiles}
              activeModel={connection.activeModel}
              pronunciationDict={pronunciationDict}
              generationProgress={generationProgress}
              lastSavedAt={lastSavedAt}
              onUpdateProject={handleUpdateProject}
              onSaveProjectNow={persistProject}
              onGenerateParagraph={handleGenerateScene}
              onGenerateFullStory={handleGenerateFullStory}
              onPlayAudioAsset={(assetId) => setPlayingAssetId(assetId)}
              onOpenSceneEditor={() => setActiveTab('scene-editor')}
            />
          )}

          {activeTab === 'voice-studio' && (
            <VoiceStudioView
              key={editingProfile?.id ?? 'new-voice'}
              activeModel={connection.activeModel}
              editingProfile={editingProfile}
              onSaveProfile={handleSaveVoiceProfile}
              onPreviewVoice={handlePreviewVoice}
              onClearEditing={() => setEditingProfile(null)}
            />
          )}

          {activeTab === 'voice-profiles' && (
            <VoiceProfilesView
              profiles={voiceProfiles}
              activeModel={connection.activeModel}
              onCreateNew={() => {
                setEditingProfile(null);
                setActiveTab('voice-studio');
              }}
              onEditProfile={(vp) => {
                setEditingProfile(vp);
                setActiveTab('voice-studio');
              }}
              onRenameProfile={handleRenameVoiceProfile}
              onDuplicateProfile={handleDuplicateVoiceProfile}
              onDeleteProfile={handleDeleteVoiceProfile}
              onToggleFavorite={handleToggleFavoriteVoice}
              onImportProfiles={handleImportVoiceProfiles}
              onPreviewProfile={(vp) =>
                handlePreviewVoice(
                  vp,
                  'रात के सन्नाटे में हवेली के बंद दरवाज़े से किसी ने धीरे से दस्तक दी।'
                )
              }
            />
          )}

          {activeTab === 'emotion-director' && (
            <EmotionDirectorView
              voiceProfiles={voiceProfiles}
              defaultVoiceProfileId={
                activeProject?.selectedVoiceProfileId ??
                voiceProfiles[0]?.id ??
                ''
              }
              activeModel={connection.activeModel}
              pronunciationDict={pronunciationDict}
              onAuditionEmotion={handleAuditionEmotion}
              onApplyToAllUnlockedScenes={(emoCfg) => {
                if (!activeProject) return;
                const updated: Project = {
                  ...activeProject,
                  scenes: activeProject.scenes.map((sc) =>
                    sc.userLockedEmotion
                      ? sc
                      : {
                          ...sc,
                          emotion: emoCfg.primaryEmotion,
                          secondaryEmotion: (emoCfg.secondaryEmotion ?? '') as EmotionStyle | '',
                          emotionIntensity: emoCfg.intensity,
                          whisper: emoCfg.whisper,
                          breathingDirection: emoCfg.breathingDirection,
                          speakingStyle: emoCfg.customDirectorNote || sc.speakingStyle,
                        }
                  ),
                  updatedAt: new Date().toISOString(),
                };
                handleUpdateProject(updated);
              }}
            />
          )}

          {activeTab === 'scene-editor' && activeProject && (
            <SceneEditorView
              project={activeProject}
              voiceProfiles={voiceProfiles}
              activeModel={connection.activeModel}
              generationProgress={generationProgress}
              onUpdateScene={(sceneId, patch) => {
                const updated: Project = {
                  ...activeProject,
                  scenes: activeProject.scenes.map((sc) =>
                    sc.id === sceneId ? { ...sc, ...patch } : sc
                  ),
                  updatedAt: new Date().toISOString(),
                };
                handleUpdateProject(updated);
              }}
              onAutoSuggestEmotions={handleAutoSuggestEmotions}
              onGenerateScene={handleGenerateScene}
              onGenerateAndMergeAll={handleGenerateFullStory}
              onPlayAudioAsset={(assetId) => setPlayingAssetId(assetId)}
            />
          )}

          {activeTab === 'multi-speaker' && activeProject && (
            <MultiSpeakerView
              project={activeProject}
              voiceProfiles={voiceProfiles}
              activeModel={connection.activeModel}
              onUpdateProject={handleUpdateProject}
              onGenerateMultiSpeaker={handleGenerateMultiSpeaker}
            />
          )}

          {activeTab === 'audio-library' && (
            <AudioLibraryView
              audioAssets={audioAssets}
              selectedAssetId={selectedLibraryAssetId}
              mp3BitrateKbps={appSettings.mp3BitrateKbps}
              onSelectAsset={(id) => setSelectedLibraryAssetId(id)}
              onPlayAsset={(id) => setPlayingAssetId(id)}
              onSaveNewAsset={async (asset) => {
                await saveAudioAsset(asset);
                setAudioAssets((prev) => [asset, ...prev]);
              }}
              onDeleteAsset={async (id) => {
                await deleteAudioAsset(id);
                setAudioAssets((prev) => prev.filter((a) => a.id !== id));
                if (playingAssetId === id) setPlayingAssetId(null);
                if (selectedLibraryAssetId === id) setSelectedLibraryAssetId(null);
              }}
            />
          )}

          {activeTab === 'api-settings' && (
            <ApiSettingsView
              connection={connection}
              usageLogs={usageLogs}
              onChangeModel={handleChangeModel}
              onVerifyConnection={handleVerifyActiveConnection}
              onOpenByokSetup={() => setForceSetupScreen(true)}
              onDisconnectByok={handleDisconnectByok}
            />
          )}

          {activeTab === 'app-settings' && (
            <AppSettingsView
              settings={appSettings}
              voiceProfiles={voiceProfiles}
              pronunciationDict={pronunciationDict}
              onUpdateSettings={async (next) => {
                setAppSettings(next);
                await saveAppSettings(next);
              }}
              onSavePronunciation={async (entry) => {
                await savePronunciationEntry(entry);
                setPronunciationDict((prev) => [entry, ...prev]);
              }}
              onDeletePronunciation={async (id) => {
                await deletePronunciationEntry(id);
                setPronunciationDict((prev) => prev.filter((e) => e.id !== id));
              }}
              onClearAllData={async () => {
                await clearAllLocalStudioData();
                const fresh = await initializeStudioStorage();
                setVoiceProfiles(fresh.voiceProfiles);
                setProjects(fresh.projects);
                setActiveProjectId(fresh.projects[0]?.id ?? '');
                setAudioAssets(fresh.audioAssets);
                setPronunciationDict(fresh.pronunciationDict);
                setUsageLogs(fresh.usageLogs);
                setAppSettings(fresh.settings);
                setPlayingAssetId(null);
              }}
            />
          )}
        </main>

        {/* Persistent Studio Audio Player Dock */}
        <AudioPlayerDock
          asset={playingAsset}
          mp3BitrateKbps={appSettings.mp3BitrateKbps}
          onClose={() => setPlayingAssetId(null)}
          onOpenEditor={(assetId) => {
            setSelectedLibraryAssetId(assetId);
            setActiveTab('audio-library');
          }}
        />
      </div>
    </div>
  );
}
