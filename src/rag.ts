/**
 * RAG Module — Retrieval-Augmented Generation for Nigel's MCP
 * 
 * Embeds a query via OpenAI, searches Qdrant for relevant chunks,
 * and formats the context for inclusion in LLM prompts.
 * 
 * Connects to Qdrant at localhost:6333 (both services run on team-cb).
 */

const QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const COLLECTION_NAME = 'nigel-knowledge';
const EMBEDDING_MODEL = 'text-embedding-3-small';
const DEFAULT_TOP_K = 6;
const SCORE_THRESHOLD = 0.25;   // minimum cosine similarity
const MAX_CONTEXT_CHARS = 8000; // keep context under ~2000 tokens

// ── Types ──────────────────────────────────────────────────────────────────

interface QdrantSearchResult {
  id: string;
  score: number;
  payload: {
    text: string;
    source_file: string;
    content_type: string;
    topic: string;
    chunk_index: number;
    total_chunks: number;
    char_count: number;
  };
}

interface RAGContext {
  context: string;
  sources: Array<{
    file: string;
    type: string;
    topic: string;
    score: number;
  }>;
  hasContent: boolean;
}

// ── Embedding ──────────────────────────────────────────────────────────────

async function embedQuery(query: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.warn('[RAG] No OPENAI_API_KEY — skipping RAG retrieval');
    return [];
  }

  try {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: query,
        model: EMBEDDING_MODEL,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[RAG] OpenAI embedding error ${response.status}: ${errorBody}`);
      return [];
    }

    const data = await response.json() as {
      data: Array<{ embedding: number[] }>;
    };
    return data.data[0].embedding;
  } catch (err) {
    console.error('[RAG] Embedding failed:', err);
    return [];
  }
}

// ── Qdrant Search ──────────────────────────────────────────────────────────

async function searchQdrant(
  embedding: number[],
  topK: number = DEFAULT_TOP_K,
  filter?: Record<string, unknown>
): Promise<QdrantSearchResult[]> {
  try {
    const body: Record<string, unknown> = {
      vector: embedding,
      limit: topK,
      with_payload: true,
      score_threshold: SCORE_THRESHOLD,
    };

    if (filter) {
      body.filter = filter;
    }

    const response = await fetch(`${QDRANT_URL}/collections/${COLLECTION_NAME}/points/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[RAG] Qdrant search error ${response.status}: ${errorBody}`);
      return [];
    }

    const data = await response.json() as { result: QdrantSearchResult[] };
    return data.result || [];
  } catch (err) {
    console.error('[RAG] Qdrant search failed:', err);
    return [];
  }
}

// ── Context Formatting ─────────────────────────────────────────────────────

function formatSourceLabel(result: QdrantSearchResult): string {
  const { source_file, content_type } = result.payload;

  // Create a friendly label
  const typeLabels: Record<string, string> = {
    'podcast': '🎙️ Podcast Episode',
    'video': '🎬 YouTube Video',
    'reel': '📱 Reel/TikTok',
    'book': '📖 Book',
    'strategy': '📋 Strategy',
    'draft': '📝 Draft',
    'show-proposal': '📺 Show Proposal',
    'production-log': '📊 Production Log',
    'general': '📄 Content',
  };

  const typeLabel = typeLabels[content_type] || '📄 Content';

  // Extract a readable name from the file path
  const fileName = source_file
    .replace(/^(scripts|content|strategy|podcast-production)\//, '')
    .replace(/\.(txt|md)$/, '')
    .replace(/-/g, ' ')
    .replace(/\//g, ' › ');

  return `[${typeLabel}: ${fileName}]`;
}

function formatContext(results: QdrantSearchResult[]): RAGContext {
  if (results.length === 0) {
    return {
      context: '',
      sources: [],
      hasContent: false,
    };
  }

  let totalChars = 0;
  const contextParts: string[] = [];
  const sources: RAGContext['sources'] = [];

  for (const result of results) {
    const text = result.payload.text;
    if (totalChars + text.length > MAX_CONTEXT_CHARS) {
      // Truncate to fit
      const remaining = MAX_CONTEXT_CHARS - totalChars;
      if (remaining > 200) {
        const label = formatSourceLabel(result);
        contextParts.push(`${label}\n${text.slice(0, remaining)}...`);
        sources.push({
          file: result.payload.source_file,
          type: result.payload.content_type,
          topic: result.payload.topic,
          score: Math.round(result.score * 100) / 100,
        });
      }
      break;
    }

    const label = formatSourceLabel(result);
    contextParts.push(`${label}\n${text}`);
    totalChars += text.length;
    sources.push({
      file: result.payload.source_file,
      type: result.payload.content_type,
      topic: result.payload.topic,
      score: Math.round(result.score * 100) / 100,
    });
  }

  const context = contextParts.join('\n\n---\n\n');

  return {
    context,
    sources,
    hasContent: true,
  };
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Retrieve relevant context from Nigel's content library.
 * Returns formatted context string for inclusion in LLM prompts.
 * 
 * Gracefully returns empty context if RAG is unavailable (no API key,
 * Qdrant down, etc.) — the MCP tools continue to work without RAG.
 */
export async function retrieveContext(
  query: string,
  options?: {
    topK?: number;
    contentType?: string;
    topic?: string;
  }
): Promise<RAGContext> {
  const topK = options?.topK || DEFAULT_TOP_K;

  // Build filter if content type or topic specified
  let filter: Record<string, unknown> | undefined;
  const must: unknown[] = [];

  if (options?.contentType) {
    must.push({
      key: 'content_type',
      match: { value: options.contentType },
    });
  }
  if (options?.topic) {
    must.push({
      key: 'topic',
      match: { value: options.topic },
    });
  }
  if (must.length > 0) {
    filter = { must };
  }

  // Embed the query
  const embedding = await embedQuery(query);
  if (embedding.length === 0) {
    return { context: '', sources: [], hasContent: false };
  }

  // Search Qdrant
  const results = await searchQdrant(embedding, topK, filter);

  // Format and return
  return formatContext(results);
}

/**
 * Build the RAG-augmented system prompt section.
 * Returns the section to inject into the system prompt, or empty string if no content found.
 */
export function buildRAGPromptSection(ragContext: RAGContext): string {
  if (!ragContext.hasContent) return '';

  return `\n\n## Nigel's Own Words (from his podcast episodes, videos, and written content)

${ragContext.context}

---
Use the above as your primary source. Reference specific episodes or content when relevant.
Your answers should sound like they come from someone who has actually created this content, not generic knowledge.
When you draw from the retrieved content above, weave it naturally into your response — don't just quote it verbatim.`;
}

/**
 * Check if RAG is available (Qdrant reachable and collection exists).
 */
export async function checkRAGHealth(): Promise<{
  available: boolean;
  pointCount: number;
  error?: string;
}> {
  try {
    const response = await fetch(`${QDRANT_URL}/collections/${COLLECTION_NAME}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      return { available: false, pointCount: 0, error: `Qdrant returned ${response.status}` };
    }

    const data = await response.json() as {
      result?: { points_count?: number };
    };
    const pointCount = data?.result?.points_count || 0;

    return {
      available: pointCount > 0,
      pointCount,
    };
  } catch (err) {
    return {
      available: false,
      pointCount: 0,
      error: `Qdrant unreachable: ${(err as Error).message}`,
    };
  }
}
