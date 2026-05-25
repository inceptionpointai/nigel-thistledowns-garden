import { z } from 'zod';
import { SEASONAL_ADVICE_PROMPT } from '../character.js';
import { callLLM } from '../llm.js';

export const seasonalAdviceSchema = z.object({
  zone: z.string().describe('USDA hardiness zone (e.g., "7b", "9a") or location (e.g., "Portland, Oregon", "London, UK")'),
  month: z.string().optional().describe('Month for advice (e.g., "March", "July"). Defaults to current month if not specified.'),
  garden_type: z.string().optional().describe('Type of garden (e.g., "vegetable", "flower", "mixed", "container")'),
  specific_concerns: z.string().optional().describe('Any specific concerns or questions about the season'),
});

export type SeasonalAdviceInput = z.infer<typeof seasonalAdviceSchema>;

export async function seasonalAdvice(input: SeasonalAdviceInput): Promise<string> {
  const month = input.month || getCurrentMonth();
  const userMessage = buildUserMessage({ ...input, month });
  return callLLM(SEASONAL_ADVICE_PROMPT, userMessage);
}

function getCurrentMonth(): string {
  return new Date().toLocaleString('en-GB', { month: 'long' });
}

function buildUserMessage(input: SeasonalAdviceInput): string {
  let msg = `What should I be doing in my garden right now?\n`;
  msg += `- Location/Zone: ${input.zone}\n`;
  msg += `- Month: ${input.month}\n`;
  if (input.garden_type) {
    msg += `- Garden type: ${input.garden_type}\n`;
  }
  if (input.specific_concerns) {
    msg += `- Specific concerns: ${input.specific_concerns}\n`;
  }
  return msg;
}
