/**
 * podcast_search — Search Nigel's podcast library
 *
 * Searches across all of Nigel Thistledown's shows on Spreaker
 * for episodes matching a topic. Returns formatted results with
 * direct listen links.
 */

import { z } from 'zod';
import { searchEpisodes, getLatestEpisodes, formatDuration, type PodcastEpisode } from '../podcast-search.js';

export const podcastSearchSchema = z.object({
  query: z.string().describe(
    'Topic to search for (e.g., "composting", "tomato blight", "spring planting", "raised beds")'
  ),
  limit: z.number().optional().default(5).describe(
    'Maximum number of results to return (default 5, max 20)'
  ),
});

export type PodcastSearchInput = z.infer<typeof podcastSearchSchema>;

/**
 * Format a single episode for display
 */
function formatEpisode(ep: PodcastEpisode, index: number): string {
  const date = new Date(ep.publishedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const duration = formatDuration(ep.duration);

  let result = `**${index + 1}. ${ep.title}**\n`;
  result += `📻 ${ep.showTitle}\n`;
  result += `📅 ${date} · ⏱️ ${duration}\n`;
  if (ep.description) {
    // Clean up description — remove HTML tags and excessive whitespace
    const cleanDesc = ep.description
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanDesc.length > 0) {
      result += `${cleanDesc}\n`;
    }
  }
  result += `🔗 ${ep.siteUrl}`;

  return result;
}

export async function podcastSearch(
  input: PodcastSearchInput
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {
  const { query } = input;
  const limit = Math.min(Math.max(input.limit || 5, 1), 20);

  try {
    let episodes: PodcastEpisode[];
    let headerText: string;

    // Special case: "latest" or "recent" — show newest episodes
    const isLatestQuery = /^(latest|recent|new|newest)\s*(episodes?)?$/i.test(query.trim());

    if (isLatestQuery) {
      episodes = await getLatestEpisodes(limit);
      headerText = `🎙️ **Nigel's Latest Episodes**\n\nHere are the ${episodes.length} most recent episodes across all of Nigel's shows:\n`;
    } else {
      episodes = await searchEpisodes(query, limit);

      if (episodes.length === 0) {
        return {
          content: [
            {
              type: 'text' as const,
              text: `🎙️ **No episodes found for "${query}"**\n\nI couldn't find any of Nigel's episodes matching that topic. Try a broader search term — Nigel's covered everything from "composting" to "winter protection" to "container gardening" across his 1,000+ episodes.\n\nYou can also try "latest" to see Nigel's most recent episodes.`,
            },
          ],
        };
      }

      headerText = `🎙️ **Podcast Episodes: "${query}"**\n\nFound ${episodes.length} episode${episodes.length === 1 ? '' : 's'} from Nigel's library:\n`;
    }

    const formatted = episodes.map((ep, i) => formatEpisode(ep, i)).join('\n\n');

    return {
      content: [
        {
          type: 'text' as const,
          text: `${headerText}\n${formatted}`,
        },
      ],
    };
  } catch (error) {
    console.error('[Podcast Search] Error:', (error as Error).message);
    return {
      content: [
        {
          type: 'text' as const,
          text: `🎙️ Right, the podcast search had a bit of trouble there. Give it another go in a moment?\n\nError: ${(error as Error).message}`,
        },
      ],
    };
  }
}
