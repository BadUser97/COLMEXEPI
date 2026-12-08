import DOMPurify from 'dompurify';

const ALLOWED_ELEMENTS = ['p', 'div', 'b', 'strong', 'i', 'em', 'ul', 'ol', 'li', 'br'];
const FORBIDDEN_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'noscript',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'meta',
  'link',
  'base',
  'img'
];
const UNWRAP_ELEMENTS = ['span', 'font', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'article', 'section', 'header', 'footer'];

/**
 * Sanitiza HTML ingresado o pegado en el editor conservando todo el texto
 * dentro de etiquetas benignas (p. ej. <span>, <div>, <h1>, fuentes de Word/Docs)
 * y descartando etiquetas ejecutables o peligrosas.
 */
export function sanitizeHtmlString(html: string): string {
  return DOMPurify.sanitize(html || '', {
    ALLOWED_TAGS: [...ALLOWED_ELEMENTS, '#text'],
    FORBID_TAGS: FORBIDDEN_TAGS,
    ALLOWED_ATTR: [],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: true
  });
}

/**
 * Inserta HTML de usuario de forma segura siguiendo la guía Sanitizer API de Modern Web Guidance.
 * Utiliza Element.prototype.setHTML si está disponible (desempaquetando wrapper tags sin borrar texto)
 * y DOMPurify como respaldo.
 */
export function safeSetHTML(el: HTMLElement, html: string): void {
  const input = sanitizeHtmlString(html || '');
  const proto = Element.prototype as unknown as Record<string, unknown>;
  if ('setHTML' in proto && typeof proto.setHTML === 'function') {
    try {
      (el as unknown as { setHTML: (h: string, opts: unknown) => void }).setHTML(input, {
        sanitizer: {
          elements: ALLOWED_ELEMENTS,
          attributes: [],
          replaceWithChildrenElements: UNWRAP_ELEMENTS
        }
      });
      return;
    } catch {
      // Respaldo con DOMPurify si la configuración experimental difiere en algún navegador
    }
  }
  el.innerHTML = input;
}

export function countWordsClient(htmlOrText: string): number {
  const withSpaces = (htmlOrText || '')
    .replace(/<(?:br|\/?(?:p|div|li|h[1-6]|blockquote))[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!withSpaces) return 0;
  return withSpaces.split(/\s+/).filter(Boolean).length;
}
