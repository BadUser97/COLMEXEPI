import PDFDocument from 'pdfkit';
import { stripHtml } from '../utils/validation.js';

export function generateSimplePdfBuffer(title: string, lines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 612, 72).fill('#1F3322');
    doc.fillColor('#B89D67').fontSize(11).text('COLEGIO MEXICANO DE EPIDEMIOLOGÍA A.C. (COLMEXEPI A.C.)', 50, 22);
    doc.fillColor('#FFFFFF').fontSize(9).text('Primer Congreso Mexicano de Epidemiología • 6–9 de abril de 2027 • Utopía Mixiuhca, CDMX', 50, 40);

    doc.moveDown(2.5);
    doc.fillColor('#14213D').fontSize(16).text(title, { underline: false });
    doc.moveTo(50, doc.y + 4).lineTo(562, doc.y + 4).strokeColor('#B89D67').lineWidth(1.5).stroke();
    doc.moveDown(1.2);

    doc.fillColor('#1F2937').fontSize(11);
    for (const line of lines) {
      doc.text(line, { lineGap: 4 });
      doc.moveDown(0.5);
    }

    doc.end();
  });
}

export interface ProgramSessionRow {
  dia: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  tipo: string;
  titulo: string;
  ponentes: string | null;
  sala: string | null;
}

export function generateProgramPdfBuffer(sessions: ProgramSessionRow[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 612, 86).fill('#1F3322');
    doc.fillColor('#B89D67').fontSize(11).text('COLEGIO MEXICANO DE EPIDEMIOLOGÍA A.C. — COLMEXEPI A.C.', 45, 20);
    doc.fillColor('#FFFFFF').fontSize(16).text('Programa Académico Oficial', 45, 38);
    doc.fontSize(10).text('Primer Congreso Mexicano de Epidemiología • 6 al 9 de abril de 2027 • Utopía Mixiuhca, Ciudad de México', 45, 62);

    doc.moveDown(2.8);

    const dayLabels: Record<string, string> = {
      precongreso: 'Pre-congreso — Martes 6 de abril de 2027',
      dia_1: 'Día 1 — Miércoles 7 de abril de 2027',
      dia_2: 'Día 2 — Jueves 8 de abril de 2027',
      dia_3: 'Día 3 — Viernes 9 de abril de 2027'
    };

    for (const diaKey of ['precongreso', 'dia_1', 'dia_2', 'dia_3']) {
      const list = sessions.filter((s) => s.dia === diaKey);
      if (list.length === 0) continue;

      if (doc.y > 670) doc.addPage();
      doc.fillColor('#6B1D14').fontSize(13).text(dayLabels[diaKey] || diaKey);
      doc.moveTo(45, doc.y + 2).lineTo(567, doc.y + 2).strokeColor('#B89D67').lineWidth(1).stroke();
      doc.moveDown(0.7);

      for (const s of list) {
        if (doc.y > 700) doc.addPage();
        doc.fillColor('#14213D').fontSize(10).text(`${s.hora_inicio} – ${s.hora_fin} | [${s.tipo}] ${s.titulo}`);
        doc.fillColor('#374151').fontSize(9).text(`Ponentes: ${s.ponentes || 'Por confirmar'}   •   Sala: ${s.sala || 'Utopía Mixiuhca'}`);
        doc.moveDown(0.6);
      }
      doc.moveDown(0.5);
    }

    doc.end();
  });
}

