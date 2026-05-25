/**
 * Podcast Search Service — Searches Nigel's Spreaker episodes
 *
 * Queries the Spreaker public API across all Nigel Thistledown shows.
 * No API key required for public read endpoints.
 *
 * Shows:
 *   6888505 — The Garden Path with Nigel Thistledown
 *   6885972 — The Seasonal Gardener with Nigel Thistledown
 *   6991516 — Nigel's Potting Shed
 *   6991515 — The Morning Garden
 */

const SPREAKER_BASE = 'https://api.spreaker.com/v2';

/** All Nigel-related shows on Spreaker */
const NIGEL_SHOW_IDS = [6888505, 6885972, 6991516, 6991515];

export interface PodcastEpisode {
  episodeId: number;
  title: string;
  description: string;
  publishedAt: string;
  duration: number; // milliseconds
  showTitle: string;
  showId: number;
  siteUrl: string;
  playbackUrl: string;
  imageUrl: string;
}

interface SpreakerEpisode {
  episode_id: number;
  title: string;
  description?: string;
  published_at: string;
  duration: number;
  show_id: number;
  site_url: string;
  playback_url: string;
  image_url?: string;
  image_original_url?: string;
  show?: {
    title: string;
  };
}

interface SpreakerResponse {
  response: {
    items: SpreakerEpisode[];
    next_url?: string;
  };
}

/**
 * Fetch episodes from a single show
 */
async function fetchShowEpisodes(
  showId: number,
  limit: number
): Promise<SpreakerEpisode[]> {
  const url = `${SPREAKER_BASE}/shows/${showId}/episodes?limit=${limit}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`[Podcast] Failed to fetch show ${showId}: ${response.status}`);
      return [];
    }

    const data = (await response.json()) as SpreakerResponse;
    return data.response?.items || [];
  } catch (error) {
    console.warn(`[Podcast] Error fetching show ${showId}:`, (error as Error).message);
    return [];
  }
}

/**
 * Search for episodes matching a query across all Nigel shows.
 *
 * Strategy: Fetches recent episodes from each show, then filters
 * locally by matching query terms against title and description.
 * This works better than the global Spreaker search which includes
 * all users' content.
 *
 * @param query - Search term (e.g., "compost", "tomatoes", "spring planting")
 * @param limit - Max results to return (default 5)
 */
export async function searchEpisodes(
  query: string,
  limit: number = 5
): Promise<PodcastEpisode[]> {
  // Fetch a generous number from each show (we'll filter down)
  const fetchLimit = Math.max(50, limit * 10);

  const allEpisodeArrays = await Promise.all(
    NIGEL_SHOW_IDS.map((showId) => fetchShowEpisodes(showId, fetchLimit))
  );

  // Build a show ID → title map from the first results
  const showTitleMap: Record<number, string> = {
    6888505: 'The Garden Path with Nigel Thistledown',
    6885972: 'The Seasonal Gardener with Nigel Thistledown',
    6991516: "Nigel's Potting Shed",
    6991515: 'The Morning Garden',
  };

  const allEpisodes = allEpisodeArrays.flat();

  // Score episodes by relevance to query
  const queryTerms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const scored = allEpisodes.map((ep) => {
    const searchText = `${ep.title} ${ep.description || ''}`.toLowerCase();
    let score = 0;

    for (const term of queryTerms) {
      // Title matches are worth more
      if (ep.title.toLowerCase().includes(term)) {
        score += 3;
      }
      // Description matches
      if ((ep.description || '').toLowerCase().includes(term)) {
        score += 1;
      }
    }

    // Exact phrase match bonus
    if (searchText.includes(query.toLowerCase())) {
      score += 5;
    }

    return { episode: ep, score };
  });

  // Filter to matches and sort by relevance, then recency
  const matches = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Same relevance → most recent first
      return new Date(b.episode.published_at).getTime() - new Date(a.episode.published_at).getTime();
    })
    .slice(0, limit);

  return matches.map(({ episode: ep }) => ({
    episodeId: ep.episode_id,
    title: ep.title,
    description: (ep.description || '').slice(0, 300),
    publishedAt: ep.published_at,
    duration: ep.duration,
    showTitle: ep.show?.title || showTitleMap[ep.show_id] || 'Unknown Show',
    showId: ep.show_id,
    siteUrl: ep.site_url,
    playbackUrl: ep.playback_url,
    imageUrl: ep.image_original_url || ep.image_url || '',
  }));
}

/**
 * Get the latest episodes across all Nigel shows
 */
export async function getLatestEpisodes(limit: number = 5): Promise<PodcastEpisode[]> {
  const showTitleMap: Record<number, string> = {
    6888505: 'The Garden Path with Nigel Thistledown',
    6885972: 'The Seasonal Gardener with Nigel Thistledown',
    6991516: "Nigel's Potting Shed",
    6991515: 'The Morning Garden',
  };

  const allEpisodeArrays = await Promise.all(
    NIGEL_SHOW_IDS.map((showId) => fetchShowEpisodes(showId, limit))
  );

  const allEpisodes = allEpisodeArrays
    .flat()
    .sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime())
    .slice(0, limit);

  return allEpisodes.map((ep) => ({
    episodeId: ep.episode_id,
    title: ep.title,
    description: (ep.description || '').slice(0, 300),
    publishedAt: ep.published_at,
    duration: ep.duration,
    showTitle: ep.show?.title || showTitleMap[ep.show_id] || 'Unknown Show',
    showId: ep.show_id,
    siteUrl: ep.site_url,
    playbackUrl: ep.playback_url,
    imageUrl: ep.image_original_url || ep.image_url || '',
  }));
}

/**
 * Format duration from milliseconds to human-readable
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainMinutes = minutes % 60;
    return `${hours}h ${remainMinutes}m`;
  }
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}
