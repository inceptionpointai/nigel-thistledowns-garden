/**
 * nigel_voice — Hear Nigel speak!
 *
 * Uses Hume TTS to generate audio of Nigel Thistledown's voice.
 * Falls back gracefully to text-only if voice isn't available.
 */

import { z } from 'zod';
import { synthesizeSpeech, isVoiceAvailable, MAX_TEXT_LENGTH } from '../hume-tts.js';
import { callLLM } from '../llm.js';
import { VOICE_CONDENSING_PROMPT } from '../character.js';

export const nigelVoiceSchema = z.object({
  text: z.string().describe(
    'What Nigel should say — a gardening tip, encouragement, seasonal advice, or any wisdom you\'d like to hear in his voice'
  ),
  topic: z.string().optional().describe(
    'Context for better delivery (e.g., "spring planting", "composting basics") — helps Nigel find the right tone'
  ),
});

export type NigelVoiceInput = z.infer<typeof nigelVoiceSchema>;

type ContentItem =
  | { type: 'text'; text: string }
  | { type: 'audio'; data: string; mimeType: string };

/**
 * Condense long text into something suitable for spoken delivery.
 * Uses the LLM with Nigel's voice-condensing prompt.
 */
async function condenseForSpeech(text: string, topic?: string): Promise<string> {
  const context = topic ? ` The topic is: ${topic}.` : '';
  const userMessage = `Please condense the following into a warm, spoken version under ${MAX_TEXT_LENGTH} characters. Keep Nigel's personality and key points.${context}\n\nOriginal text:\n${text}`;

  try {
    const condensed = await callLLM(VOICE_CONDENSING_PROMPT, userMessage);
    // Ensure it's actually shorter
    if (condensed.length <= MAX_TEXT_LENGTH) {
      return condensed;
    }
    // If LLM still went long, hard truncate at a sentence boundary
    const truncated = condensed.slice(0, MAX_TEXT_LENGTH);
    const lastSentence = truncated.lastIndexOf('.');
    return lastSentence > MAX_TEXT_LENGTH * 0.5
      ? truncated.slice(0, lastSentence + 1)
      : truncated;
  } catch (error) {
    console.warn('[Voice] Failed to condense text:', (error as Error).message);
    // Fallback: take the first N chars at a sentence boundary
    const truncated = text.slice(0, MAX_TEXT_LENGTH);
    const lastSentence = truncated.lastIndexOf('.');
    return lastSentence > 100 ? truncated.slice(0, lastSentence + 1) : truncated;
  }
}

export async function nigelVoice(
  input: NigelVoiceInput
): Promise<{ content: ContentItem[] }> {
  const { text, topic } = input;

  // Check if voice is available at all
  if (!isVoiceAvailable()) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `🎙️ Voice isn't set up yet — but here's what Nigel would say:\n\n"${text}"`,
        },
      ],
    };
  }

  // Prepare text for TTS — condense if too long
  let spokenText: string;
  if (text.length <= MAX_TEXT_LENGTH) {
    spokenText = text;
  } else {
    console.log(`[Voice] Text too long (${text.length} chars), condensing for speech...`);
    spokenText = await condenseForSpeech(text, topic);
  }

  // Generate audio
  const result = await synthesizeSpeech(spokenText);

  if (!result) {
    // TTS failed — return text fallback
    return {
      content: [
        {
          type: 'text' as const,
          text: `🎙️ Nigel's voice had a bit of a wobble there — couldn't generate audio this time. But here's what he'd say:\n\n"${spokenText}"`,
        },
      ],
    };
  }

  // Success — return both text context and audio
  const content: ContentItem[] = [
    {
      type: 'text' as const,
      text: `🎙️ Here's Nigel${topic ? ` on ${topic}` : ''}:`,
    },
    {
      type: 'audio' as const,
      data: result.audio,
      mimeType: result.mimeType,
    },
  ];

  // If we condensed, include what was actually spoken
  if (text.length > MAX_TEXT_LENGTH) {
    content.push({
      type: 'text' as const,
      text: `_(Spoken version, condensed from longer text:)_\n"${spokenText}"`,
    });
  }

  return { content };
}
