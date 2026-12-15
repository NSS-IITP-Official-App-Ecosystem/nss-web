export const EVENT_MEDIA_BUCKET = 'event-media';
export const DEFAULT_MAX_WEBP_KB = 150;
export const DEFAULT_MAX_DIMENSION = 1600;

/**
 * Extracts a Google Drive file ID from common share, open, uc, thumbnail, or googleusercontent URLs.
 * @param {string} url
 * @returns {string|null}
 */
export function extractGoogleDriveFileId(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();

  // https://drive.google.com/file/d/<ID>/view?usp=drive_link
  const filePathMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (filePathMatch?.[1]) return filePathMatch[1];

  // https://drive.google.com/open?id=<ID> | uc?id=<ID> | thumbnail?id=<ID>
  const queryIdMatch = trimmed.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (queryIdMatch?.[1]) return queryIdMatch[1];

  // https://lh3.googleusercontent.com/d/<ID>
  const googleUserContentMatch = trimmed.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  if (googleUserContentMatch?.[1]) return googleUserContentMatch[1];

  return null;
}

/**
 * Normalizes a media URL or repo path.
 * Public Google Drive share links are automatically converted to direct renderable thumbnail URLs.
 * @param {string} url
 * @returns {string}
 */
export function normalizeMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  return `/${trimmed}`;
}

/**
 * Extracts the bucket-relative object path from a Supabase Storage public URL
 * for the `event-media` bucket, or returns `null` for non-bucket URLs.
 * @param {string} url
 * @returns {string|null}
 */
export function extractStoragePathFromPublicUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const marker = `/storage/v1/object/public/${EVENT_MEDIA_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split(/[?#]/)[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

/**
 * Identifies the source category of a media URL.
 * @param {string} url
 * @returns {'drive'|'upload'|'repo'|'external'}
 */
export function detectMediaSource(url) {
  if (!url || typeof url !== 'string') return 'repo';
  const lower = url.trim().toLowerCase();
  if (
    lower.includes('drive.google.com') ||
    lower.includes('googleusercontent.com')
  ) {
    return 'drive';
  }
  if (
    lower.includes('/storage/v1/object/public/event-media') ||
    lower.startsWith('data:image/webp') ||
    lower.startsWith('blob:')
  ) {
    return 'upload';
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return 'external';
  }
  return 'repo';
}

/**
 * Converts text into a safe URL/storage path segment.
 * @param {string} value
 * @param {string} fallback
 * @returns {string}
 */
export function slugifySegment(value, fallback = 'item') {
  if (!value || typeof value !== 'string') return fallback;
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/**
 * Builds the structured Supabase Storage object path matching the repository media layout:
 * events/<session>/<wing_slug>/<event_slug_or_id>/<timestamp>-<name>.webp
 */
export function buildEventMediaPath({
  session = '2026-2027',
  wingSlug = 'general',
  eventSlugOrId = 'event',
  fileName = 'image.webp',
  timestamp = Date.now(),
}) {
  const safeSession = slugifySegment(session, '2026-2027');
  const safeWing = slugifySegment(wingSlug, 'general');
  const safeEvent = slugifySegment(eventSlugOrId, 'event');
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const safeName = slugifySegment(baseName, 'photo');
  return `events/${safeSession}/${safeWing}/${safeEvent}/${timestamp}-${safeName}.webp`;
}

/**
 * Formats byte sizes for human-readable UI badges.
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err || new Error('Failed to decode image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser failed to encode WebP image.'));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses an image File client-side into WebP targeting <= 150 KB.
 * @param {File} file
 * @param {object} options
 */
export async function compressImageToWebP(
  file,
  {
    maxSizeKB = DEFAULT_MAX_WEBP_KB,
    maxWidth = DEFAULT_MAX_DIMENSION,
    initialQuality = 0.85,
  } = {}
) {
  if (typeof window === 'undefined') {
    throw new Error('compressImageToWebP can only run in the browser.');
  }
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  const maxBytes = maxSizeKB * 1024;
  const img = await loadImageElement(file);

  let scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  let bestBlob = null;
  let quality = initialQuality;

  // First pass: step down WebP quality
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    bestBlob = blob;

    if (blob.size <= maxBytes) {
      break;
    }

    if (quality > 0.45) {
      quality = Math.max(0.4, quality - 0.12);
    } else {
      // If still above target size, reduce dimensions further
      scale *= 0.8;
      width = Math.max(320, Math.round(img.width * scale));
      height = Math.max(240, Math.round(img.height * scale));
      quality = 0.65;
    }
  }

  const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'upload';
  const webpFileName = `${slugifySegment(baseName, 'upload')}.webp`;
  const webpFile = new File([bestBlob], webpFileName, { type: 'image/webp' });
  const previewUrl = await blobToDataUrl(bestBlob);

  return {
    blob: bestBlob,
    file: webpFile,
    fileName: webpFileName,
    originalSize: file.size,
    compressedSize: bestBlob.size,
    width,
    height,
    previewUrl,
  };
}

/**
 * Compresses an image to WebP and uploads to Supabase Storage (`event-media` bucket)
 * when `supabaseClient` is supplied, or returns a local preview descriptor in frontend-only mode.
 */
export async function uploadEventMedia({
  file,
  session = '2026-2027',
  wingSlug = 'general',
  eventSlugOrId = 'event',
  supabaseClient = null,
  maxSizeKB = DEFAULT_MAX_WEBP_KB,
}) {
  const compressed = await compressImageToWebP(file, { maxSizeKB });
  const storagePath = buildEventMediaPath({
    session,
    wingSlug,
    eventSlugOrId,
    fileName: compressed.fileName,
  });

  if (supabaseClient?.storage) {
    const { error } = await supabaseClient.storage
      .from(EVENT_MEDIA_BUCKET)
      .upload(storagePath, compressed.file, {
        contentType: 'image/webp',
        upsert: false,
      });

    if (error) {
      throw error;
    }

    const { data: publicData } = supabaseClient.storage
      .from(EVENT_MEDIA_BUCKET)
      .getPublicUrl(storagePath);

    return {
      media_url: publicData.publicUrl,
      storage_path: storagePath,
      originalSize: compressed.originalSize,
      compressedSize: compressed.compressedSize,
      width: compressed.width,
      height: compressed.height,
      isMock: false,
    };
  }

  return {
    media_url: compressed.previewUrl,
    storage_path: storagePath,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    width: compressed.width,
    height: compressed.height,
    isMock: true,
  };
}

/**
 * Deletes an uploaded object from Supabase Storage (`event-media`) when connected.
 */
export async function deleteEventMedia({ storagePath, supabaseClient = null }) {
  if (!storagePath || !supabaseClient?.storage) {
    return { deleted: true, isMock: !supabaseClient };
  }
  const { error } = await supabaseClient.storage
    .from(EVENT_MEDIA_BUCKET)
    .remove([storagePath]);
  if (error) throw error;
  return { deleted: true, isMock: false };
}
