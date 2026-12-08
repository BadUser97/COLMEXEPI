import { isPostgresMode, isSupabaseDataMode } from '../config.js';
import { initDb } from './database.js';
import { seedDatabase } from './seed.js';
import { createSqlStore } from './sqlStore.js';
import { createSupabaseStore } from './supabaseStore.js';

export interface StoreAuthorInput {
  profesion?: string | null;
  nombre: string;
  apellidos: string;
  email: string;
  institucion: string;
  rol: 'principal' | 'coautor';
  es_ponente: boolean;
}

export interface DataStore {
  backend: 'supabase-api' | 'supabase-postgres' | 'sqlite-local';
  ping(): Promise<void>;

  // Público
  getProgramSessions(): Promise<Array<Record<string, unknown>>>;
  getRadarSessions(): Promise<Array<Record<string, unknown>>>;
  getCatalog(): Promise<{
    ejes: Array<{ id: number; nombre: string }>;
    temas: Array<{ id: number; eje_id: number; nombre: string }>;
    subtemas: Array<{ id: number; tema_id: number; nombre: string }>;
  }>;
  createContactMessage(input: { id: string; nombre: string; email: string; asunto: string; mensaje: string }): Promise<void>;

  // Usuarios & Auth
  findUserByEmail(email: string): Promise<Record<string, unknown> | undefined>;
  findUserById(id: string): Promise<Record<string, unknown> | undefined>;
  createUser(input: {
    id: string;
    email: string;
    password_hash: string;
    nombre: string;
    apellido_paterno: string;
    apellido_materno: string | null;
    edad: number | null;
    sexo: string | null;
    institucion: string;
    hospedaje: string | null;
    pais: string;
    categoria_tarifa: string;
    estatus_validacion: string;
    documento_url: string | null;
  }): Promise<Record<string, unknown>>;
  updateUserProfile(
    userId: string,
    input: {
      nombre: string;
      apellido_paterno: string;
      apellido_materno: string | null;
      edad: number | null;
      sexo: string | null;
      institucion: string;
      hospedaje: string | null;
      pais: string;
      categoria_tarifa: string;
      estatus_validacion: string;
      password_hash: string;
    }
  ): Promise<Record<string, unknown>>;
  updateUserConstancia(userId: string, docUrl: string, categoriaTarifa?: string): Promise<Record<string, unknown>>;

  // Resúmenes Científicos (Congresista)
  loadAbstractWithDetails(abstractId: string): Promise<Record<string, unknown> | null>;
  listUserAbstracts(userId: string): Promise<Array<Record<string, unknown>>>;
  createAbstract(
    input: {
      id: string;
      folio: string;
      user_id: string;
      titulo: string;
      eje_id: number | null;
      tema_id: number | null;
      subtema_id: number | null;
      palabras_clave: string[];
      introduccion: string;
      metodos: string;
      resultados: string;
      conclusiones: string;
      conteo_palabras: number;
      autoriza_difusion_posterior: boolean;
      estatus: string;
    },
    authors: StoreAuthorInput[]
  ): Promise<Record<string, unknown> | null>;
  generateNextAbstractFolio(): Promise<string>;
  getOwnedAbstract(abstractId: string, userId: string): Promise<Record<string, unknown> | undefined>;
  updateAbstract(
    abstractId: string,
    input: {
      titulo: string;
      eje_id: number | null;
      tema_id: number | null;
      subtema_id: number | null;
      palabras_clave: string[];
      introduccion: string;
      metodos: string;
      resultados: string;
      conclusiones: string;
      conteo_palabras: number;
      autoriza_difusion_posterior: boolean;
      estatus: string;
    },
    authors: StoreAuthorInput[]
  ): Promise<Record<string, unknown> | null>;
  deleteAbstract(abstractId: string): Promise<void>;

