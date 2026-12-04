import type { PostProductionSettings } from '../types/studio';
import {
  encodeWavToMp3,
  float32ToWav,
  inspectWavBuffer,
} from '../utils/audioCodec';

/**
 * Decodes an ArrayBuffer (WAV) into a Web Audio API AudioBuffer.
 */
export async function decodeAudioArrayBuffer(
  arrayBuffer: ArrayBuffer
): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    // Copy slice because decodeAudioData detaches the passed buffer in some browsers
    const copy = arrayBuffer.slice(0);
    return await ctx.decodeAudioData(copy);
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Applies genuine Web Audio API post-processing to a generated audio clip
 * while preserving the untouched original asset in IndexedDB.
 *
 * Processing pipeline:
 * 1. Trimming (start/end time) & optional auto-silence trimming
 * 2. OfflineAudioContext DSP graph:
 *    - Pitch / Playback rate adjustment
 *    - Noise reduction (80Hz rumble high-pass + 10.5kHz gentle hiss roll-off)
 *    - 3-band EQ (Bass lowshelf 180Hz, Mid peaking 1.2kHz, Treble highshelf 5.5kHz)
 *    - Optional Broadcast Dynamics Compressor (0 = bypassed to preserve natural dynamics)
 *    - Gain (volumeDb)
 * 3. Sample-accurate loudness normalization, peak limiting, fade-in/out, and leading/trailing silence insertion.
 */