export function generateAbstractPdfBuffer(abs: {
  folio: string;
  titulo: string;
  eje_nombre?: string;
  tema_nombre?: string;
  subtema_nombre?: string;
  palabras_clave: string[];
  estatus: string;
  modalidad_asignada?: string | null;
  autoriza_difusion_posterior?: boolean;
  introduccion: string;
  metodos: string;
  resultados: string;
  conclusiones: string;
  conteo_palabras: number;
  authors: Array<{
    profesion?: string | null;
    nombre: string;
    apellidos: string;
    institucion: string;
    es_ponente: number | boolean;
  }>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 612, 74).fill('#1F3322');
    doc.fillColor('#B89D67').fontSize(10).text('COLEGIO MEXICANO DE EPIDEMIOLOGÍA A.C. — PRIMER CONGRESO MEXICANO DE EPIDEMIOLOGÍA', 50, 20);
    doc.fillColor('#FFFFFF').fontSize(12).text(`Comprobante de Propuesta • Folio: ${abs.folio}`, 50, 40);

    doc.moveDown(2.6);
    doc.fillColor('#14213D').fontSize(14).text(abs.titulo);
    doc.moveDown(0.5);

    doc.fillColor('#6B1D14').fontSize(10).text(
      `Estatus: ${abs.estatus.toUpperCase()}${abs.modalidad_asignada ? ` | Modalidad: ${abs.modalidad_asignada.toUpperCase()}` : ''} | Palabras contenido: ${abs.conteo_palabras}/300`
    );
    doc.fillColor('#374151').fontSize(9.5).text(
      `Uso posterior al evento: ${abs.autoriza_difusion_posterior ? 'Sí autoriza difusión posterior al evento' : 'No autoriza difusión posterior al evento'}`
    );
    doc.moveDown(0.8);

    const authorLine = abs.authors
      .map((a) => `${a.profesion ? a.profesion + ' ' : ''}${a.nombre} ${a.apellidos} (${a.institucion})${a.es_ponente ? ' [Ponente]' : ''}`)
      .join('; ');
    if (authorLine) {
      doc.fillColor('#14213D').fontSize(10).text('Autor / Ponente:', { continued: false });
      doc.fillColor('#1F2937').fontSize(9.5).text(authorLine);
      doc.moveDown(1);
    }

    const hasLegacySections = Boolean(stripHtml(abs.metodos) || stripHtml(abs.resultados) || stripHtml(abs.conclusiones));
    const sections: [string, string][] = hasLegacySections
      ? [
          ['Introducción y objetivo(s)', stripHtml(abs.introduccion)],
          ['Métodos', stripHtml(abs.metodos)],
          ['Resultados', stripHtml(abs.resultados)],
          ['Conclusiones', stripHtml(abs.conclusiones)]
        ]
      : [['Contenido de la propuesta', stripHtml(abs.introduccion)]];

    for (const [label, body] of sections) {
      if (!body) continue;
      doc.fillColor('#14213D').fontSize(11).text(label);
      doc.fillColor('#1F2937').fontSize(10).text(body, { align: 'justify', lineGap: 2 });
      doc.moveDown(0.7);
    }

    doc.end();
  });
}

export function generatePaymentTicketPdfBuffer(params: {
  folioPago: string;
  controlCode: string;
  titularNombre: string;
  titularEmail: string;
  institucion: string;
  categoria: string;
  tipoPago: string;
  metodoPago: string;
  montoMxn: number;
  referencia?: string | null;
  fechaRegistro: string;
  abstracts?: Array<{ folio: string; titulo: string }>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 612, 86).fill('#1F3322');
    doc.fillColor('#B89D67').fontSize(10).text('COLEGIO MEXICANO DE EPIDEMIOLOGÍA A.C. (COLMEXEPI A.C.)', 45, 20);
    doc.fillColor('#FFFFFF').fontSize(16).text('TICKET OFICIAL DE ACCESO Y PAGO VALIDADO', 45, 38);
    doc.fontSize(9.5).text('Primer Congreso Mexicano de Epidemiología • 6–9 abril 2027 • Utopía Mixiuhca, CDMX', 45, 62);

    doc.moveDown(3);

    const boxY = doc.y;
    doc.roundedRect(45, boxY, 522, 195, 8).strokeColor('#B89D67').lineWidth(1.5).stroke();
    const boxTop = boxY + 16;

    doc.fillColor('#6B1D14').fontSize(12).text(`FOLIO DE PAGO: ${params.folioPago}`, 62, boxTop);
    doc.fillColor('#166534').fontSize(10).text('ESTATUS: PAGO VALIDADO EN CONCILIACIÓN', 330, boxTop + 2);

    doc.moveTo(62, boxTop + 22).lineTo(550, boxTop + 22).strokeColor('#E5E7EB').lineWidth(1).stroke();

    doc.fillColor('#14213D').fontSize(10.5);
    doc.text(`Titular: ${params.titularNombre}`, 62, boxTop + 34);
    doc.text(`Correo electrónico: ${params.titularEmail}`, 62, boxTop + 52);
    doc.text(`Institución: ${params.institucion}`, 62, boxTop + 70);
    doc.text(`Categoría aplicada: ${params.categoria.toUpperCase()}`, 62, boxTop + 88);

    doc.text(
      `Concepto: ${params.tipoPago === 'resumenes' ? 'Pago de Resúmenes Aceptados' : 'Inscripción al Congreso'} (${params.metodoPago === 'spei' ? 'Transferencia SPEI' : 'Pago en Sitio'})`,
      62,
      boxTop + 108
    );
    doc.text(`Monto validado: $${params.montoMxn.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`, 62, boxTop + 126);
    doc.text(`Referencia / Rastreo: ${params.referencia || 'N/A'}   •   Fecha: ${params.fechaRegistro}`, 62, boxTop + 144);
    doc.fillColor('#374151').fontSize(9).text(`Código de control del ticket: ${params.controlCode}`, 62, boxTop + 164);

    doc.y = boxY + 210;

    if (params.abstracts && params.abstracts.length > 0) {
      doc.fillColor('#14213D').fontSize(11).text('Trabajos / Resúmenes cubiertos por este ticket:', 45, doc.y);
      doc.moveDown(0.35);
      for (const abs of params.abstracts) {
        doc.fillColor('#1F2937').fontSize(9.5).text(`• ${abs.folio} — ${abs.titulo}`, { indent: 10 });
      }
      doc.moveDown(0.9);
    }

    doc.fillColor('#374151').fontSize(9.5).text(
      'Presenta este Ticket PDF impreso o digital junto con una identificación oficial en el módulo de registro de Utopía Mixiuhca, Ciudad de México.',
      45,
      doc.y + 8,
      { width: 522, lineGap: 3 }
    );

    doc.end();
  });
}

