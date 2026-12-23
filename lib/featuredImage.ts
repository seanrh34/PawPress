import { isAllowedImageUrl } from '@/lib/cms/contentSafety';

function isExternalHttpUrl(value: string): boolean {
  if (!isAllowedImageUrl(value)) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isAbsoluteHttpUrl(value: string): boolean {
  return isExternalHttpUrl(value);
}

export function isSiteRelativeImagePath(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//') && isAllowedImageUrl(trimmed);
}

export function isValidFeaturedImageUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  return isAllowedImageUrl(value);
}

export function normalizeFeaturedImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Resolve what to send to the parent editor when the URL input changes.
 * - Empty input -> `null` (image removed / optional)
 * - Unchanged original value -> preserve as-is, never treated as external download
 * - Site-relative path -> preserve as-is, never treated as external download
 * - New absolute http(s) URL -> mark as external so save can download & re-upload
 * - Invalid non-empty text -> propagate raw trimmed string so save validation blocks it
 */
export function resolveFeaturedImageUrlChange(
  nextRaw: string,
  initialValue: string | null | undefined,
): { url: string | null; isExternal: boolean } {
  const trimmed = nextRaw.trim();
  if (!trimmed) {
    return { url: null, isExternal: false };
  }
  const initialTrimmed = initialValue?.trim() || null;
  if (initialTrimmed && trimmed === initialTrimmed) {
    return { url: trimmed, isExternal: false };
  }
  if (isExternalHttpUrl(trimmed)) {
    return { url: trimmed, isExternal: true };
  }
  return { url: trimmed, isExternal: false };
}
