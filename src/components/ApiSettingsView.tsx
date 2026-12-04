import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  ApiConnectionState,
  ApiUsageEntry,
  GeminiTtsModel,
} from '../types/studio';
import { formatDuration } from '../utils/storyParser';

interface ApiSettingsViewProps {
  connection: ApiConnectionState;
  usageLogs: ApiUsageEntry[];
  onChangeModel: (model: GeminiTtsModel) => void;
  onVerifyConnection: () => Promise<void>;
  onOpenByokSetup: () => void;
  onDisconnectByok: () => Promise<void>;
}

export const ApiSettingsView: React.FC<ApiSettingsViewProps> = ({
  connection,
  usageLogs,
  onChangeModel,
  onVerifyConnection,
  onOpenByokSetup,
  onDisconnectByok,
}) => {
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleVerify = async () => {
    setFeedback(null);
    setVerifying(true);
    try {
      await onVerifyConnection();
      setFeedback({
        type: 'ok',
        text: 'Gemini API connection verified successfully against official Speech endpoints.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            API Settings &amp; Quota Management
          </h1>
          <p className="text-sm text-[#A39EB8]">
            Manage Gemini Speech model selection, inspect connection security mode, and review real
            API request telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://ai.google.dev/gemini-api/docs/pricing"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036]"
          >
            <span>Google API Pricing</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="https://ai.google.dev/gemini-api/docs/speech-generation"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1726] px-3 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036]"
          >
            <span>Speech API Docs</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Connection Status & Auth Mode */}
        <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Connection &amp; Key Security
            </h2>
            <span
              className={`text-xs font-semibold ${
                connection.connected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {connection.connected ? 'Connected' : 'Disconnected'}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-4 py-1.5 border-b border-white/[0.06]">
              <dt className="text-[#8E88A6]">Provider</dt>
              <dd className="text-white font-medium">Google Gemini API (@google/genai v1beta)</dd>
            </div>
            <div className="flex justify-between gap-4 py-1.5 border-b border-white/[0.06]">
              <dt className="text-[#8E88A6]">Configuration Mode</dt>
              <dd className="text-white font-medium">
                {connection.mode === 'owner-server-secret'
                  ? 'Mode A — Application Server Secret'
                  : connection.mode === 'user-byok-session'
                    ? 'Mode B — Session-Only Personal Key (BYOK)'
                    : 'Not Connected'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-1.5 border-b border-white/[0.06]">
              <dt className="text-[#8E88A6]">Masked Credential</dt>
              <dd className="font-mono text-violet-300">{connection.maskedKey ?? 'None'}</dd>
            </div>
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-[#8E88A6]">Last Verified</dt>
              <dd className="font-mono text-[#C8C3DA]">
                {connection.lastVerifiedAt
                  ? new Date(connection.lastVerifiedAt).toLocaleTimeString()
                  : 'Pending verification'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerify}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Verify Connection</span>
            </button>

            <button
              type="button"
              onClick={onOpenByokSetup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1A1726] px-3.5 py-2 text-xs font-medium text-[#E5E2F0] hover:bg-[#242036]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {connection.mode === 'user-byok-session'
                  ? 'Replace Personal Key'
                  : 'Switch to BYOK Mode'}
              </span>
            </button>

            {connection.mode === 'user-byok-session' && (
              <button
                type="button"
                onClick={onDisconnectByok}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-950/25 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-950/50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Remove Session Key</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#8E88A6] flex items-start gap-2 pt-1">
            <ShieldCheck className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
            <span>
              Server secrets never reach browser JavaScript. BYOK keys stay strictly in volatile
              session memory and are never saved in localStorage or IndexedDB.
            </span>
          </p>
        </section>

        {/* TTS Model Selector */}
        <section className="rounded-xl border border-white/[0.08] bg-[#13111C] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Gemini TTS Engine Selection
          </h2>
          <p className="text-xs text-[#8E88A6]">
            Switching models never deletes or overwrites your saved voice profiles. The studio will
            never silently substitute another model if an API error occurs.
          </p>

          <div className="space-y-3">
            <label
              className={`block rounded-lg border p-4 cursor-pointer transition-colors ${
                connection.activeModel === 'gemini-3.8-flash-tts'
                  ? 'border-violet-500 bg-violet-600/12'
                  : 'border-white/[0.08] bg-[#0D0B14] hover:border-white/20'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="tts-model"
                  checked={connection.activeModel === 'gemini-3.8-flash-tts'}
                  onChange={() => onChangeModel('gemini-3.8-flash-tts')}
                  className="mt-1 accent-violet-600"
                />
                <div className="space-y-1">
                  <p className="text-sm font-mono font-semibold text-white">
                    gemini-3.8-flash-tts
                  </p>
                  <p className="text-xs text-[#B7B2CC]">
                    Primary flagship model for horror narration, deep emotional performances, Voice
                    Design prompting, dual-speaker screenplays, and vocal tags (`&lt;breath&gt;`,
                    `&lt;gasp&gt;`, `&lt;laugh&gt;`).
                  </p>
                </div>
              </div>
            </label>

            <label
              className={`block rounded-lg border p-4 cursor-pointer transition-colors ${
                connection.activeModel === 'gemini-3.8-flash-lite-tts'
                  ? 'border-violet-500 bg-violet-600/12'
                  : 'border-white/[0.08] bg-[#0D0B14] hover:border-white/20'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="tts-model"
                  checked={connection.activeModel === 'gemini-3.8-flash-lite-tts'}
                  onChange={() => onChangeModel('gemini-3.8-flash-lite-tts')}
                  className="mt-1 accent-violet-600"
                />
                <div className="space-y-1">
                  <p className="text-sm font-mono font-semibold text-white">
                    gemini-3.8-flash-lite-tts
                  </p>
                  <p className="text-xs text-[#B7B2CC]">
                    Secondary fast, cost-efficient model for everyday Hindi narration, rapid draft
                    auditions, and high-throughput batch chapter synthesis.
                  </p>
                </div>
              </div>
            </label>
          </div>
        </section>
      </div>

      {/* API Request & Quota History */}
      <section className="rounded-xl border border-white/[0.08] bg-[#13111C] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="font-display text-base font-semibold text-white">
            Recent API Requests &amp; Quota Log
          </h2>
          <p className="text-xs text-[#8E88A6]">
            Quota or rate-limit errors always preserve your story project and never produce fake
            audio.
          </p>
        </div>

        {usageLogs.length === 0 ? (
          <p className="p-6 text-xs text-center text-[#8E88A6]">
            No Gemini API requests recorded yet in this browser.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] bg-[#161322] text-[#8E88A6]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Operation</th>
                  <th className="px-4 py-2.5 font-medium">Model</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Est. Audio</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actual Audio</th>
                  <th className="px-4 py-2.5 font-medium text-right">Gen Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {usageLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-mono text-[#A39EB8] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-2.5 text-white capitalize">{log.endpoint}</td>
                    <td className="px-4 py-2.5 font-mono text-[#C8C3DA]">{log.model}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          log.status === 'success'
                            ? 'text-emerald-400 font-medium'
                            : log.status === 'quota_error'
                              ? 'text-amber-400 font-medium'
                              : 'text-red-400 font-medium'
                        }
                      >
                        {log.status === 'success'
                          ? 'Success'
                          : log.status === 'quota_error'
                            ? 'Quota / Rate Limit'
                            : log.status === 'auth_error'
                              ? 'Auth Error'
                              : 'Error'}
                      </span>
                      {log.errorDetail && (
                        <p className="text-[11px] text-[#8E88A6] truncate max-w-[240px]">
                          {log.errorDetail}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-[#A39EB8]">
                      {formatDuration(log.estimatedDurationSec)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-white">
                      {log.actualDurationSec !== undefined
                        ? formatDuration(log.actualDurationSec)
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-[#A39EB8]">
                      {(log.generationMs / 1000).toFixed(2)}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
