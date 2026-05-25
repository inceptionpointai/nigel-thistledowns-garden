/**
 * Hume TTS Service — Generates Nigel's voice audio
 *
 * Calls the Hume Octave TTS API to synthesize speech using
 * Nigel Thistledown's custom voice.
 *
 * API: POST https://api.hume.ai/v0/tts
 * Voice: a65a4483-5e4f-444f-8cdc-ecbb8df2eb7a (Nigel Thistledown)
 */

import * as fs from 'fs';
import * as path from 'path';

const NIGEL_VOICE_ID = 'a65a4483-5e4f-444f-8cdc-ecbb8df2eb7a';
const HUME_TTS_URL = 'https://api.hume.ai/v0/tts';
const VOICE_DESCRIPTION = 'British male voice, warm and scholarly, refined diction, slight aristocratic tone, gentle wit, measured pacing, like an Oxford professor telling a fireside story';
const MAX_TEXT_LENGTH = 500;

interface HumeTTSResponse {
  generations: Array<{
    audio: string; // base64 encoded
    duration?: number;
    snippet_id?: string;
  }>;
}

interface TTSResult {
  audio: string; // base64
  mimeType: string;
}

/**
 * Load Hume API key from environment or secrets file
 */
function getHumeApiKey(): string | null {
  // 1. Check environment variable
  if (process.env.HUME_API_KEY) {
    return process.env.HUME_API_KEY;
  }

  // 2. Check secrets file
  const secretsPath = path.join(
    process.env.HOME || '/home/ubuntu',
    '.secrets',
    'hume.json'
  );

  try {
    const raw = fs.readFileSync(secretsPath, 'utf-8');
    const secrets = JSON.parse(raw);
    if (secrets.api_key) {
      return secrets.api_key;
    }
  } catch {
    // File doesn't exist or isn't valid JSON — that's fine
  }

  return null;
}

/**
 * Synthesize speech using Hume TTS
 *
 * @param text - Text to speak (should be under 500 chars)
 * @returns Base64 audio and mime type, or null if TTS unavailable
 */
export async function synthesizeSpeech(text: string): Promise<TTSResult | null> {
  const apiKey = getHumeApiKey();
  if (!apiKey) {
    console.warn('[Hume TTS] No API key available — voice synthesis disabled');
    return null;
  }

  // Truncate if somehow still too long (caller should handle this)
  const safeText = text.length > MAX_TEXT_LENGTH
    ? text.slice(0, MAX_TEXT_LENGTH - 3) + '...'
    : text;

  try {
    const response = await fetch(HUME_TTS_URL, {
      method: 'POST',
      headers: {
        'X-Hume-Api-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        utterances: [
          {
            text: safeText,
            description: VOICE_DESCRIPTION,
            voice: {
              id: NIGEL_VOICE_ID,
            },
          },
        ],
        format: {
          type: 'mp3',
        },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => 'unknown');
      console.error(`[Hume TTS] API error ${response.status}: ${errorBody}`);
      return null;
    }

    const data = (await response.json()) as HumeTTSResponse;

    if (!data.generations || data.generations.length === 0 || !data.generations[0].audio) {
      console.error('[Hume TTS] No audio in response');
      return null;
    }

    return {
      audio: data.generations[0].audio,
      mimeType: 'audio/mpeg',
    };
  } catch (error) {
    console.error('[Hume TTS] Request failed:', (error as Error).message);
    return null;
  }
}

/**
 * Check whether voice synthesis is available
 */
export function isVoiceAvailable(): boolean {
  return getHumeApiKey() !== null;
}

export { MAX_TEXT_LENGTH };