export async function processAudioPostProduction(
  sourceWavBuffer: ArrayBuffer,
  settings: PostProductionSettings
): Promise<{ wavBuffer: ArrayBuffer; durationSeconds: number; sampleRate: number }> {
  const decoded = await decodeAudioArrayBuffer(sourceWavBuffer);
  const sampleRate = decoded.sampleRate || 24000;
  const channels = decoded.numberOfChannels || 1;

  // Step 1: Trim start / end
  let startSample = Math.max(
    0,
    Math.floor((settings.trimStartSec || 0) * sampleRate)
  );
  let endSample =
    settings.trimEndSec > 0
      ? Math.min(decoded.length, Math.floor(settings.trimEndSec * sampleRate))
      : decoded.length;

  if (endSample <= startSample) {
    startSample = 0;
    endSample = decoded.length;
  }

  // Optional silence trimming at head & tail
  if (settings.trimSilence) {
    const ch0 = decoded.getChannelData(0);
    const threshold = 0.008;
    const padSamples = Math.floor(0.06 * sampleRate);
    let firstLoud = startSample;
    let lastLoud = endSample - 1;
    while (firstLoud < endSample && Math.abs(ch0[firstLoud]) < threshold) {
      firstLoud++;
    }
    while (lastLoud > firstLoud && Math.abs(ch0[lastLoud]) < threshold) {
      lastLoud--;
    }
    if (lastLoud > firstLoud) {
      startSample = Math.max(startSample, firstLoud - padSamples);
      endSample = Math.min(endSample, lastLoud + padSamples);
    }
  }

  const trimmedLength = Math.max(1, endSample - startSample);
  const rateMultiplier =
    Math.max(0.5, Math.min(2.0, settings.playbackRate || 1)) *
    Math.pow(2, (settings.pitchSemitones || 0) / 12);

  const renderedFrames = Math.max(
    1,
    Math.ceil(trimmedLength / rateMultiplier)
  );

  // Step 2: OfflineAudioContext DSP chain
  const offlineCtx = new OfflineAudioContext(channels, renderedFrames, sampleRate);
  const trimmedBuffer = offlineCtx.createBuffer(channels, trimmedLength, sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const src = decoded.getChannelData(ch).subarray(startSample, endSample);
    trimmedBuffer.copyToChannel(src, ch);
  }

  const sourceNode = offlineCtx.createBufferSource();
  sourceNode.buffer = trimmedBuffer;
  sourceNode.playbackRate.value = rateMultiplier;

  let currentNode: AudioNode = sourceNode;

  // Noise reduction (clean voice band-shaping)
  if (settings.noiseReduction) {
    const hp = offlineCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 85;
    hp.Q.value = 0.7;

    const lp = offlineCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 10500;
    lp.Q.value = 0.7;

    currentNode.connect(hp);
    hp.connect(lp);
    currentNode = lp;
  }

  // 3-Band EQ
  if (settings.bassGainDb !== 0) {
    const bass = offlineCtx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 180;
    bass.gain.value = settings.bassGainDb;
    currentNode.connect(bass);
    currentNode = bass;
  }

  if (settings.midGainDb !== 0) {
    const mid = offlineCtx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1200;
    mid.Q.value = 1.0;
    mid.gain.value = settings.midGainDb;
    currentNode.connect(mid);
    currentNode = mid;
  }

  if (settings.trebleGainDb !== 0) {
    const treble = offlineCtx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 5200;
    treble.gain.value = settings.trebleGainDb;
    currentNode.connect(treble);
    currentNode = treble;
  }

  // Optional gentle broadcast compressor (bypassed when compressionAmount === 0)
  if (settings.compressionAmount > 0) {
    const comp = offlineCtx.createDynamicsCompressor();
    const amt = settings.compressionAmount / 100;
    comp.threshold.value = -10 - amt * 22; // -10dB to -32dB
    comp.knee.value = 18;
    comp.ratio.value = 1.5 + amt * 5.5; // 1.5:1 to 7:1
    comp.attack.value = 0.008;
    comp.release.value = 0.18;
    currentNode.connect(comp);
    currentNode = comp;
  }

  // Volume gain
  const gainNode = offlineCtx.createGain();
  gainNode.gain.value = Math.pow(10, (settings.volumeDb || 0) / 20);
  currentNode.connect(gainNode);
  gainNode.connect(offlineCtx.destination);

  sourceNode.start(0);
  const rendered = await offlineCtx.startRendering();

  // Step 3: Sample-level normalization, peak limiting, fade in/out, and silence insertion
  const leadSamples = Math.max(
    0,
    Math.round(((settings.insertLeadingSilenceMs || 0) / 1000) * sampleRate)
  );
  const trailSamples = Math.max(
    0,
    Math.round(((settings.insertTrailingSilenceMs || 0) / 1000) * sampleRate)
  );
  const totalOutSamples = leadSamples + rendered.length + trailSamples;

  const outChannels: Float32Array[] = [];
  let maxPeak = 0;
  let sumSquares = 0;
  let totalCount = 0;

  for (let ch = 0; ch < channels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i]);
      if (v > maxPeak) maxPeak = v;
      sumSquares += data[i] * data[i];
      totalCount++;
    }
  }

  // Optional loudness normalization toward ~-16 LUFS equivalent RMS (-16dBFS target)
  let normGain = 1.0;
  if (settings.loudnessNormalize && totalCount > 0) {
    const rms = Math.sqrt(sumSquares / totalCount);
    if (rms > 0.0005) {
      const targetRms = Math.pow(10, -16 / 20); // ~0.158
      normGain = Math.min(4.0, targetRms / rms);
    }
  }

  const peakCeiling = Math.pow(
    10,
    Math.min(-0.1, Math.max(-6, settings.peakLimitDb || -0.5)) / 20
  );

  const fadeInSamples = Math.round(((settings.fadeInMs || 0) / 1000) * sampleRate);
  const fadeOutSamples = Math.round(((settings.fadeOutMs || 0) / 1000) * sampleRate);

  for (let ch = 0; ch < channels; ch++) {
    const renderedCh = rendered.getChannelData(ch);
    const out = new Float32Array(totalOutSamples);

    for (let i = 0; i < renderedCh.length; i++) {
      let sample = renderedCh[i] * normGain;

      // Smooth fade-in
      if (fadeInSamples > 0 && i < fadeInSamples) {
        sample *= i / fadeInSamples;
      }
      // Smooth fade-out
      const fromEnd = renderedCh.length - 1 - i;
      if (fadeOutSamples > 0 && fromEnd < fadeOutSamples) {
        sample *= Math.max(0, fromEnd / fadeOutSamples);
      }

      // Soft-knee peak limiter
      if (sample > peakCeiling) {
        sample = peakCeiling;
      } else if (sample < -peakCeiling) {
        sample = -peakCeiling;
      }

      out[leadSamples + i] = sample;
    }

    outChannels.push(out);
  }

  const wavUint8 = float32ToWav(outChannels, sampleRate);
  const info = inspectWavBuffer(wavUint8);

  return {
    wavBuffer: wavUint8.buffer as ArrayBuffer,
    durationSeconds: Math.round(info.durationSeconds * 100) / 100,
    sampleRate,
  };
}

/**
 * Triggers a clean browser download for either a valid WAV or genuinely encoded MP3 file.
 */
export function downloadAudioFile(
  wavArrayBuffer: ArrayBuffer,
  filenameBase: string,
  format: 'wav' | 'mp3',
  mp3BitrateKbps: 128 | 192 | 320 = 192
): { byteLength: number; mimeType: string; fileName: string } {
  const safeBase =
    filenameBase
      .replace(/[^\p{L}\p{N}_\- ]/gu, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'hindi_story_audio';

  const wavBytes = new Uint8Array(wavArrayBuffer);

  let blob: Blob;
  let mimeType: string;
  let fileName: string;

  if (format === 'mp3') {
    const mp3Bytes = encodeWavToMp3(wavBytes, mp3BitrateKbps);
    mimeType = 'audio/mpeg';
    fileName = `${safeBase}.mp3`;
    const mp3Copy = new Uint8Array(mp3Bytes.byteLength);
    mp3Copy.set(mp3Bytes);
    blob = new Blob([mp3Copy.buffer], { type: mimeType });
  } else {
    mimeType = 'audio/wav';
    fileName = `${safeBase}.wav`;
    blob = new Blob([wavArrayBuffer], { type: mimeType });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return {
    byteLength: blob.size,
    mimeType,
    fileName,
  };
}
