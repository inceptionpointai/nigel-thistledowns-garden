import { z } from 'zod';
import { PLANT_CARE_PROMPT } from '../character.js';
import { callLLM } from '../llm.js';
import { getPlantImage } from '../plant-images.js';

export const plantCareSchema = z.object({
  plant: z.string().describe('Plant name or description (e.g., "lavender", "cherry tomatoes", "the purple flowering thing in my garden")'),
  zone: z.string().optional().describe('USDA hardiness zone or location, helps with specific care advice'),
  situation: z.string().optional().describe('Current situation — growing conditions, problems observed, etc. (e.g., "leaves turning yellow", "growing in a container on north-facing balcony")'),
  growing_method: z.string().optional().describe('How they\'re growing it (e.g., "container", "raised bed", "in-ground", "greenhouse")'),
});

export type PlantCareInput = z.infer<typeof plantCareSchema>;

type ContentItem =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

export async function plantCare(input: PlantCareInput): Promise<{ content: ContentItem[]; [key: string]: unknown }> {
  const userMessage = buildUserMessage(input);

  // Run LLM call and image fetch in parallel for speed
  const [textResult, plantImage] = await Promise.all([
    callLLM(PLANT_CARE_PROMPT, userMessage),
    getPlantImage(input.plant).catch(() => null), // Never let image failure break text
  ]);

  const content: ContentItem[] = [
    { type: 'text' as const, text: textResult },
  ];

  if (plantImage) {
    content.push({
      type: 'image' as const,
      data: plantImage.data,
      mimeType: plantImage.mimeType,
    });
  }

  return { content };
}

function buildUserMessage(input: PlantCareInput): string {
  let msg = `I need care advice for: ${input.plant}\n`;
  if (input.zone) {
    msg += `- Zone/Location: ${input.zone}\n`;
  }
  if (input.situation) {
    msg += `- Current situation: ${input.situation}\n`;
  }
  if (input.growing_method) {
    msg += `- Growing method: ${input.growing_method}\n`;
  }
  return msg;
}
