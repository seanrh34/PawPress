import { describe, expect, it } from 'vitest';
import {
  isAbsoluteHttpUrl,
  isSiteRelativeImagePath,
  isValidFeaturedImageUrl,
  normalizeFeaturedImageUrl,
  resolveFeaturedImageUrlChange,
} from '@/lib/featuredImage';

describe('featuredImage helpers', () => {
  it('accepts absolute http(s) URLs', () => {
    expect(isAbsoluteHttpUrl('https://example.com/cat.jpg')).toBe(true);
    expect(isAbsoluteHttpUrl('http://cdn.example.org/a/b.png')).toBe(true);
    expect(isAbsoluteHttpUrl('ftp://example.com/cat.jpg')).toBe(false);
    expect(isAbsoluteHttpUrl('not-a-url')).toBe(false);
  });

  it('accepts site-relative paths and rejects protocol-relative URLs', () => {
    expect(isSiteRelativeImagePath('/images/cover.png')).toBe(true);
    expect(isSiteRelativeImagePath('/34cats_main_light.png')).toBe(true);
    expect(isSiteRelativeImagePath('//evil.example/cat.png')).toBe(false);
    expect(isSiteRelativeImagePath('images/cover.png')).toBe(false);
    expect(isSiteRelativeImagePath('/has space.png')).toBe(false);
  });

  it('validates combined featured image URLs', () => {
    expect(isValidFeaturedImageUrl('https://example.com/photo.webp')).toBe(true);
    expect(isValidFeaturedImageUrl(' /images/local.jpg ')).toBe(true);
    expect(isValidFeaturedImageUrl('')).toBe(false);
    expect(isValidFeaturedImageUrl(null)).toBe(false);
    expect(isValidFeaturedImageUrl('javascript:alert(1)')).toBe(false);
    expect(isValidFeaturedImageUrl('//evil.example/x.png')).toBe(false);
  });

  it('normalizes empty and whitespace values to null', () => {
    expect(normalizeFeaturedImageUrl(null)).toBeNull();
    expect(normalizeFeaturedImageUrl(undefined)).toBeNull();
    expect(normalizeFeaturedImageUrl('   ')).toBeNull();
    expect(normalizeFeaturedImageUrl(' /images/a.png ')).toBe('/images/a.png');
  });

  it('resolves URL changes accurately for PostEditor', () => {
    expect(resolveFeaturedImageUrlChange('', 'https://cdn.example.com/old.png')).toEqual({
      url: null,
      isExternal: false,
    });
    expect(
      resolveFeaturedImageUrlChange(
        'https://cdn.example.com/old.png',
        'https://cdn.example.com/old.png',
      ),
    ).toEqual({
      url: 'https://cdn.example.com/old.png',
      isExternal: false,
    });
    expect(resolveFeaturedImageUrlChange('/images/local.png', null)).toEqual({
      url: '/images/local.png',
      isExternal: false,
    });
    expect(
      resolveFeaturedImageUrlChange(
        'https://other.example.com/new.jpg',
        'https://cdn.example.com/old.png',
      ),
    ).toEqual({
      url: 'https://other.example.com/new.jpg',
      isExternal: true,
    });
    expect(resolveFeaturedImageUrlChange('bad-url', 'https://cdn.example.com/old.png')).toEqual({
      url: 'bad-url',
      isExternal: false,
    });
  });
});
