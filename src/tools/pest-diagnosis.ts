import { z } from "zod";
import { PEST_DIAGNOSIS_PROMPT } from "../character.js";
import { callLLM } from "../llm.js";
import { getPlantImage } from "../plant-images.js";

export const pestDiagnosisSchema = z.object({
  symptoms: z.string().describe("Describe the symptoms you see (e.g., \"yellowing leaves with small white flies\", \"black spots on rose leaves\", \"holes in lettuce leaves\")"),
  plant: z.string().optional().describe("The affected plant, if known (e.g., \"tomato\", \"rose\", \"courgette\")"),
  location: z.string().optional().describe("Where the plant is growing (e.g., \"greenhouse\", \"outdoor raised bed in zone 6\", \"windowsill\")"),
});

export type PestDiagnosisInput = z.infer<typeof pestDiagnosisSchema>;

type ContentItem =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

export async function pestDiagnosis(input: PestDiagnosisInput): Promise<{ content: ContentItem[]; [key: string]: unknown }> {
  const userMessage = buildUserMessage(input);

  // Determine what to search an image for — the plant name if provided
  const imageQuery = input.plant || input.symptoms.split(",")[0].trim();

  const [textResult, plantImage] = await Promise.all([
    callLLM(PEST_DIAGNOSIS_PROMPT, userMessage),
    getPlantImage(imageQuery).catch(() => null),
  ]);

  const content: ContentItem[] = [
    { type: "text" as const, text: textResult },
  ];

  if (plantImage) {
    content.push({
      type: "image" as const,
      data: plantImage.data,
      mimeType: plantImage.mimeType,
    });
  }

  return { content };
}

function buildUserMessage(input: PestDiagnosisInput): string {
  let msg = `I need help diagnosing a plant problem.\n`;
  msg += `- Symptoms: ${input.symptoms}\n`;
  if (input.plant) {
    msg += `- Plant: ${input.plant}\n`;
  }
  if (input.location) {
    msg += `- Location: ${input.location}\n`;
  }
  return msg;
}
