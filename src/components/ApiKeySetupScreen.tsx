import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { ApiConnectionState } from '../types/studio';

interface ApiKeySetupScreenProps {
  connection: ApiConnectionState;
  onConnectKey: (apiKey: string) => Promise<void>;
  onVerifyActive: () => Promise<void>;
  onReturnToServerMode?: () => void;
}

export const ApiKeySetupScreen: React.FC<ApiKeySetupScreenProps> = ({
  connection,
  onConnectKey,
  onVerifyActive,
  onReturnToServerMode,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setStatusMessage(null);

    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setLocalError('Please enter your Gemini API key before connecting.');
      return;
    }

    setSubmitting(true);
    try {
      await onConnectKey(trimmed);
      setStatusMessage('Connection verified. Opening studio workspace...');
      setApiKeyInput('');
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to connect with that Gemini API key.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async () => {
    setLocalError(null);
    setStatusMessage(null);

    if (apiKeyInput.trim()) {
      setVerifying(true);
      try {
        await onConnectKey(apiKeyInput.trim());
        setStatusMessage('Gemini API key verified successfully.');
        setApiKeyInput('');
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : 'Verification failed for the entered key.'
        );
      } finally {
        setVerifying(false);
      }
      return;
    }

    if (connection.connected) {
      setVerifying(true);
      try {
        await onVerifyActive();
        setStatusMessage('Active Gemini API connection verified.');
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : 'Connection verification failed.'
        );
      } finally {
        setVerifying(false);
      }
      return;
    }

    setLocalError('Enter a Gemini API key to test the connection.');
  };

  const displayError = localError || connection.errorMessage;

  return (
    <div className="min-h-screen bg-[#0B0A10] text-[#F4F3F8] flex flex-col lg:flex-row">
      {/* Left atmospheric studio visual */}
      <div className="relative lg:w-5/12 min-h-[260px] lg:min-h-screen overflow-hidden border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#13111C]">
        <img
          src={`${import.meta.env.BASE_URL}src/assets/images/studio_hero_backdrop_1796393340462.jpg`}
          alt="Atmospheric Hindi horror voice recording studio"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A10] via-[#0B0A10]/65 to-[#0B0A10]/40" />

        <div className="relative z-10 flex h-full flex-col justify-between p-8 lg:p-12">
          <div className="flex items-center gap-3.5">
            <img
              src={`${import.meta.env.BASE_URL}src/assets/images/studio_brand_emblem_1796393350295.jpg`}
              alt="AI Hindi Horror Voice Studio emblem"
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-lg object-cover border border-white/15 bg-[#1A1726]"
            />
            <div>
              <p className="font-display text-lg font-semibold tracking-tight text-white">
                AI Hindi Horror Voice Studio
              </p>
              <p className="text-xs text-[#A39EB8]">
                Expressive Hindi Storytelling & Audio Drama Console
              </p>
            </div>
          </div>

          <div className="mt-10 lg:mt-0 max-w-md space-y-4">
            <h1 className="font-display text-3xl lg:text-4xl font-semibold leading-tight text-white">
              Perform Hindi horror stories with genuine emotional depth.
            </h1>
            <p className="text-sm leading-relaxed text-[#C6C2D6]">
              Convert Devanagari horror scripts, paranormal episodes, and emotional podcasts into
              expressive Indian narration using Google Gemini 3.8 Speech models, paragraph-level
              emotion timelines, and broadcast-grade WAV & MP3 mastering.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A39EB8]">
              <span>Gemini 3.8 Flash TTS</span>
              <span aria-hidden="true">·</span>
              <span>Paragraph Emotion Director</span>
              <span aria-hidden="true">·</span>
              <span>WAV & MP3 Mastering</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right API Setup Panel */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-lg space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-medium text-violet-400">
              Studio Connection Setup
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Connect Google Gemini API
            </h2>
            <p className="text-sm text-[#A39EB8] leading-relaxed">
              Establish a verified Gemini API connection before entering the voice production
              studio.{' '}
              {connection.staticHostMode
                ? 'Running in static browser mode: your personal key stays strictly in volatile tab memory and is cleared on refresh.'
                : 'Your personal key is held strictly in server session memory and is never stored in browser storage.'}
            </p>
          </div>

          {/* Connection Status Summary */}
          <div className="rounded-xl border border-white/[0.08] bg-[#13111C] p-4 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#A39EB8]">Connection Status</p>
              <p className="text-sm font-medium text-white flex items-center gap-2">
                {connection.connected ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {connection.mode === 'owner-server-secret'
                        ? 'Connected (Application Server Secret)'
                        : `Connected (${connection.maskedKey ?? 'Session Key'})`}
                    </span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>Not connected — API key required</span>
                  </>
                )}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-[#A39EB8]">Active Model</p>
              <p className="text-xs font-mono text-violet-300">{connection.activeModel}</p>
            </div>
          </div>

          <form onSubmit={handleConnect} className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gemini-api-key-input"
                  className="text-sm font-medium text-[#E5E2F0]"
                >
                  Gemini API Key
                </label>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300 transition-colors"
                >
                  <span>Get API Key</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="relative">
                <input
                  id="gemini-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-white/[0.12] bg-[#13111C] px-4 py-3 pr-12 text-sm font-mono text-white placeholder:text-[#68627F] focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-[#A39EB8] hover:text-white hover:bg-white/[0.06] transition-colors"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {displayError && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-950/35 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{displayError}</span>
              </div>
            )}

            {statusMessage && !displayError && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/30 bg-emerald-950/35 px-4 py-3 text-sm text-emerald-200 flex items-start gap-2.5"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || verifying}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Connecting...' : 'Connect & Open Studio'}</span>
              </button>

              <button
                type="button"
                onClick={handleVerify}
                disabled={submitting || verifying}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#1A1726] px-4 py-3 text-sm font-medium text-[#E5E2F0] hover:bg-[#231F33] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Verify Connection</span>
              </button>
            </div>

            {connection.serverSecretConfigured && onReturnToServerMode && (
              <button
                type="button"
                onClick={onReturnToServerMode}
                className="w-full rounded-lg border border-violet-500/30 bg-violet-950/25 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-950/45 transition-colors"
              >
                Use Application Server Secret Instead
              </button>
            )}
          </form>

          {/* Security Transparency Box */}
          <div className="border-t border-white/[0.08] pt-5 flex items-start gap-3 text-xs text-[#918BA8] leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
            <p>
              {connection.staticHostMode
                ? 'Session-only security: on static hosting (such as GitHub Pages), your API key is sent directly to Google Gemini over HTTPS via request headers, never written to localStorage, IndexedDB, URLs, or logs, and cleared automatically when you close or refresh the tab.'
                : "Session-only security: your personal API key is transmitted over HTTPS to this studio's backend proxy, never written to localStorage, IndexedDB, URLs, or logs, and cleared automatically when your session ends."}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
