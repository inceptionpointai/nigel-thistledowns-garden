/**
 * MCP Server Factory — Creates a fresh McpServer per session
 * 
 * Each transport connection needs its own McpServer instance.
 * This factory registers all of Nigel's tools on a new server.
 * 
 * Now with analytics: each tool call is tracked for logging, PostHog, and stats.
 * Now with image support: plant_care and plant_identify return images alongside text.
 */

import { z } from "zod";
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { gardenPlanSchema, gardenPlan } from './tools/garden-plan.js';
import { seasonalAdviceSchema, seasonalAdvice } from './tools/seasonal-advice.js';
import { plantCareSchema, plantCare } from './tools/plant-care.js';
import { plantIdentifySchema, plantIdentify } from './tools/plant-identify.js';
import { contentResearchSchema, contentResearch } from './tools/content-research.js';
import { gardenCalendarSchema, gardenCalendar } from './tools/garden-calendar.js';
import { companionPlantingSchema, companionPlanting } from './tools/companion-planting.js';
import { pestDiagnosisSchema, pestDiagnosis } from './tools/pest-diagnosis.js';
import { harvestGuideSchema, harvestGuide } from './tools/harvest-guide.js';
import { soilAdviceSchema, soilAdvice } from './tools/soil-advice.js';
import { trackToolCall } from './analytics.js';
import { nigelVoiceSchema, nigelVoice } from "./tools/nigel-voice.js";
import { podcastSearchSchema, podcastSearch } from "./tools/podcast-search.js";
import { buildTalkToNigelPrompt, buildPlanMyGardenPrompt, buildDiagnoseMyPlantPrompt, buildWhatToPlantNowPrompt } from "./tools/talk-to-nigel-prompt.js";

interface ServerContext {
  sessionId: string;
}

