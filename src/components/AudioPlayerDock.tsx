import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  Sliders,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioAsset } from '../types/studio';
import { computeWaveformPeaks } from '../utils/audioCodec';
import { formatDuration } from '../utils/storyParser';
import { downloadAudioFile } from '../services/audioProcessingService';

interface AudioPlayerDockProps {
  asset: AudioAsset | null;
  mp3BitrateKbps: 128 | 192 | 320;
  onClose: () => void;
  onOpenEditor: (assetId: string) => void;
}

export const AudioPlayerDock: React.FC<AudioPlayerDockProps> = ({
  asset,
  mp3BitrateKbps,
  onClose,
  onOpenEditor,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.95);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [exportingMp3, setExportingMp3] = useState(false);

  const objectUrl = useMemo(() => {
    if (!asset) return null;
    const blob = new Blob([asset.audioData], { type: asset.mimeType || 'audio/wav' });
    return URL.createObjectURL(blob);
  }, [asset]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const peaks = useMemo(() => {
    if (!asset) return [];
    return computeWaveformPeaks(new Uint8Array(asset.audioData), 110);
  }, [asset]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(asset?.durationSeconds ?? 0);
  }, [asset?.id, asset?.durationSeconds]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Render interactive waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const barW = width / peaks.length;

    peaks.forEach((peak, idx) => {
      const x = idx * barW;
      const barHeight = Math.max(4, peak * (height - 8));
      const y = (height - barHeight) / 2;
      const played = idx / peaks.length <= progress;
      ctx.fillStyle = played ? '#A78BFA' : '#352F4D';
      ctx.fillRect(x + 1, y, Math.max(2, barW - 2), barHeight);
    });
  }, [peaks, currentTime, duration]);

  if (!asset || !objectUrl) return null;

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleStop = () => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = audioRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const handleExport = (format: 'wav' | 'mp3') => {
    if (format === 'mp3') {
      setExportingMp3(true);
      setTimeout(() => {
        try {
          downloadAudioFile(asset.audioData, asset.title, 'mp3', mp3BitrateKbps);
        } finally {
          setExportingMp3(false);
        }
      }, 20);
    } else {
      downloadAudioFile(asset.audioData, asset.title, 'wav');
    }
  };

  return (
    <div
      data-testid="studio-audio-player"
      className="sticky bottom-0 z-30 border-t border-white/[0.1] bg-[#12101B]/95 backdrop-blur-md px-4 sm:px-6 py-3"
    >
      <audio
        ref={audioRef}
        src={objectUrl}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row lg:items-center gap-3">
        {/* Left: Transport & Track Title */}
        <div className="flex items-center gap-2.5 min-w-0 lg:w-[240px] shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="h-10 w-10 rounded-lg bg-violet-600 text-white flex items-center justify-center hover:bg-violet-500 transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={handleStop}
            aria-label="Stop audio"
            className="h-9 w-9 rounded-lg border border-white/[0.1] bg-[#1A1726] text-[#C8C3DA] flex items-center justify-center hover:text-white hover:bg-[#231F33] transition-colors shrink-0"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{asset.title}</p>
            <p className="text-xs text-[#8E88A6] truncate">
              {asset.voiceProfileName} · {asset.model === 'gemini-3.8-flash-tts' ? 'Flash TTS' : 'Lite TTS'}
            </p>
          </div>
        </div>

        {/* Center: Seekable Waveform & Timecodes */}
        <div className="flex-1 flex items-center gap-2.5 min-w-0 overflow-hidden">
          <span className="text-xs font-mono tabular-nums text-[#C8C3DA] w-10 text-right shrink-0">
            {formatDuration(currentTime)}
          </span>
          <div className="flex-1 min-w-[120px] overflow-hidden rounded bg-[#181524] border border-white/[0.06]">
            <canvas
              ref={canvasRef}
              width={440}
              height={34}
              onClick={handleWaveformClick}
              aria-label="Audio waveform seek bar"
              className="block w-full h-[34px] cursor-pointer"
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-[#8E88A6] w-10 shrink-0">
            {formatDuration(duration)}
          </span>
        </div>

        {/* Right: Speed, Volume, Editor & Export */}
        <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 flex-wrap">
          <select
            aria-label="Playback speed"
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            className="rounded-md border border-white/[0.1] bg-[#1A1726] px-2 py-1.5 text-xs font-mono text-[#E5E2F0] focus:border-violet-500 focus:outline-none"
          >
            <option value={0.75}>0.75x</option>
            <option value={0.9}>0.90x</option>
            <option value={1}>1.00x</option>
            <option value={1.15}>1.15x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.50x</option>
          </select>

          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 text-[#A39EB8] hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              aria-label="Player volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              className="w-16"
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenEditor(asset.id)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#1A1726] px-2.5 py-1.5 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] transition-colors whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5 text-violet-400" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport('wav')}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#1A1726] px-2.5 py-1.5 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>WAV</span>
          </button>

          <button
            type="button"
            disabled={exportingMp3}
            onClick={() => handleExport('mp3')}
            className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingMp3 ? 'Encoding...' : 'MP3'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close audio player"
            className="p-1.5 text-[#8E88A6] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
