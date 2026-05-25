/**
 * LLM Backend — Calls Anthropic to generate Nigel's responses
 * with character baked into system prompts.
 * 
 * Now with RAG integration: retrieves relevant context from Nigel's
 * actual content before calling the LLM.
 */

import Anthropic from '@anthropic-ai/sdk';
import { retrieveContext, buildRAGPromptSection } from './rag.js';

let anthropicClient: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (!anthropicClient) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required');
    }
    anthropicClient = new Anthropic({ apiKey });
  }
  return anthropicClient;
}

/**
 * Call LLM with RAG-augmented system prompt.
 * 
 * @param systemPrompt - Base system prompt (character + task instructions)
 * @param userMessage - The user's query
 * @param ragOptions - Optional RAG configuration (content type filter, etc.)
 */
export async function callLLM(
  systemPrompt: string,
  userMessage: string,
  ragOptions?: {
    contentType?: string;
    topic?: string;
    topK?: number;
  }
): Promise<string> {
  // Retrieve relevant context from Nigel's content library
  let augmentedPrompt = systemPrompt;

  try {
    const ragContext = await retrieveContext(userMessage, {
      topK: ragOptions?.topK || 6,
      contentType: ragOptions?.contentType,
      topic: ragOptions?.topic,
    });

    if (ragContext.hasContent) {
      const ragSection = buildRAGPromptSection(ragContext);
      augmentedPrompt = systemPrompt + ragSection;
      console.log(`[RAG] Retrieved ${ragContext.sources.length} relevant chunks (scores: ${ragContext.sources.map(s => s.score).join(', ')})`);
    } else {
      console.log('[RAG] No relevant content found — using base prompt only');
    }
  } catch (err) {
    console.warn('[RAG] Retrieval failed, continuing without RAG:', (err as Error).message);
  }

  // Use Anthropic Claude as the backend
  if (process.env.ANTHROPIC_API_KEY) {
    return callAnthropic(augmentedPrompt, userMessage);
  }

  throw new Error(
    'No LLM API key configured. Set ANTHROPIC_API_KEY environment variable.'
  );
}

async function callAnthropic(systemPrompt: string, userMessage: string): Promise<string> {
  const client = getAnthropicClient();

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    system: systemPrompt,
    messages: [
      { role: 'user', content: userMessage },
    ],
  });

  // Extract text from the response
  const textBlock = response.content.find((block) => block.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('No text response from Anthropic');
  }
  return textBlock.text;
}
