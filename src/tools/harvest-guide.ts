import { z } from "zod";
import { HARVEST_GUIDE_PROMPT } from "../character.js";
import { callLLM } from "../llm.js";

export const harvestGuideSchema = z.object({
  crop: z.string().describe("The crop you want to harvest (e.g., \"tomatoes\", \"butternut squash\", \"lavender\", \"garlic\")"),
  zone: z.string().optional().describe("USDA hardiness zone or location for timing advice"),
  situation: z.string().optional().describe("Any specific situation (e.g., \"first time growing these\", \"they have been on the vine for weeks\", \"got a massive glut\")"),
});

export type HarvestGuideInput = z.infer<typeof harvestGuideSchema>;

export async function harvestGuide(input: HarvestGuideInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(HARVEST_GUIDE_PROMPT, userMessage);
}

function buildUserMessage(input: HarvestGuideInput): string {
  let msg = `I need harvest guidance for: ${input.crop}\n`;
  if (input.zone) {
    msg += `- Zone/Location: ${input.zone}\n`;
  }
  if (input.situation) {
    msg += `- Situation: ${input.situation}\n`;
  }
  return msg;
}
