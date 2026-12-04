import { Mp3Encoder } from '@breezystack/lamejs';

export interface WavInfo {
  isWav: boolean;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  dataOffset: number;
  dataByteLength: number;
  durationSeconds: number;
}

/**
 * Inspects a binary buffer to determine whether it is a valid RIFF/WAVE file
 * and extracts its PCM audio chunk boundaries & format metadata.
 */
export function inspectWavBuffer(bytes: Uint8Array): WavInfo {
  if (bytes.byteLength < 44) {
    return {
      isWav: false,
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
      dataOffset: 0,
      dataByteLength: bytes.byteLength,
      durationSeconds: bytes.byteLength / (24000 * 2),
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff =
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF';
  const wave =
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WAVE';

  if (!riff || !wave) {
    return {
      isWav: false,
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
      dataOffset: 0,
      dataByteLength: bytes.byteLength,
      durationSeconds: bytes.byteLength / (24000 * 2),
    };
  }

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataByteLength = Math.max(0, bytes.byteLength - 44);

  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);

    if (chunkId === 'fmt ' && offset + 8 + 16 <= bytes.byteLength) {
      channels = view.getUint16(offset + 10, true) || 1;
      sampleRate = view.getUint32(offset + 12, true) || 24000;
      bitsPerSample = view.getUint16(offset + 22, true) || 16;
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataByteLength = Math.min(chunkSize, bytes.byteLength - dataOffset);
      break;
    }

    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const bytesPerSecond = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds =
    bytesPerSecond > 0 ? dataByteLength / bytesPerSecond : 0;

  return {
    isWav: true,
    sampleRate,
    channels,
    bitsPerSample,
    dataOffset,
    dataByteLength,
    durationSeconds,
  };
}

/**
 * Wraps raw 16-bit signed little-endian PCM bytes into a standard 44-byte RIFF/WAV container.
 */
export function pcm16ToWav(
  pcmBytes: Uint8Array,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Uint8Array {
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const wav = new Uint8Array(44 + pcmBytes.byteLength);
  const view = new DataView(wav.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      wav[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);

  wav.set(pcmBytes, 44);
  return wav;
}

/**
 * Ensures any Gemini TTS output (whether already WAV or raw L16 PCM) is returned
 * as a valid RIFF/WAV buffer without double-wrapping headers.
 */
export function ensureValidWav(
  rawBytes: Uint8Array,
  mimeType = '',
  defaultSampleRate = 24000
): { wavBytes: Uint8Array; info: WavInfo } {
  const inspected = inspectWavBuffer(rawBytes);
  if (inspected.isWav) {
    return { wavBytes: rawBytes, info: inspected };
  }

  // Parse rate from mimeType like "audio/L16;codec=pcm;rate=24000" if present
  let sampleRate = defaultSampleRate;
  const rateMatch = /rate=(\d+)/i.exec(mimeType);
  if (rateMatch) {
    const parsed = Number(rateMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000) {
      sampleRate = parsed;
    }
  }

  const wavBytes = pcm16ToWav(rawBytes, sampleRate, 1, 16);
  const info = inspectWavBuffer(wavBytes);
  return { wavBytes, info };
}

/**
 * Extracts Int16 PCM samples from a WAV (or raw PCM) byte array.
 */
export function extractInt16Pcm(bytes: Uint8Array): {
  samples: Int16Array;
  sampleRate: number;
  channels: number;
} {
  const info = inspectWavBuffer(bytes);
  const pcmSlice = bytes.subarray(
    info.dataOffset,
    info.dataOffset + info.dataByteLength
  );
  // Ensure even byte length for Int16Array
  const alignedLen = pcmSlice.byteLength - (pcmSlice.byteLength % 2);
  const copy = new Uint8Array(alignedLen);
  copy.set(pcmSlice.subarray(0, alignedLen));
  return {
    samples: new Int16Array(copy.buffer),
    sampleRate: info.sampleRate,
    channels: info.channels,
  };
}

/**
 * Generates silent 16-bit PCM bytes for a given millisecond duration.
 */
export function createSilencePcmBytes(
  durationMs: number,
  sampleRate = 24000,
  channels = 1
): Uint8Array {
  if (durationMs <= 0) return new Uint8Array(0);
  const frames = Math.round((durationMs / 1000) * sampleRate);
  return new Uint8Array(frames * channels * 2);
}

/**
 * Concatenates multiple WAV clips (each with optional pauseBeforeMs and pauseAfterMs)
 * into a single valid WAV file by stripping RIFF headers cleanly.
 */
export function concatWavClips(
  clips: Array<{
    wavBytes: Uint8Array;
    pauseBeforeMs?: number;
    pauseAfterMs?: number;
  }>
): { wavBytes: Uint8Array; durationSeconds: number; sampleRate: number } {
  if (clips.length === 0) {
    const emptyWav = pcm16ToWav(new Uint8Array(0), 24000, 1, 16);
    return { wavBytes: emptyWav, durationSeconds: 0, sampleRate: 24000 };
  }

  const firstInfo = inspectWavBuffer(clips[0].wavBytes);
  const sampleRate = firstInfo.sampleRate || 24000;
  const channels = firstInfo.channels || 1;
  const bitsPerSample = firstInfo.bitsPerSample || 16;

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (const clip of clips) {
    const beforeMs = clip.pauseBeforeMs ?? 0;
    if (beforeMs > 0) {
      const sil = createSilencePcmBytes(beforeMs, sampleRate, channels);
      chunks.push(sil);
      totalBytes += sil.byteLength;
    }

    const info = inspectWavBuffer(clip.wavBytes);
    const pcmData = clip.wavBytes.subarray(
      info.dataOffset,
      info.dataOffset + info.dataByteLength
    );
    chunks.push(pcmData);
    totalBytes += pcmData.byteLength;

    const afterMs = clip.pauseAfterMs ?? 0;
    if (afterMs > 0) {
      const sil = createSilencePcmBytes(afterMs, sampleRate, channels);
      chunks.push(sil);
      totalBytes += sil.byteLength;
    }
  }

  const mergedPcm = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    mergedPcm.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  const wavBytes = pcm16ToWav(mergedPcm, sampleRate, channels, bitsPerSample);
  const mergedInfo = inspectWavBuffer(wavBytes);
  return {
    wavBytes,
    durationSeconds: mergedInfo.durationSeconds,
    sampleRate,
  };
}

/**
 * Encodes Float32 mono/stereo samples (-1..1) into a valid 16-bit WAV Uint8Array.
 */
export function float32ToWav(
  channelData: Float32Array[],
  sampleRate: number
): Uint8Array {
  const channels = Math.max(1, Math.min(2, channelData.length));
  const length = channelData[0]?.length ?? 0;
  const pcm = new Int16Array(length * channels);

  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][i] ?? 0));
      pcm[i * channels + ch] =
        sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    }
  }

  return pcm16ToWav(new Uint8Array(pcm.buffer), sampleRate, channels, 16);
}