export function generateMemberCredentialPdfBuffer(params: {
  socioFolio: string;
  nombreCompleto: string;
  email: string;
  institucion: string;
  pais: string;
  vigenciaDesde: string;
  vigenciaHasta: string;
  pagoFolio: string;
  pagoMontoMxn: number;
  fechaEmision: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const cardX = 56;
    const cardY = 70;
    const cardW = 500;
    const cardH = 315;

    doc.roundedRect(cardX, cardY, cardW, cardH, 12).fillAndStroke('#FFFFFF', '#B89D67');
    doc.save();
    doc.roundedRect(cardX, cardY, cardW, 74, 12).clip();
    doc.rect(cardX, cardY, cardW, 74).fill('#1F3322');
    doc.restore();

    doc.fillColor('#B89D67').fontSize(9.5).text('COLEGIO MEXICANO DE EPIDEMIOLOGÍA A.C. (COLMEXEPI A.C.)', cardX + 22, cardY + 18);
    doc.fillColor('#FFFFFF').fontSize(15).text('CREDENCIAL OFICIAL DE SOCIO ACTIVO', cardX + 22, cardY + 36);

    doc.fillColor('#6B1D14').fontSize(12).text(`FOLIO DE SOCIO: ${params.socioFolio}`, cardX + 22, cardY + 92);
    doc.fillColor('#166534').fontSize(9.5).text('MEMBRESÍA ANUAL VIGENTE', cardX + 335, cardY + 94);

    doc.moveTo(cardX + 22, cardY + 114).lineTo(cardX + cardW - 22, cardY + 114).strokeColor('#E5E7EB').lineWidth(1).stroke();

    doc.fillColor('#14213D').fontSize(12).text(params.nombreCompleto.toUpperCase(), cardX + 22, cardY + 126, { width: 456 });
    doc.fillColor('#374151').fontSize(10);
    doc.text(`Institución: ${params.institucion}`, cardX + 22, cardY + 148, { width: 456 });
    doc.text(`Correo: ${params.email}   •   País: ${params.pais}`, cardX + 22, cardY + 166, { width: 456 });

    doc.roundedRect(cardX + 22, cardY + 190, cardW - 44, 58, 6).fill('#F3F4F6');
    doc.fillColor('#1F3322').fontSize(10).text('VIGENCIA ANUAL DEL PAGO DE MEMBRESÍA / INSCRIPCIÓN', cardX + 34, cardY + 200);
    doc.fillColor('#14213D').fontSize(10.5).text(
      `Vigente del ${params.vigenciaDesde} al ${params.vigenciaHasta} (Anual)`,
      cardX + 34,
      cardY + 216
    );
    doc.fillColor('#4B5563').fontSize(9).text(
      `Pago vinculado: ${params.pagoFolio} ($${params.pagoMontoMxn.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN) • Emitida: ${params.fechaEmision}`,
      cardX + 34,
      cardY + 232
    );

    doc.fillColor('#166534').fontSize(9).text(
      'Beneficio exclusivo activo: Exención del 100% en pago de resúmenes científicos aceptados — Congreso COLMEXEPI 2027.',
      cardX + 22,
      cardY + 266,
      { width: cardW - 44 }
    );

    doc.fillColor('#6B7280').fontSize(8.5).text(
      'Documento expedido por el área de Conciliación y Tesorería de COLMEXEPI A.C.',
      cardX + 22,
      cardY + 292
    );

    doc.end();
  });
}
