import { z } from "zod";
import { SOIL_ADVICE_PROMPT } from "../character.js";
import { callLLM } from "../llm.js";

export const soilAdviceSchema = z.object({
  soil_type: z.string().optional().describe("Your soil type if known (e.g., \"heavy clay\", \"sandy\", \"chalky\", \"loam\", \"not sure\")"),
  problems: z.string().optional().describe("Any soil problems (e.g., \"waterlogged in winter\", \"very compacted\", \"nothing grows well\", \"acidic\")"),
  goals: z.string().optional().describe("What you want to achieve (e.g., \"grow vegetables\", \"improve drainage\", \"start a no-dig bed\", \"build raised beds\")"),
  zone: z.string().optional().describe("USDA hardiness zone or location for climate-specific advice"),
});

export type SoilAdviceInput = z.infer<typeof soilAdviceSchema>;

export async function soilAdvice(input: SoilAdviceInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(SOIL_ADVICE_PROMPT, userMessage);
}

function buildUserMessage(input: SoilAdviceInput): string {
  let msg = `I need soil advice.\n`;
  if (input.soil_type) {
    msg += `- Soil type: ${input.soil_type}\n`;
  }
  if (input.problems) {
    msg += `- Problems: ${input.problems}\n`;
  }
  if (input.goals) {
    msg += `- Goals: ${input.goals}\n`;
  }
  if (input.zone) {
    msg += `- Zone/Location: ${input.zone}\n`;
  }
  return msg;
}
