const ALLOWED_TAGS = new Set([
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
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);

const ALLOWED_ATTRIBUTES: Record<string, Set<string>> = {
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  figure: new Set(['class']),
  figcaption: new Set(['class']),
};

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeHttpUrl(rawUrl: string): boolean {
  const decoded = decodeBasicEntities(rawUrl)
    .replace(/[\u0000-\u0020]+/g, '')
    .trim();
  if (!decoded || decoded.startsWith('//')) return false;
  return /^https?:\/\//i.test(decoded);
}

function sanitizeAttributes(tag: string, rawAttrs: string): string {
  const allowed = ALLOWED_ATTRIBUTES[tag];
  if (!allowed || !rawAttrs.trim()) return '';

  const kept: string[] = [];
  const attrRegex = /([a-z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi;
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase();
    if (!allowed.has(attrName) || attrName.startsWith('on')) continue;

    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';
    if (tag === 'img' && attrName === 'src' && !isSafeHttpUrl(rawVal)) {
      continue;
    }
    if ((attrName === 'width' || attrName === 'height') && !/^\d{1,5}(px|%)?$/i.test(rawVal)) {
      continue;
    }

    kept.push(`${attrName}="${escapeAttr(rawVal)}"`);
  }

  return kept.length > 0 ? ` ${kept.join(' ')}` : '';
}

/**
 * Sanitizes chapter HTML content while preserving safe formatting and story images.
 * Zero external dependencies so serverless CJS/ESM loaders never fail.
 */
export function sanitizeChapterHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  // Remove HTML comments and dangerous non-content blocks completely
  const withoutBlocked = dirtyHtml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      ''
    );

  // Allowlist pass across remaining tags
  return withoutBlocked.replace(/<\s*(\/)?\s*([a-z0-9-]+)([^>]*)>/gi, (full, slash, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }

    if (slash) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    const cleanAttrs = sanitizeAttributes(tag, String(rawAttrs ?? ''));
    if (tag === 'img' && !cleanAttrs.includes('src=')) {
      return '';
    }

    return `<${tag}${cleanAttrs}>`;
  });
}

/**
 * Validates that a cover/page/video URL is either an http(s) URL or a safe local asset path.
 */
export function isSafeMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//') || /[\u0000-\u001f]/.test(trimmed)) return false;
  if (trimmed.startsWith('/')) return true;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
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
