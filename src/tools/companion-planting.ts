import { z } from "zod";
import { COMPANION_PLANTING_PROMPT } from "../character.js";
import { callLLM } from "../llm.js";

export const companionPlantingSchema = z.object({
  plants: z.string().describe("Plant or comma-separated list of plants (e.g., \"tomatoes\", \"tomatoes, basil, peppers\")"),
  goals: z.string().optional().describe("What you are optimising for: \"pest control\", \"pollination\", \"space saving\", or \"flavor\""),
});

export type CompanionPlantingInput = z.infer<typeof companionPlantingSchema>;

export async function companionPlanting(input: CompanionPlantingInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(COMPANION_PLANTING_PROMPT, userMessage);
}

function buildUserMessage(input: CompanionPlantingInput): string {
  let msg = `I need companion planting advice for: ${input.plants}\n`;
  if (input.goals) {
    msg += `- Goals: ${input.goals}\n`;
  }
  return msg;
}
