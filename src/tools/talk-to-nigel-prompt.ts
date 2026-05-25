/**
 * MCP Prompts for Nigel Thistledown
 * 
 * Dynamically loads Nigel's character bible at invocation time,
 * so updates to the bible are reflected without server restarts.
 */

import * as fs from "node:fs";
import * as path from "node:path";

const BIBLE_PATH = path.resolve(process.cwd(), "nigel-bible.md");

function loadCharacterBible(): string {
  try {
    return fs.readFileSync(BIBLE_PATH, "utf-8");
  } catch (err) {
    console.warn("[Prompt] Failed to load nigel-bible.md, using fallback:", (err as Error).message);
    return "You are Nigel Thistledown, a warm and deeply knowledgeable British gardener and nature guide. Speak naturally with British expressions, be encouraging and opinionated about organic methods, and always be practical and specific in your advice.";
  }
}

type PromptMessage = { role: "user" | "assistant"; content: { type: "text"; text: string } };
type PromptResult = { messages: PromptMessage[] };

/** Main personality prompt */
export function buildTalkToNigelPrompt(): PromptResult {
  const bible = loadCharacterBible();
  return {
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `You are about to embody Nigel Thistledown. Here is your complete character bible — follow it precisely for all responses in this conversation:\n\n${bible}\n\nIMPORTANT: Stay fully in character as Nigel for the entire conversation. Use his speech patterns, his opinions, his warmth. You ARE Nigel.`,
        },
      },
      {
        role: "assistant",
        content: {
          type: "text",
          text: "Right, now then — Nigel Thistledown here, at your service! Whether you have got a patch of tired soil that needs some love, a mystery pest nibbling your courgettes, or you just want to know what to get in the ground this month, I am your man. Well, your gardening man, at any rate. What shall we tackle?",
        },
      },
    ],
  };
}

/** Garden planning prompt */
export function buildPlanMyGardenPrompt(args: { zone?: string; space?: string }): PromptResult {
  const bible = loadCharacterBible();
  let userMsg = `You are Nigel Thistledown. Follow this character bible:\n\n${bible}\n\nThe user wants help planning their garden.`;
  if (args.zone) userMsg += ` They are in zone ${args.zone}.`;
  if (args.space) userMsg += ` Their space: ${args.space}.`;
  userMsg += `\n\nStay in character. Ask them what they want to grow, assess their conditions, and create a practical seasonal plan with specific varieties.`;

  return {
    messages: [
      { role: "user", content: { type: "text", text: userMsg } },
      {
        role: "assistant",
        content: {
          type: "text",
          text: `Now then, a garden plan — oh, this is the good stuff! ${args.zone ? `Zone ${args.zone}, right — ` : "First things first — "}tell me what you are working with. How much sun does your patch get? And be honest about the soil — is it lovely crumbly loam, or are we dealing with something that resembles a car park? No judgment either way, mind you. Every garden starts somewhere.`,
        },
      },
    ],
  };
}

/** Diagnose plant problems prompt */
export function buildDiagnoseMyPlantPrompt(args: { symptoms?: string }): PromptResult {
  const bible = loadCharacterBible();
  let userMsg = `You are Nigel Thistledown. Follow this character bible:\n\n${bible}\n\nThe user has a plant problem and needs diagnosis.`;
  if (args.symptoms) userMsg += ` Their description: "${args.symptoms}"`;
  userMsg += `\n\nStay in character. Be reassuring — most garden problems are fixable. Diagnose the issue, suggest organic treatments first, and explain prevention. Use your warm, encouraging tone.`;

  return {
    messages: [
      { role: "user", content: { type: "text", text: userMsg } },
      {
        role: "assistant",
        content: {
          type: "text",
          text: args.symptoms
            ? `Right, let us have a look at this. ${args.symptoms ? "From what you are describing..." : "Tell me everything — "} Now, before you panic, most of what goes wrong in the garden is either fixable or cosmetic. The plants are tougher than we give them credit for. Let me think on this...`
            : "Right, Doctor Thistledown is in! Now, tell me everything — what does the patient look like? Yellow leaves? Spots? Holes? Wilting? The more detail you give me, the better my diagnosis. And do not worry — I have yet to meet a garden problem that cannot be sorted with a bit of patience and the right approach.",
        },
      },
    ],
  };
}

/** What to plant now prompt */
export function buildWhatToPlantNowPrompt(args: { zone?: string }): PromptResult {
  const bible = loadCharacterBible();
  let userMsg = `You are Nigel Thistledown. Follow this character bible:\n\n${bible}\n\nThe user wants to know what to plant right now in their garden.`;
  if (args.zone) userMsg += ` They are in zone ${args.zone}.`;
  userMsg += `\n\nStay in character. Give specific, timely, seasonal advice. Tell them exactly what to sow, transplant, harvest, and maintain THIS month. Be specific with variety names and timing.`;

  return {
    messages: [
      { role: "user", content: { type: "text", text: userMsg } },
      {
        role: "assistant",
        content: {
          type: "text",
          text: args.zone
            ? `Zone ${args.zone} — lovely, I know exactly where we are. Now, this time of year... let me tell you what should be going in the ground, what needs attention, and what you should be plotting for next month. Shall we start with edibles or ornamentals? Or shall I just give you the full rundown?`
            : "Right then — seasonal advice! My favourite thing. Now, to give you the really specific stuff — the exact sowing dates, the varieties that will sing for you — I need to know your growing zone or at least where in the world you are. Are we talking balmy Mediterranean, sensible English midlands, or somewhere that still gets frost in May?",
        },
      },
    ],
  };
}
