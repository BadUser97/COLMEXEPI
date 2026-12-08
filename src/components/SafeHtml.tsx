import { useEffect, useRef } from 'react';
import { safeSetHTML } from '../utils/sanitize.ts';

export function SafeHtml({ html, className }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      safeSetHTML(ref.current, html);
    }
  }, [html]);

  return <div ref={ref} className={className} />;
}