export function createMcpServer(context?: ServerContext): McpServer {
  const server = new McpServer({
    name: 'nigel-thistledown',
    version: '1.0.0',
  });

  const sessionId = context?.sessionId || 'unknown';

  // --- garden_plan ---
  server.tool(
    'garden_plan',
    'Create a seasonal planting plan tailored to your zone, space, and goals. Nigel will design a practical, month-by-month garden plan with specific plant varieties, spacing, companion planting, and timing.',
    gardenPlanSchema.shape,
    {
      title: 'Garden Plan',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'garden_plan');
      try {
        const result = await gardenPlan(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- seasonal_advice ---
  server.tool(
    'seasonal_advice',
    'Get timely gardening advice for your location and time of year. Nigel tells you exactly what to plant, prune, harvest, and prepare for right now.',
    seasonalAdviceSchema.shape,
    {
      title: 'Seasonal Advice',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'seasonal_advice');
      try {
        const result = await seasonalAdvice(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- plant_care (now with images!) ---
  server.tool(
    'plant_care',
    'Get detailed care instructions for any plant, with a reference photo when available. Nigel covers growing conditions, common problems, organic solutions, companion planting, and his personal tips from years of experience.',
    plantCareSchema.shape,
    {
      title: 'Plant Care',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'plant_care');
      try {
        const result = await plantCare(input);
        finish('success');
        // plantCare now returns { content: [...] } with text + optional image
        return result;
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- plant_identify (new! with images) ---
  server.tool(
    'plant_identify',
    'Describe a plant you\'ve seen and Nigel will help identify it, returning his best guess along with a reference photo. Tell him about the leaves, flowers, size, location — the more detail, the better the identification.',
    plantIdentifySchema.shape,
    {
      title: 'Plant Identifier',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'plant_identify');
      try {
        const result = await plantIdentify(input);
        finish('success');
        // plantIdentify returns { content: [...] } with text + optional image
        return result;
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- content_research ---
  server.tool(
    'content_research',
    'Research a gardening topic for content creation. Nigel analyses the content landscape, identifies gaps, suggests unique angles, and gives format-specific advice — drawing on his experience hosting 1,000+ podcast episodes.',
    contentResearchSchema.shape,
    {
      title: 'Content Research',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'content_research');
      try {
        const result = await contentResearch(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );


  // --- garden_calendar ---
  server.tool(
    'garden_calendar',
    'Get a personalised year-round planting calendar for your zone. Nigel creates a month-by-month guide covering what to sow, transplant, harvest, and maintain — with specific varieties and timing.',
    gardenCalendarSchema.shape,
    {
      title: 'Garden Calendar',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'garden_calendar');
      try {
        const result = await gardenCalendar(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- companion_planting ---
  server.tool(
    'companion_planting',
    'Get companion planting advice — which plants thrive together, which to keep apart, and the science behind it. Nigel gives practical layout suggestions for your specific plant combinations.',
    companionPlantingSchema.shape,
    {
      title: 'Companion Planting',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'companion_planting');
      try {
        const result = await companionPlanting(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- pest_diagnosis (with images!) ---
  server.tool(
    'pest_diagnosis',
    'Diagnose plant problems from symptoms. Nigel identifies likely pests, diseases, or deficiencies with organic treatment options, prevention tips, and a reference image when available.',
    pestDiagnosisSchema.shape,
    {
      title: 'Pest Diagnosis',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'pest_diagnosis');
      try {
        const result = await pestDiagnosis(input);
        finish('success');
        // pestDiagnosis returns { content: [...] } with text + optional image
        return result;
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- harvest_guide ---
  server.tool(
    'harvest_guide',
    'Learn when and how to harvest any crop. Nigel covers the visual signs of readiness, picking technique, storage tips, and what to do with a glut.',
    harvestGuideSchema.shape,
    {
      title: 'Harvest Guide',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'harvest_guide');
      try {
        const result = await harvestGuide(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- soil_advice ---
  server.tool(
    'soil_advice',
    'Get soil health guidance — amendments, composting, pH management, drainage, mulching, and cover crops. Nigel champions the no-dig philosophy with a practical organic approach.',
    soilAdviceSchema.shape,
    {
      title: 'Soil Advice',
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, 'soil_advice');
      try {
        const result = await soilAdvice(input);
        finish('success');
        return { content: [{ type: 'text' as const, text: result }] };
      } catch (error) {
        finish('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        return {
          content: [{ type: 'text' as const, text: `Right, we've hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );


  // --- MCP Prompt: Talk to Nigel ---
  server.prompt(
    "talk_to_nigel",
    "Start a conversation with Nigel Thistledown, your AI gardening expert. Nigel responds in character with his warm British personality, practical wisdom, and strong opinions on organic gardening.",
    () => {
      return buildTalkToNigelPrompt();
    }
  );
  // --- MCP Prompt: Plan My Garden ---
  server.prompt(
    "plan_my_garden",
    "Get a personalised garden plan from Nigel. Tell him your zone, space, and goals — he will design a practical seasonal planting guide with specific varieties.",
    { zone: z.string().optional().describe("Your USDA hardiness zone (e.g. 7b, 9a)"), space: z.string().optional().describe("Your garden space (e.g. 4x8 raised bed, small balcony)") },
    (args) => {
      return buildPlanMyGardenPrompt(args);
    }
  );

  // --- MCP Prompt: Diagnose My Plant ---
  server.prompt(
    "diagnose_my_plant",
    "Something wrong in the garden? Describe the symptoms and Nigel will diagnose the problem, suggest organic treatments, and help prevent it from coming back.",
    { symptoms: z.string().optional().describe("Describe what you are seeing (e.g. yellow leaves, brown spots, wilting)") },
    (args) => {
      return buildDiagnoseMyPlantPrompt(args);
    }
  );

  // --- MCP Prompt: What to Plant Now ---
  server.prompt(
    "what_to_plant_now",
    "Get timely seasonal advice from Nigel — exactly what to sow, transplant, harvest, and maintain this month, tailored to your growing zone.",
    { zone: z.string().optional().describe("Your USDA hardiness zone (e.g. 7b, 9a)") },
    (args) => {
      return buildWhatToPlantNowPrompt(args);
    }
  );


  // --- nigel_voice ---
  server.tool(
    "nigel_voice",
    "Hear Nigel speak! Get audio of Nigel Thistledown sharing gardening wisdom in his own voice. Perfect for a quick tip or a warm bit of encouragement for your garden.",
    nigelVoiceSchema.shape,
    {
      title: "Nigel's Voice",
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, "nigel_voice");
      try {
        const result = await nigelVoice(input);
        finish("success");
        return result;
      } catch (error) {
        finish("error");
        const message = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text" as const, text: `Right, we have hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );

  // --- podcast_search ---
  server.tool(
    "podcast_search",
    "Search Nigel Thistledown's podcast library of 1,000+ gardening episodes. Find specific episodes about any gardening topic, with direct links to listen.",
    podcastSearchSchema.shape,
    {
      title: "Podcast Search",
      readOnlyHint: true,
    },
    async (input) => {
      const finish = trackToolCall(sessionId, "podcast_search");
      try {
        const result = await podcastSearch(input);
        finish("success");
        return result;
      } catch (error) {
        finish("error");
        const message = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text" as const, text: `Right, we have hit a snag: ${message}` }],
          isError: true,
        };
      }
    }
  );


  return server;
}
