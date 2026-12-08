import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  serial,
  numeric,
  date,
  time,
  timestamp,
  primaryKey
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  nombre: varchar('nombre', { length: 120 }).notNull(),
  apellidoPaterno: varchar('apellido_paterno', { length: 120 }).notNull(),
  apellidoMaterno: varchar('apellido_materno', { length: 120 }),
  edad: integer('edad'),
  sexo: varchar('sexo', { length: 20 }),
  institucion: varchar('institucion', { length: 255 }).notNull(),
  hospedaje: varchar('hospedaje', { length: 255 }),
  pais: varchar('pais', { length: 100 }).default('México'),
  role: varchar('role', { length: 30 }).notNull().default('asistente'),
  categoriaTarifa: varchar('categoria_tarifa', { length: 40 }).notNull().default('profesional'),
  estatusValidacion: varchar('estatus_validacion', { length: 30 }).notNull().default('pendiente'),
  documentoUrl: text('documento_url'),
  motivoRechazo: text('motivo_rechazo'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow()
});

export const ejesTematicos = pgTable('ejes_tematicos', {
  id: serial('id').primaryKey(),
  nombre: varchar('nombre', { length: 200 }).notNull()
});

export const temas = pgTable('temas', {
  id: serial('id').primaryKey(),
  ejeId: integer('eje_id').references(() => ejesTematicos.id, { onDelete: 'cascade' }),
  nombre: varchar('nombre', { length: 200 }).notNull()
});

export const subtemas = pgTable('subtemas', {
  id: serial('id').primaryKey(),
  temaId: integer('tema_id').references(() => temas.id, { onDelete: 'cascade' }),
  nombre: varchar('nombre', { length: 200 }).notNull()
});

export const abstracts = pgTable('abstracts', {
  id: uuid('id').defaultRandom().primaryKey(),
  folio: varchar('folio', { length: 30 }).notNull().unique(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  titulo: varchar('titulo', { length: 300 }).notNull(),
  ejeId: integer('eje_id').references(() => ejesTematicos.id),
  temaId: integer('tema_id').references(() => temas.id),
  subtemaId: integer('subtema_id').references(() => subtemas.id),
  palabrasClave: text('palabras_clave').array().notNull(),
  introduccion: text('introduccion').notNull(),
  metodos: text('metodos').notNull(),
  resultados: text('resultados').notNull(),
  conclusiones: text('conclusiones').notNull(),
  conteoPalabras: integer('conteo_palabras').notNull(),
  estatus: varchar('estatus', { length: 30 }).notNull().default('borrador'),
  modalidadAsignada: varchar('modalidad_asignada', { length: 30 }),
  comentariosComite: text('comentarios_comite'),
  estatusPago: varchar('estatus_pago', { length: 30 }).notNull().default('no_aplica'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow()
});

export const abstractAuthors = pgTable('abstract_authors', {
  id: uuid('id').defaultRandom().primaryKey(),
  abstractId: uuid('abstract_id').references(() => abstracts.id, { onDelete: 'cascade' }),
  profesion: varchar('profesion', { length: 50 }),
  nombre: varchar('nombre', { length: 120 }).notNull(),
  apellidos: varchar('apellidos', { length: 180 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  institucion: varchar('institucion', { length: 255 }).notNull(),
  rol: varchar('rol', { length: 30 }).notNull().default('coautor'),
  esPonente: boolean('es_ponente').notNull().default(false),
  orden: integer('orden').notNull().default(1)
});

export const abstractReviews = pgTable('abstract_reviews', {
  id: uuid('id').defaultRandom().primaryKey(),
  abstractId: uuid('abstract_id').references(() => abstracts.id, { onDelete: 'cascade' }),
  evaluatorId: uuid('evaluator_id').references(() => users.id),
  scoreRelevancia: integer('score_relevancia'),
  scoreMetodologia: integer('score_metodologia'),
  scoreResultados: integer('score_resultados'),
  scoreConclusiones: integer('score_conclusiones'),
  promedio: numeric('promedio', { precision: 3, scale: 2 }),
  modalidadSugerida: varchar('modalidad_sugerida', { length: 30 }),
  observaciones: text('observaciones'),
  estatusRevision: varchar('estatus_revision', { length: 20 }).default('asignado'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow()
});

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  folioPago: varchar('folio_pago', { length: 40 }).notNull().unique(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  tipoPago: varchar('tipo_pago', { length: 30 }).notNull(),
  metodoPago: varchar('metodo_pago', { length: 30 }).notNull(),
  montoMxn: numeric('monto_mxn', { precision: 10, scale: 2 }).notNull(),
  comprobanteUrl: text('comprobante_url'),
  referenciaExterna: varchar('referencia_externa', { length: 255 }),
  estatus: varchar('estatus', { length: 30 }).notNull().default('por_autorizar'),
  qrAccesoToken: uuid('qr_acceso_token').defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow()
});

export const paymentAbstracts = pgTable(
  'payment_abstracts',
  {
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'cascade' }).notNull(),
    abstractId: uuid('abstract_id').references(() => abstracts.id, { onDelete: 'cascade' }).notNull()
  },
  (t) => [primaryKey({ columns: [t.paymentId, t.abstractId] })]
);

export const billingInvoices = pgTable('billing_invoices', {
  id: uuid('id').defaultRandom().primaryKey(),
  paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'cascade' }).unique(),
  rfc: varchar('rfc', { length: 13 }).notNull(),
  razonSocial: varchar('razon_social', { length: 255 }).notNull(),
  regimenFiscal: varchar('regimen_fiscal', { length: 10 }).notNull(),
  codigoPostal: varchar('codigo_postal', { length: 5 }).notNull(),
  usoCfdi: varchar('uso_cfdi', { length: 10 }).notNull(),
  emailFacturacion: varchar('email_facturacion', { length: 255 }).notNull(),
  facturaPdfUrl: text('factura_pdf_url'),
  facturaXmlUrl: text('factura_xml_url'),
  estatusFactura: varchar('estatus_factura', { length: 20 }).default('solicitada'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow()
});

export const programSessions = pgTable('program_sessions', {
  id: serial('id').primaryKey(),
  dia: varchar('dia', { length: 20 }).notNull(),
  fecha: date('fecha').notNull(),
  horaInicio: time('hora_inicio').notNull(),
  horaFin: time('hora_fin').notNull(),
  tipo: varchar('tipo', { length: 50 }).notNull(),
  titulo: varchar('titulo', { length: 255 }).notNull(),
  ponentes: text('ponentes'),
  sala: varchar('sala', { length: 120 })
});

export const radarSessions = pgTable('radar_sessions', {
  id: serial('id').primaryKey(),
  numeroSesion: integer('numero_sesion').notNull(),
  titulo: varchar('titulo', { length: 255 }).notNull(),
  fecha: date('fecha').notNull(),
  articuloPdfUrl: text('articulo_pdf_url'),
  grabacionUrl: text('grabacion_url')
});
