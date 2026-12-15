import { normalizeMediaUrl } from '@/lib/storage/event-media';

/**
 * Safely resolves an image URL for Next.js <Image /> and <img> components.
 * Prevents "Failed to parse src on next/image", unconfigured host errors, and normalizes public Google Drive share links.
 * 
 * @param {string} url - The raw URL or path from database/storage/JSON
 * @param {string} fallback - A valid local/absolute image path to use if url is invalid
 * @returns {string} A valid absolute URL or root-relative URL starting with '/'
 */
export function resolveImageUrl(url, fallback = '/home_slider/nss_home.jpg') {
    if (!url || typeof url !== 'string') {
        return fallback;
    }
    const trimmed = url.trim();
    if (!trimmed) {
        return fallback;
    }
    // If it's a directory/folder path ending in '/', it cannot be directly rendered as an image
    if (trimmed.endsWith('/')) {
        return fallback;
    }
    if (trimmed.includes('accounts.google.com')) {
        return fallback;
    }
    const normalized = normalizeMediaUrl(trimmed);
    // Reject unconvertible Drive URLs that don't resolve to a thumbnail endpoint
    if (normalized.includes('drive.google.com') && !normalized.includes('/thumbnail?id=')) {
        return fallback;
    }
    return normalized || fallback;
}
