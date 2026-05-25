import { z } from "zod";
import { GARDEN_CALENDAR_PROMPT } from "../character.js";
import { callLLM } from "../llm.js";

export const gardenCalendarSchema = z.object({
  zone: z.string().describe("USDA hardiness zone or location (e.g., \"zone 7b\", \"Pacific Northwest\", \"London\")"),
  garden_type: z.string().optional().describe("Type of garden: \"vegetable\", \"flower\", \"herb\", or \"mixed\""),
  preferences: z.string().optional().describe("Any preferences or constraints (e.g., \"organic only\", \"small balcony\", \"want lots of pollinators\", \"first year gardener\")"),
});

export type GardenCalendarInput = z.infer<typeof gardenCalendarSchema>;

export async function gardenCalendar(input: GardenCalendarInput): Promise<string> {
  const userMessage = buildUserMessage(input);
  return callLLM(GARDEN_CALENDAR_PROMPT, userMessage);
}

function buildUserMessage(input: GardenCalendarInput): string {
  let msg = `I need a year-round planting calendar for: ${input.zone}\n`;
  if (input.garden_type) {
    msg += `- Garden type: ${input.garden_type}\n`;
  }
  if (input.preferences) {
    msg += `- Preferences: ${input.preferences}\n`;
  }
  return msg;
}
