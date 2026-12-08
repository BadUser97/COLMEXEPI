export interface AuthorInput {
  profesion?: string;
  nombre: string;
  apellidos: string;
  email: string;
  institucion: string;
  rol: 'principal' | 'coautor';
  es_ponente: boolean;
  orden?: number;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(input: string): number {
  const plain = stripHtml(input || '');
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

/**
 * Sanitizador estricto del lado servidor para contenido enriquecido de resúmenes.
 * Permite únicamente formato básico (negritas, cursivas para nombres científicos y listas).
 */
export function sanitizeRichTextHtml(html: string): string {
  if (!html) return '';
  let clean = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|svg|form|input|button|textarea|select|meta|link|base)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|svg|form|input|button|meta|link|base|img)[^>]*\/?>/gi, '');

  const allowedTags = new Set(['p', 'div', 'b', 'strong', 'i', 'em', 'ul', 'ol', 'li', 'br']);
  clean = clean.replace(/<\/?([a-zA-Z0-9]+)(?:\s[^>]*)?>/g, (match, tagName: string) => {
    const lower = tagName.toLowerCase();
    if (!allowedTags.has(lower)) {
      if (match.startsWith('</') && ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'article'].includes(lower)) {
        return '<br>';
      }
      return '';
    }
    if (match.startsWith('</')) {
      return `</${lower === 'div' ? 'p' : lower}>`;
    }
    if (lower === 'br') return '<br>';
    return `<${lower === 'div' ? 'p' : lower}>`;
  });

  return clean.trim();
}

export interface AbstractValidationInput {
  titulo: string;
  eje_id?: number | null;
  tema_id?: number | null;
  subtema_id?: number | null;
  palabras_clave?: string[];
  contenido?: string;
  introduccion?: string;
  metodos?: string;
  resultados?: string;
  conclusiones?: string;
  authors?: AuthorInput[];
  autoriza_difusion_posterior?: boolean;
  mode: 'borrador' | 'en_revision';
}

export function validateAbstractPayload(input: AbstractValidationInput): {
  valid: boolean;
  errors: string[];
  titleWordCount: number;
  bodyWordCount: number;
  sanitized: {
    introduccion: string;
    metodos: string;
    resultados: string;
    conclusiones: string;
  };
} {
  const errors: string[] = [];

  const titleWordCount = countWords(input.titulo || '');
  if (!input.titulo || titleWordCount === 0) {
    errors.push('El título de la propuesta es obligatorio.');
  } else if (titleWordCount > 200) {
    errors.push(`El título excede el límite máximo de 200 palabras (actual: ${titleWordCount}).`);
  }

  const primaryBody = input.contenido !== undefined ? input.contenido : input.introduccion || '';
  const sanitized = {
    introduccion: sanitizeRichTextHtml(primaryBody),
    metodos: sanitizeRichTextHtml(input.metodos || ''),
    resultados: sanitizeRichTextHtml(input.resultados || ''),
    conclusiones: sanitizeRichTextHtml(input.conclusiones || '')
  };

  const bodyWordCount =
    countWords(sanitized.introduccion) +
    countWords(sanitized.metodos) +
    countWords(sanitized.resultados) +
    countWords(sanitized.conclusiones);

  if (bodyWordCount > 300) {
    errors.push(`El contenido de la propuesta excede el límite máximo de 300 palabras (actual: ${bodyWordCount}).`);
  }

  if (input.mode === 'en_revision' && bodyWordCount === 0) {
    errors.push('El contenido de la propuesta es obligatorio para enviar a revisión.');
  }

  const authors = Array.isArray(input.authors) ? input.authors : [];
  if (authors.length === 0) {
    errors.push('Debe registrar al menos un autor.');
  } else {
    const ponentes = authors.filter((a) => Boolean(a.es_ponente));
    if (ponentes.length !== 1) {
      errors.push('Debe haber exactamente 1 autor marcado como Persona Ponente (es_ponente = TRUE).');
    }
    for (const [idx, a] of authors.entries()) {
      if (!a.nombre?.trim() || !a.apellidos?.trim() || !a.email?.trim() || !a.institucion?.trim()) {
        errors.push(`El autor #${idx + 1} tiene campos obligatorios incompletos.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    titleWordCount,
    bodyWordCount,
    sanitized
  };
}

export function validateCfdi40(data: {
  rfc: string;
  razon_social: string;
  regimen_fiscal: string;
  codigo_postal: string;
  uso_cfdi: string;
  email_facturacion: string;
}): string[] {
  const errors: string[] = [];
  const rfcClean = (data.rfc || '').trim().toUpperCase();
  if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfcClean)) {
    errors.push('El RFC no cumple con el formato válido del SAT (12 o 13 caracteres).');
  }
  if (!data.razon_social?.trim()) errors.push('La Razón Social es obligatoria.');
  if (!data.regimen_fiscal?.trim()) errors.push('El Régimen Fiscal es obligatorio.');
  if (!/^\d{5}$/.test((data.codigo_postal || '').trim())) {
    errors.push('El Código Postal fiscal debe tener 5 dígitos.');
  }
  if (!data.uso_cfdi?.trim()) errors.push('El Uso de CFDI es obligatorio.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((data.email_facturacion || '').trim())) {
    errors.push('El correo de facturación no es válido.');
  }
  return errors;
}
