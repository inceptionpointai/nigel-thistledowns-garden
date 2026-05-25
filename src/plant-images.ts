/**
 * Plant Image Service — Fetches real plant photos for MCP image responses.
 * 
 * Strategy:
 *  1. Check local cache first
 *  2. Try Perenual API if PERENUAL_API_KEY is set
 *  3. Fall back to Wikipedia/Wikimedia Commons (free, no key needed)
 *  4. Gracefully return null if nothing works — never break the text response
 * 
 * Images are resized to max 800px wide and returned as base64 JPEG.
 */

import sharp from 'sharp';
import { readFile, writeFile, mkdir, access } from 'fs/promises';
import { join } from 'path';
import { createHash } from 'crypto';

const CACHE_DIR = join(process.cwd(), 'data', 'image-cache');
const MAX_WIDTH = 800;

export interface PlantImage {
  data: string; // base64
  mimeType: 'image/jpeg';
}

/**
 * Get a cache key for a plant name (normalized, filesystem-safe).
 */
function cacheKey(plantName: string): string {
  const normalized = plantName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  const hash = createHash('md5').update(normalized).digest('hex').slice(0, 8);
  return `${normalized.slice(0, 50)}-${hash}.jpg`;
}

/**
 * Check if a cached image exists and return it.
 */
async function getCached(plantName: string): Promise<PlantImage | null> {
  try {
    const path = join(CACHE_DIR, cacheKey(plantName));
    await access(path);
    const buffer = await readFile(path);
    const base64 = buffer.toString('base64');
    // Ensure it's under 1MB base64
    if (base64.length <= 1_000_000) {
      console.log(`[PlantImages] Cache hit: ${plantName}`);
      return { data: base64, mimeType: 'image/jpeg' };
    }
  } catch {
    // Not cached
  }
  return null;
}

/**
 * Download an image URL, resize to max 800px wide, save to cache, return base64.
 */
async function downloadAndResize(url: string, plantName: string): Promise<PlantImage | null> {
  try {
    console.log(`[PlantImages] Downloading: ${url}`);
    const response = await fetch(url, {
      headers: { 'User-Agent': 'NigelMCP/1.0 (gardening-bot)' },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn(`[PlantImages] Download failed: ${response.status}`);
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      console.warn(`[PlantImages] Not an image: ${contentType}`);
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);

    // Resize to max 800px wide, convert to JPEG
    const resized = await sharp(inputBuffer)
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();

    const base64 = resized.toString('base64');

    // Check size — must be under 1MB base64
    if (base64.length > 1_000_000) {
      // Try lower quality
      const smaller = await sharp(inputBuffer)
        .resize({ width: 600, withoutEnlargement: true })
        .jpeg({ quality: 60 })
        .toBuffer();
      const smallerBase64 = smaller.toString('base64');
      if (smallerBase64.length > 1_000_000) {
        console.warn(`[PlantImages] Image too large even after aggressive resize`);
        return null;
      }
      // Cache the smaller version
      await cacheImage(plantName, smaller);
      return { data: smallerBase64, mimeType: 'image/jpeg' };
    }

    // Cache it
    await cacheImage(plantName, resized);
    return { data: base64, mimeType: 'image/jpeg' };
  } catch (err) {
    console.warn(`[PlantImages] Download/resize error:`, (err as Error).message);
    return null;
  }
}

/**
 * Save a buffer to the cache directory.
 */
async function cacheImage(plantName: string, buffer: Buffer): Promise<void> {
  try {
    await mkdir(CACHE_DIR, { recursive: true });
    const path = join(CACHE_DIR, cacheKey(plantName));
    await writeFile(path, buffer);
    console.log(`[PlantImages] Cached: ${plantName}`);
  } catch (err) {
    console.warn(`[PlantImages] Cache write failed:`, (err as Error).message);
  }
}

/**
 * Try Perenual API (if API key is set).
 */
async function tryPerenual(plantName: string): Promise<string | null> {
  const apiKey = process.env.PERENUAL_API_KEY;
  if (!apiKey) return null;

  try {
    const encoded = encodeURIComponent(plantName);
    const url = `https://perenual.com/api/v2/species-list?key=${apiKey}&q=${encoded}`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.warn(`[PlantImages] Perenual API error: ${response.status}`);
      return null;
    }

    const data = await response.json() as any;
    if (!data.data || data.data.length === 0) {
      console.log(`[PlantImages] Perenual: no results for "${plantName}"`);
      return null;
    }

    // Find first result with an image
    for (const species of data.data.slice(0, 5)) {
      const imageUrl = species.default_image?.regular_url 
        || species.default_image?.medium_url
        || species.default_image?.original_url;
      if (imageUrl && !imageUrl.includes('upgrade_access')) {
        console.log(`[PlantImages] Perenual found: ${species.common_name} -> ${imageUrl}`);
        return imageUrl;
      }
    }

    return null;
  } catch (err) {
    console.warn(`[PlantImages] Perenual error:`, (err as Error).message);
    return null;
  }
}

/**
 * Try Wikipedia/Wikimedia Commons API (free, no key needed).
 */
async function tryWikipedia(plantName: string): Promise<string | null> {
  try {
    // Try the exact plant name first, then with " plant" appended
    const queries = [plantName, `${plantName} plant`];

    for (const query of queries) {
      const encoded = encodeURIComponent(query);
      const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encoded}&prop=pageimages&format=json&pithumbsize=${MAX_WIDTH}&redirects=1`;

      const response = await fetch(url, {
        headers: { 'User-Agent': 'NigelMCP/1.0 (gardening-bot; https://github.com/nigel-mcp)' },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) continue;

      const data = await response.json() as any;
      const pages = data.query?.pages;
      if (!pages) continue;

      for (const pageId of Object.keys(pages)) {
        if (pageId === '-1') continue;
        const thumbnail = pages[pageId]?.thumbnail?.source;
        if (thumbnail) {
          console.log(`[PlantImages] Wikipedia found for "${query}": ${thumbnail}`);
          return thumbnail;
        }
      }
    }

    return null;
  } catch (err) {
    console.warn(`[PlantImages] Wikipedia error:`, (err as Error).message);
    return null;
  }
}

/**
 * Main entry point: get a plant image by name.
 * Returns base64 image data or null if no image available.
 * 
 * NEVER throws — all errors are caught and logged.
 */
export async function getPlantImage(plantName: string): Promise<PlantImage | null> {
  try {
    // 1. Check cache
    const cached = await getCached(plantName);
    if (cached) return cached;

    // 2. Try Perenual API
    const perenualUrl = await tryPerenual(plantName);
    if (perenualUrl) {
      const image = await downloadAndResize(perenualUrl, plantName);
      if (image) return image;
    }

    // 3. Fall back to Wikipedia
    const wikiUrl = await tryWikipedia(plantName);
    if (wikiUrl) {
      const image = await downloadAndResize(wikiUrl, plantName);
      if (image) return image;
    }

    console.log(`[PlantImages] No image found for "${plantName}"`);
    return null;
  } catch (err) {
    console.error(`[PlantImages] Unexpected error for "${plantName}":`, (err as Error).message);
    return null;
  }
}
