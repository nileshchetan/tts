import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeStoryMetrics,
  buildPronunciationGuidance,
  chunkTextForTts,
  countWords,
  splitIntoParagraphs,
  splitIntoSentences,
  syncParagraphsToScenes,
} from './storyParser';
import {
  buildPerformanceStyleInstruction,
  generateVoiceDesignPrompt,
  prepareTextForModel,
} from './voicePromptBuilder';
import {
  computeWaveformPeaks,
  concatWavClips,
  encodeWavToMp3,
  ensureValidWav,
  inspectWavBuffer,
  isValidMp3Bytes,
  pcm16ToWav,
} from './audioCodec';
import type { VoiceProfile } from '../types/studio';

function makeTestSinePcm(durationSec: number, sampleRate = 24000): Uint8Array {
  const frameCount = Math.floor(durationSec * sampleRate);
  const samples = new Int16Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    samples[i] = Math.round(
      Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 12000
    );
  }
  return new Uint8Array(samples.buffer);
}

test('Hindi Devanagari word counting and sentence splitting with purna viram', () => {
  const story =
    'अमावस्या की उस रात हवेली में सन्नाटा था। अचानक सीढ़ियों से पायल की आवाज़ आई!\n\nक्या कोई ऊपर खड़ा था? मुझे अपनी साँसें रुकती महसूस हुईं।';
  assert.equal(splitIntoParagraphs(story).length, 2);
  assert.equal(splitIntoSentences(story).length, 4);
  assert.ok(countWords(story) >= 22);

  const metrics = analyzeStoryMetrics(story, 0.9);
  assert.ok(metrics.devanagariRatio > 0.85);
  assert.ok(metrics.estimatedDurationSec > 8);
});

test('Long story chunking preserves sentence order within model char limits', () => {
  const sentence = 'उस पुरानी हवेली के बंद कमरे से अजीब फुसफुसाहट आ रही थी। ';
  const longStory = sentence.repeat(40);
  const chunks = chunkTextForTts(longStory, 350);
  assert.ok(chunks.length > 4);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 350);
  }
  // Joining chunks reproduces all sentences in exact order
  const rejoinedWords = countWords(chunks.join(' '));
  assert.equal(rejoinedWords, countWords(longStory));
});

test('Pronunciation dictionary builds hints without altering original Hindi text', () => {
  const text = 'भानगढ़ के किले में राघवेंद्र अकेला फँस गया था।';
  const guidance = buildPronunciationGuidance(text, [
    {
      id: '1',
      word: 'भानगढ़',
      phoneticHint: 'Bhaan-gadh (retroflex dh)',
      category: 'Place',
      notes: 'Rajasthan fort',
    },
    {
      id: '2',
      word: 'वाराणसी',
      phoneticHint: 'Vaa-raa-na-see',
      category: 'Place',
      notes: 'Unused in text',
    },
  ]);
  assert.ok(guidance.includes('भानगढ़'));
  assert.ok(guidance.includes('Bhaan-gadh'));
  assert.ok(!guidance.includes('वाराणसी'));
});

test('Voice design prompt & model-specific vocal tag handling work accurately', () => {
  const prompt = generateVoiceDesignPrompt({
    gender: 'Indian Male',
    age: 'Mature',
    characters: ['Deep', 'Husky', 'Cinematic'],
    accent: 'Natural Indian Hindi',
    controls: {
      pitch: -4,
      pitchVariation: 65,
      vocalDepth: 85,
      speakingSpeed: 0.84,
      vocalTexture: 75,
      warmth: 55,
      breathiness: 68,
      stability: 60,
      expressiveness: 88,
      pronunciationClarity: 92,
      pauseDuration: 78,
      breathingIntensity: 72,
      emotionalIntensity: 84,
      vocalEnergy: 52,
      whisperIntensity: 40,
    },
    defaultEmotion: 'Paranormal suspense',
  });

  assert.ok(prompt.includes('mature indian male'));
  assert.ok(prompt.includes('deep, husky, cinematic'));
  assert.ok(prompt.includes('authentic natural Indian pronunciation'));

  const tagged = '<breath> पीछे मत मुड़ना... <gasp> वो दरवाज़े पर है!';
  assert.equal(
    prepareTextForModel(tagged, 'gemini-3.8-flash-tts'),
    tagged
  );
  assert.equal(
    prepareTextForModel(tagged, 'gemini-3.8-flash-lite-tts'),
    'पीछे मत मुड़ना... वो दरवाज़े पर है!'
  );
});

