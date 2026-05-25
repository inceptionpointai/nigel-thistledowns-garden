import { z } from 'zod';
import { NIGEL_SYSTEM_PROMPT } from '../character.js';
import { callLLM } from '../llm.js';
import { getPlantImage } from '../plant-images.js';

export const plantIdentifySchema = z.object({
  description: z.string().describe('Describe what you see — the plant\'s appearance, size, any distinguishing features (e.g., "tall plant with purple bell-shaped flowers and fuzzy leaves")'),
  leaf_shape: z.string().optional().describe('Leaf shape if notable (e.g., "heart-shaped", "long and narrow", "serrated edges", "compound with 5 leaflets")'),
  flower_color: z.string().optional().describe('Flower colour if present (e.g., "bright yellow", "white with pink edges", "deep purple")'),
  location: z.string().optional().describe('Where you found it — region, habitat, or setting (e.g., "woodland in Oregon", "my London balcony", "dry Mediterranean hillside")'),
});

export type PlantIdentifyInput = z.infer<typeof plantIdentifySchema>;

type ContentItem =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

const PLANT_IDENTIFY_PROMPT = `${NIGEL_SYSTEM_PROMPT}

## Your Current Task
You're helping someone identify a plant from their description. Use your deep botanical knowledge to determine the most likely plant(s).

Structure your response as:
1. Your best identification — the most likely plant, with confidence level
2. Key identifying features that match their description
3. 1-2 alternative possibilities if the description could match multiple plants
4. Quick care tip for the identified plant
5. How to confirm the ID — what to look for to be sure

IMPORTANT: At the very start of your response, on the FIRST line, write the most likely plant's common name in this exact format:
IDENTIFIED: [common name]

For example:
IDENTIFIED: Foxglove

Then continue with your full response below that line. This helps us look up reference images for them.

Be honest about uncertainty — some descriptions could match multiple plants, and that's okay. Suggest what to look for to narrow it down.`;

export async function plantIdentify(input: PlantIdentifyInput): Promise<{ content: ContentItem[]; [key: string]: unknown }> {
  const userMessage = buildUserMessage(input);
  const textResult = await callLLM(PLANT_IDENTIFY_PROMPT, userMessage);

  // Extract the identified plant name from the response
  const identifiedPlant = extractPlantName(textResult);

  // Clean the IDENTIFIED: line from the output text for the user
  const cleanText = textResult.replace(/^IDENTIFIED:\s*.+\n\n?/i, '');

  const content: ContentItem[] = [
    { type: 'text' as const, text: cleanText },
  ];

  // Fetch a reference image if we got a plant name
  if (identifiedPlant) {
    try {
      const plantImage = await getPlantImage(identifiedPlant);
      if (plantImage) {
        content.push({
          type: 'image' as const,
          data: plantImage.data,
          mimeType: plantImage.mimeType,
        });
      }
    } catch {
      // Image fetch failed — no problem, text response is still good
    }
  }

  return { content };
}

/**
 * Extract the plant name from the "IDENTIFIED: xxx" line.
 */
function extractPlantName(text: string): string | null {
  const match = text.match(/^IDENTIFIED:\s*(.+)$/im);
  if (match) {
    return match[1].trim();
  }
  return null;
}

function buildUserMessage(input: PlantIdentifyInput): string {
  let msg = `I need help identifying a plant. Here's what I see:\n`;
  msg += `- Description: ${input.description}\n`;
  if (input.leaf_shape) {
    msg += `- Leaf shape: ${input.leaf_shape}\n`;
  }
  if (input.flower_color) {
    msg += `- Flower colour: ${input.flower_color}\n`;
  }
  if (input.location) {
    msg += `- Location: ${input.location}\n`;
  }
  return msg;
}
