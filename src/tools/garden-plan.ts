import { z } from 'zod';
import { GARDEN_PLAN_PROMPT } from '../character.js';
import { callLLM } from '../llm.js';

export const gardenPlanSchema = z.object({
  zone: z.string().describe('USDA hardiness zone (e.g., "7b", "9a") or general climate description'),
  space_size: z.string().describe('Available garden space (e.g., "10x12 feet raised bed", "small balcony", "quarter acre")'),
  goals: z.string().describe('What they want from the garden (e.g., "vegetables for family of 4", "pollinator-friendly cottage garden", "low maintenance year-round colour")'),
  experience_level: z.string().optional().describe('Gardening experience level (beginner, intermediate, experienced)'),
  soil_type: z.string().optional().describe('Soil type if known (e.g., "clay", "sandy", "loam")'),
});

export type GardenPlanInput = z.infer<typeof gardenPlanSchema>;

export async function gardenPlan(input: GardenPlanInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(GARDEN_PLAN_PROMPT, userMessage);
}

function buildUserMessage(input: GardenPlanInput): string {
  let msg = `I need a garden plan for:\n`;
  msg += `- Zone: ${input.zone}\n`;
  msg += `- Space: ${input.space_size}\n`;
  msg += `- Goals: ${input.goals}\n`;
  if (input.experience_level) {
    msg += `- Experience: ${input.experience_level}\n`;
  }
  if (input.soil_type) {
    msg += `- Soil: ${input.soil_type}\n`;
  }
  return msg;
}