  // Pagos y Facturación (Congresista)
  listUserPayments(userId: string): Promise<Array<Record<string, unknown>>>;
  getLatestValidatedInscripcionPayment(userId: string): Promise<Record<string, unknown> | null>;
  getInvoiceByPaymentId(paymentId: string): Promise<Record<string, unknown> | null>;
  listPaymentAbstracts(paymentId: string): Promise<Array<Record<string, unknown>>>;
  generateNextPaymentFolio(): Promise<string>;
  getAbstractPaymentCheck(abstractId: string, userId: string): Promise<{ id: string; estatus: string; estatus_pago: string } | undefined>;
  createOfflinePayment(
    input: {
      id: string;
      folio_pago: string;
      user_id: string;
      tipo_pago: string;
      metodo_pago: string;
      monto_mxn: number;
      comprobante_url: string;
      referencia_externa: string | null;
      qr_acceso_token: string;
    },
    abstractIds: string[]
  ): Promise<Record<string, unknown>>;
  getOwnedPayment(paymentId: string, userId: string): Promise<Record<string, unknown> | undefined>;
  upsertInvoice(input: {
    id: string;
    payment_id: string;
    rfc: string;
    razon_social: string;
    regimen_fiscal: string;
    codigo_postal: string;
    uso_cfdi: string;
    email_facturacion: string;
  }): Promise<Record<string, unknown>>;

  // Backoffice Admin / Evaluador / Tesorería
  getDashboardKpis(role: string, userId: string): Promise<{
    totalResumenes: number;
    resumenesPendientes: number;
    resumenesAceptados: number;
    solicitudesPendientes?: number;
    pagosPorConciliar?: number;
    ingresosConfirmados?: number;
    misAsignacionesPendientes: number;
  }>;
  listEvaluators(): Promise<Array<Record<string, unknown>>>;
  listEvaluatorAbstracts(evaluatorId: string): Promise<Array<Record<string, unknown>>>;
  listAdminAbstracts(): Promise<Array<Record<string, unknown>>>;
  getEvaluatorAbstractDetail(abstractId: string, evaluatorId: string): Promise<{
    notFound?: boolean;
    forbidden?: boolean;
    abstract?: Record<string, unknown>;
  }>;
  getAdminAbstractDetail(abstractId: string): Promise<Record<string, unknown> | null>;
  assignEvaluators(abstractId: string, evaluatorIds: string[]): Promise<{ error?: string; status?: number }>;
  saveAbstractReview(params: {
    abstractId: string;
    reviewerId: string;
    role: string;
    scores: [number, number, number, number];
    modalidad: 'oral' | 'cartel';
    observaciones: string | null;
    resolucion?: string;
  }): Promise<{ error?: string; status?: number; abstract?: Record<string, unknown> }>;
  listSolicitudes(): Promise<Array<Record<string, unknown>>>;
  decideSolicitud(
    userId: string,
    estatusValidacion: 'aprobado' | 'rechazado',
    motivoRechazo: string | null
  ): Promise<{
    id: string;
    email: string;
    nombre: string;
    categoria_tarifa: string;
    socio_activated?: boolean;
    waived_abstracts?: number;
  } | null>;
  listAdminPagos(): Promise<Array<Record<string, unknown>>>;
  validatePago(pagoId: string, estatus: 'validado' | 'rechazado'): Promise<Record<string, unknown> | null>;
  issueSocioCredential(userId: string): Promise<{
    error?: string;
    status?: number;
    user?: Record<string, unknown>;
    payment?: Record<string, unknown> | null;
  }>;
  emitFactura(pagoId: string, pdfUrl: string, xmlUrl: string): Promise<Record<string, unknown> | null>;

  // Storage & Emails
  userOwnsConstancia(userId: string, filename: string): Promise<boolean>;
  userOwnsComprobanteOrInvoice(userId: string, filename: string): Promise<boolean>;
  logEmailOutbox(entry: { id: string; recipient_email: string; event_type: string; subject: string; body_text: string; status: string }): Promise<void>;
  listEmailOutbox(limit?: number): Promise<Array<Record<string, unknown>>>;
}

let activeStore: DataStore | null = null;
let initStorePromise: Promise<DataStore> | null = null;

export async function initStore(): Promise<DataStore> {
  if (activeStore) return activeStore;
  if (initStorePromise) return initStorePromise;

  initStorePromise = (async () => {
    if (isSupabaseDataMode()) {
      activeStore = createSupabaseStore();
      await activeStore.ping();
      return activeStore;
    }

    const db = await initDb();
    await seedDatabase(db);
    activeStore = createSqlStore(db, isPostgresMode() ? 'supabase-postgres' : 'sqlite-local');
    return activeStore;
  })();

  return initStorePromise;
}

export function getStore(): DataStore {
  if (!activeStore) {
    throw new Error('DataStore no inicializado. Llama a await initStore() al arrancar.');
  }
  return activeStore;
}
