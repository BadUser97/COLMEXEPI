export type DbDialect = 'postgres' | 'sqlite';

/** Convierte palabras clave tanto desde TEXT[] (Postgres) como JSON string (SQLite). */
export function parseKeywords(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        return [];
      }
    }
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      return trimmed
        .slice(1, -1)
        .split(',')
        .map((s) => s.replace(/^"|"$/g, '').trim())
        .filter(Boolean);
    }
  }
  return [];
}

/** Prepara arreglo de palabras clave para TEXT[] en Postgres o JSON en SQLite. */
export function serializeKeywords(dialect: DbDialect, keywords: string[]): unknown {
  return dialect === 'postgres' ? keywords : JSON.stringify(keywords);
}

/** Convierte booleano a BOOLEAN (Postgres) o INTEGER 1/0 (SQLite). */
export function toDbBool(dialect: DbDialect, value: boolean): unknown {
  return dialect === 'postgres' ? Boolean(value) : value ? 1 : 0;
}

/** Normaliza fecha ISO YYYY-MM-DD desde Date o string. */
export function formatDateStr(val: unknown): string {
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val || '').slice(0, 10);
}

/** Normaliza hora HH:MM desde TIME de Postgres ('09:00:00') o texto SQLite. */
export function formatTimeStr(val: unknown): string {
  return String(val || '').slice(0, 5);
}
