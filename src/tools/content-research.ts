import { z } from 'zod';
import { CONTENT_RESEARCH_PROMPT } from '../character.js';
import { callLLM } from '../llm.js';

export const contentResearchSchema = z.object({
  topic: z.string().describe('Gardening topic to research (e.g., "companion planting for beginners", "no-dig gardening", "growing herbs indoors")'),
  content_format: z.string().describe('Content format being created (e.g., "YouTube video", "podcast episode", "blog post", "Instagram series", "TikTok")'),
  target_audience: z.string().optional().describe('Target audience (e.g., "beginner urban gardeners", "experienced allotment holders", "apartment dwellers")'),
  existing_angle: z.string().optional().describe('Any angle already being considered, so Nigel can refine or redirect'),
});

export type ContentResearchInput = z.infer<typeof contentResearchSchema>;

export async function contentResearch(input: ContentResearchInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(CONTENT_RESEARCH_PROMPT, userMessage);
}

function buildUserMessage(input: ContentResearchInput): string {
  let msg = `I'm creating content about gardening and need your help researching:\n`;
  msg += `- Topic: ${input.topic}\n`;
  msg += `- Format: ${input.content_format}\n`;
  if (input.target_audience) {
    msg += `- Target audience: ${input.target_audience}\n`;
  }
  if (input.existing_angle) {
    msg += `- Angle I'm considering: ${input.existing_angle}\n`;
  }
  return msg;
}