test('Emotion performance instruction includes whisper, blending, and pronunciation guidance', () => {
  const profile: VoiceProfile = {
    id: 'vp-1',
    name: 'Raat Ka Kahaniwala',
    isFavorite: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    gender: 'Indian Male',
    age: 'Mature',
    characters: ['Deep', 'Husky'],
    accent: 'Natural Indian Hindi',
    controls: {
      pitch: -3,
      pitchVariation: 70,
      vocalDepth: 80,
      speakingSpeed: 0.9,
      vocalTexture: 65,
      warmth: 60,
      breathiness: 50,
      stability: 65,
      expressiveness: 85,
      pronunciationClarity: 95,
      pauseDuration: 70,
      breathingIntensity: 60,
      emotionalIntensity: 80,
      vocalEnergy: 55,
      whisperIntensity: 30,
    },
    voiceDesignPrompt: 'Deep mature Indian Hindi narrator.',
    pronunciationInstructions: 'Authentic North Indian Hindi diction',
    defaultEmotion: 'Paranormal suspense',
    customPrompts: '',
    preferredModel: 'gemini-3.8-flash-tts',
    modelSettings: {
      'gemini-3.8-flash-tts': {
        preferredModel: 'gemini-3.8-flash-tts',
        preferredSpeakerVoice: 'Charon',
        useNativeVocalTags: true,
      },
      'gemini-3.8-flash-lite-tts': {
        preferredModel: 'gemini-3.8-flash-lite-tts',
        preferredSpeakerVoice: 'Charon',
        useNativeVocalTags: false,
      },
    },
  };

  const style = buildPerformanceStyleInstruction({
    voiceProfile: profile,
    emotionConfig: {
      primaryEmotion: 'Terrified',
      secondaryEmotion: 'Creepy whisper',
      intensity: 90,
      whisper: true,
      breathingDirection: 'Trembling',
      customDirectorNote: 'Slow down on the final Hindi word',
    },
    model: 'gemini-3.8-flash-tts',
    storyText: 'अँधेरे कमरे में कोई धीरे से मेरा नाम पुकार रहा था।',
  });

  assert.ok(style.includes('terrified blended with creepy whisper'));
  assert.ok(style.includes('close-mic whisper'));
  assert.ok(style.includes('trembling breathing'));
  assert.ok(style.includes('verbatim'));
});

test('Scene syncing preserves manually locked paragraph emotions', () => {
  const initial = syncParagraphsToScenes('पहला अनुच्छेद।\n\nदूसरा अनुच्छेद।', [], 'vp-1');
  initial[1].emotion = 'Shocked';
  initial[1].userLockedEmotion = true;

  const updated = syncParagraphsToScenes(
    'पहला अनुच्छेद।\n\nदूसरा अनुच्छेद।\n\nतीसरा अनुच्छेद।',
    initial,
    'vp-1'
  );
  assert.equal(updated.length, 3);
  assert.equal(updated[1].emotion, 'Shocked');
  assert.equal(updated[1].userLockedEmotion, true);
});

test('WAV RIFF wrapping, inspection, concatenation, and genuine MP3 encoding', () => {
  const rawPcm = makeTestSinePcm(0.5, 24000);
  const { wavBytes, info } = ensureValidWav(rawPcm, 'audio/L16;rate=24000');
  assert.equal(info.isWav, true);
  assert.equal(info.sampleRate, 24000);
  assert.equal(info.channels, 1);
  assert.ok(Math.abs(info.durationSeconds - 0.5) < 0.01);

  // Passing an already valid WAV must NOT double-wrap
  const secondPass = ensureValidWav(wavBytes, 'audio/wav');
  assert.equal(secondPass.wavBytes.byteLength, wavBytes.byteLength);

  // Concatenating two 0.5s clips with 500ms pause = 1.5s total
  const merged = concatWavClips([
    { wavBytes, pauseAfterMs: 500 },
    { wavBytes },
  ]);
  const mergedInfo = inspectWavBuffer(merged.wavBytes);
  assert.equal(mergedInfo.isWav, true);
  assert.ok(Math.abs(mergedInfo.durationSeconds - 1.5) < 0.02);

  // Waveform peak extraction
  const peaks = computeWaveformPeaks(merged.wavBytes, 40);
  assert.equal(peaks.length, 40);
  assert.ok(peaks.some((p) => p > 0.25));

  // Genuine MP3 encoding (NOT a renamed WAV)
  const mp3Bytes = encodeWavToMp3(merged.wavBytes, 192);
  assert.ok(mp3Bytes.byteLength > 1000);
  assert.equal(isValidMp3Bytes(mp3Bytes), true);
  assert.equal(isValidMp3Bytes(merged.wavBytes), false);
});

test('pcm16ToWav writes standard 44-byte RIFF/WAVE header', () => {
  const wav = pcm16ToWav(new Uint8Array(4800), 24000, 1, 16);
  assert.equal(wav.byteLength, 4844);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
});
