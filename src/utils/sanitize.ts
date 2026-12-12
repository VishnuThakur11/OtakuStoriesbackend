import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'blockquote',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'hr',
  'figure',
  'figcaption',
  'img',
];

/**
 * Sanitizes chapter HTML content while preserving safe formatting and story images.
 */
export function sanitizeChapterHtml(dirtyHtml: string): string {
  return sanitizeHtml(dirtyHtml, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      img: ['src', 'alt', 'title', 'width', 'height'],
      figure: ['class'],
      figcaption: ['class'],
    },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
  });
}

/**
 * Counts plain-text words in sanitized HTML chapter content.
 */
export function countWordsFromHtml(html: string): number {
  const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plainText) return 0;
  return plainText.split(' ').length;
}

/**
 * Converts a novel title into a URL-friendly slug.
 */
export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `story-${Date.now()}`;
}