/**
 * Encodes a WAV (or raw Int16 PCM) buffer into a genuine MPEG-1/2 Layer III (.mp3)
 * byte stream using @breezystack/lamejs. Never renames WAV bytes to .mp3.
 */
export function encodeWavToMp3(
  wavBytes: Uint8Array,
  bitrateKbps: 128 | 192 | 320 = 192
): Uint8Array {
  const { samples, sampleRate, channels } = extractInt16Pcm(wavBytes);
  const validChannels = channels === 2 ? 2 : 1;
  const encoder = new Mp3Encoder(validChannels, sampleRate, bitrateKbps);
  const blockSize = 1152;
  const mp3Chunks: Uint8Array[] = [];

  if (validChannels === 1) {
    for (let i = 0; i < samples.length; i += blockSize) {
      const slice = samples.subarray(i, i + blockSize);
      const mp3buf = encoder.encodeBuffer(slice);
      if (mp3buf.length > 0) {
        mp3Chunks.push(new Uint8Array(mp3buf));
      }
    }
  } else {
    const frames = Math.floor(samples.length / 2);
    const left = new Int16Array(frames);
    const right = new Int16Array(frames);
    for (let i = 0; i < frames; i++) {
      left[i] = samples[i * 2];
      right[i] = samples[i * 2 + 1];
    }
    for (let i = 0; i < frames; i += blockSize) {
      const lSlice = left.subarray(i, i + blockSize);
      const rSlice = right.subarray(i, i + blockSize);
      const mp3buf = encoder.encodeBuffer(lSlice, rSlice);
      if (mp3buf.length > 0) {
        mp3Chunks.push(new Uint8Array(mp3buf));
      }
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) {
    mp3Chunks.push(new Uint8Array(endBuf));
  }

  const totalLength = mp3Chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of mp3Chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

/**
 * Verifies whether a byte buffer starts with a genuine MP3 frame sync (0xFF 0xE0+)
 * or an ID3v2 tag ("ID3"), and is NOT a renamed RIFF/WAV file.
 */
export function isValidMp3Bytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 4) return false;
  // Reject RIFF WAV masquerading as MP3
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  ) {
    return false;
  }
  // ID3v2 header
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return true;
  }
  // Raw MPEG Audio frame sync (11 set bits: 0xFF and top 3 bits of byte 1 are 1)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return true;
  }
  return false;
}

/**
 * Extracts normalized waveform peak amplitudes (0..1) from a WAV buffer for canvas rendering.
 */
export function computeWaveformPeaks(
  wavBytes: Uint8Array,
  barCount = 120
): number[] {
  const { samples, channels } = extractInt16Pcm(wavBytes);
  if (samples.length === 0 || barCount <= 0) {
    return new Array(Math.max(1, barCount)).fill(0.05);
  }

  const step = Math.max(1, Math.floor(samples.length / barCount));
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const start = i * step;
    const end = Math.min(samples.length, start + step);
    let maxVal = 0;
    for (let j = start; j < end; j += channels) {
      const v = Math.abs(samples[j]) / 32768;
      if (v > maxVal) maxVal = v;
    }
    peaks.push(Math.max(0.04, Math.min(1, maxVal)));
  }

  return peaks;
}
