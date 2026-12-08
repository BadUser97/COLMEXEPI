import crypto from 'node:crypto';
import type { DataStore, StoreAuthorInput } from './store.js';
import { getSupabaseAdmin } from '../services/supabaseClient.js';
import { formatDateStr, formatTimeStr, parseKeywords } from '../utils/dbHelpers.js';

function assertSb() {
  const sb = getSupabaseAdmin();
  if (!sb) {
    throw new Error('Supabase Admin client no disponible. Verifica SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
  }
  return sb;
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function flattenAbstractRow(row: Record<string, unknown>): Record<string, unknown> {
  const eje = row.ejes_tematicos as { nombre?: string } | null | undefined;
  const tema = row.temas as { nombre?: string } | null | undefined;
  const subtema = row.subtemas as { nombre?: string } | null | undefined;
  const copy = { ...row };
  delete copy.ejes_tematicos;
  delete copy.temas;
  delete copy.subtemas;
  return {
    ...copy,
    eje_nombre: eje?.nombre ?? null,
    tema_nombre: tema?.nombre ?? null,
    subtema_nombre: subtema?.nombre ?? null,
    palabras_clave: parseKeywords(row.palabras_clave),
    autoriza_difusion_posterior: Boolean(row.autoriza_difusion_posterior)
  };
}

export function createSupabaseStore(): DataStore {
  return {
    backend: 'supabase-api',

    async ping(): Promise<void> {
      const sb = assertSb();
      const { error } = await sb.from('program_sessions').select('id', { count: 'exact', head: true });
      throwIfError(error);
    },

    async getProgramSessions() {
      const sb = assertSb();
      const { data, error } = await sb
        .from('program_sessions')
        .select('id, dia, fecha, hora_inicio, hora_fin, tipo, titulo, ponentes, sala')
        .order('fecha', { ascending: true })
        .order('hora_inicio', { ascending: true });
      throwIfError(error);
      return (data || []).map((r) => ({
        ...r,
        fecha: formatDateStr(r.fecha),
        hora_inicio: formatTimeStr(r.hora_inicio),
        hora_fin: formatTimeStr(r.hora_fin)
      }));
    },

    async getRadarSessions() {
      const sb = assertSb();
      const { data, error } = await sb
        .from('radar_sessions')
        .select('id, numero_sesion, titulo, fecha, articulo_pdf_url, grabacion_url')
        .order('numero_sesion', { ascending: false });
      throwIfError(error);
      return (data || []).map((r) => ({
        ...r,
        fecha: formatDateStr(r.fecha)
      }));
    },

    async getCatalog() {
      const sb = assertSb();
      const [ejesRes, temasRes, subtemasRes] = await Promise.all([
        sb.from('ejes_tematicos').select('id, nombre').order('id', { ascending: true }),
        sb.from('temas').select('id, eje_id, nombre').order('id', { ascending: true }),
        sb.from('subtemas').select('id, tema_id, nombre').order('id', { ascending: true })
      ]);
      throwIfError(ejesRes.error);
      throwIfError(temasRes.error);
      throwIfError(subtemasRes.error);
      return {
        ejes: (ejesRes.data || []) as Array<{ id: number; nombre: string }>,
        temas: (temasRes.data || []) as Array<{ id: number; eje_id: number; nombre: string }>,
        subtemas: (subtemasRes.data || []) as Array<{ id: number; tema_id: number; nombre: string }>
      };
    },

    async createContactMessage(input) {
      const sb = assertSb();
      const { error } = await sb.from('contact_messages').insert(input);
      throwIfError(error);
    },

    async findUserByEmail(email) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('users')
        .select('*')
        .eq('email', email.trim().toLowerCase())
        .maybeSingle();
      throwIfError(error);
      return data ?? undefined;
    },

    async findUserById(id) {
      const sb = assertSb();
      const { data, error } = await sb.from('users').select('*').eq('id', id).maybeSingle();
      throwIfError(error);
      return data ?? undefined;
    },

    async createUser(input) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('users')
        .insert({
          ...input,
          email: input.email.trim().toLowerCase(),
          role: 'asistente'
        })
        .select('*')
        .single();
      throwIfError(error);
      return data;
    },

    async updateUserProfile(userId, input) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('users')
        .update({
          ...input,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId)
        .select('*')
        .single();
      throwIfError(error);
      return data;
    },

    async updateUserConstancia(userId, docUrl, categoriaTarifa) {
      const sb = assertSb();
      const payload: Record<string, unknown> = {
        documento_url: docUrl,
        estatus_validacion: 'pendiente',
        motivo_rechazo: null,
        updated_at: new Date().toISOString()
      };
      if (categoriaTarifa) {
        payload.categoria_tarifa = categoriaTarifa;
      }
      const { data, error } = await sb.from('users').update(payload).eq('id', userId).select('*').single();
      throwIfError(error);
      return data;
    },

    async loadAbstractWithDetails(abstractId) {
      const sb = assertSb();
      const { data: abs, error } = await sb
        .from('abstracts')
        .select('*, ejes_tematicos(nombre), temas(nombre), subtemas(nombre)')
        .eq('id', abstractId)
        .maybeSingle();
      throwIfError(error);
      if (!abs) return null;

      const { data: authors, error: authErr } = await sb
        .from('abstract_authors')
        .select('*')
        .eq('abstract_id', abstractId)
        .order('orden', { ascending: true });
      throwIfError(authErr);

      return {
        ...flattenAbstractRow(abs),
        authors: (authors || []).map((a) => ({ ...a, es_ponente: Boolean(a.es_ponente) }))
      };
    },

    async listUserAbstracts(userId) {
      const sb = assertSb();
      const { data: rows, error } = await sb
        .from('abstracts')
        .select('*, ejes_tematicos(nombre), temas(nombre), subtemas(nombre)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      throwIfError(error);
      if (!rows || rows.length === 0) return [];

      const ids = rows.map((r) => String(r.id));
      const { data: authors, error: authErr } = await sb
        .from('abstract_authors')
        .select('*')
        .in('abstract_id', ids)
        .order('orden', { ascending: true });
      throwIfError(authErr);

      return rows.map((r) => ({
        ...flattenAbstractRow(r),
        authors: (authors || [])
          .filter((a) => a.abstract_id === r.id)
          .map((a) => ({ ...a, es_ponente: Boolean(a.es_ponente) }))
      }));
    },

    async generateNextAbstractFolio() {
      const sb = assertSb();
      const { count, error } = await sb.from('abstracts').select('id', { count: 'exact', head: true });
      throwIfError(error);
      let num = (count || 0) + 1;
      while (true) {
        const candidate = `COLMEXEPI-2027-${String(num).padStart(3, '0')}`;
        const { data: exists } = await sb.from('abstracts').select('id').eq('folio', candidate).maybeSingle();
        if (!exists) return candidate;
        num += 1;
      }
    },

    async createAbstract(input, authors: StoreAuthorInput[]) {
      const sb = assertSb();
      const { error } = await sb.from('abstracts').insert({
        ...input,
        estatus_pago: 'no_aplica'
      });
      throwIfError(error);

      if (authors.length > 0) {
        const rows = authors.map((a, idx) => ({
          id: crypto.randomUUID(),
          abstract_id: input.id,
          profesion: a.profesion?.trim() || null,
          nombre: a.nombre.trim(),
          apellidos: a.apellidos.trim(),
          email: a.email.trim(),
          institucion: a.institucion.trim(),
          rol: a.rol === 'principal' ? 'principal' : 'coautor',
          es_ponente: Boolean(a.es_ponente),
          orden: idx + 1
        }));
        const { error: authErr } = await sb.from('abstract_authors').insert(rows);
        throwIfError(authErr);
      }

      if (input.estatus === 'en_revision') {
        const { data: evaluators } = await sb
          .from('users')
          .select('id')
          .eq('role', 'evaluador')
          .order('email', { ascending: true })
          .limit(2);
        if (evaluators && evaluators.length > 0) {
          await sb.from('abstract_reviews').insert(
            evaluators.map((ev) => ({
              id: crypto.randomUUID(),
              abstract_id: input.id,
              evaluator_id: ev.id,
              estatus_revision: 'asignado'
            }))
          );
        }
      }

      return this.loadAbstractWithDetails(input.id);
    },

    async getOwnedAbstract(abstractId, userId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('abstracts')
        .select('*')
        .eq('id', abstractId)
        .eq('user_id', userId)
        .maybeSingle();
      throwIfError(error);
      return data ?? undefined;
    },

    async updateAbstract(abstractId, input, authors) {
      const sb = assertSb();
      const { error } = await sb
        .from('abstracts')
        .update({
          ...input,
          updated_at: new Date().toISOString()
        })
        .eq('id', abstractId);
      throwIfError(error);

      const { error: delErr } = await sb.from('abstract_authors').delete().eq('abstract_id', abstractId);
      throwIfError(delErr);

      if (authors.length > 0) {
        const rows = authors.map((a, idx) => ({
          id: crypto.randomUUID(),
          abstract_id: abstractId,
          profesion: a.profesion?.trim() || null,
          nombre: a.nombre.trim(),
          apellidos: a.apellidos.trim(),
          email: a.email.trim(),
          institucion: a.institucion.trim(),
          rol: a.rol === 'principal' ? 'principal' : 'coautor',
          es_ponente: Boolean(a.es_ponente),
          orden: idx + 1
        }));
        const { error: insErr } = await sb.from('abstract_authors').insert(rows);
        throwIfError(insErr);
      }

      if (input.estatus === 'en_revision') {
        const { count } = await sb
          .from('abstract_reviews')
          .select('id', { count: 'exact', head: true })
          .eq('abstract_id', abstractId);
        if ((count || 0) === 0) {
          const { data: evaluators } = await sb
            .from('users')
            .select('id')
            .eq('role', 'evaluador')
            .order('email', { ascending: true })
            .limit(2);
          if (evaluators && evaluators.length > 0) {
            await sb.from('abstract_reviews').insert(
              evaluators.map((ev) => ({
                id: crypto.randomUUID(),
                abstract_id: abstractId,
                evaluator_id: ev.id,
                estatus_revision: 'asignado'
              }))
            );
          }
        }
      }

      return this.loadAbstractWithDetails(abstractId);
    },

    async deleteAbstract(abstractId) {
      const sb = assertSb();
      const { error } = await sb.from('abstracts').delete().eq('id', abstractId);
      throwIfError(error);
    },

    async listUserPayments(userId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('payments')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      throwIfError(error);
      return (data || []).map((p) => ({ ...p, monto_mxn: Number(p.monto_mxn || 0) }));
    },

    async getLatestValidatedInscripcionPayment(userId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('payments')
        .select('*')
        .eq('user_id', userId)
        .eq('tipo_pago', 'inscripcion')
        .eq('estatus', 'validado')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      throwIfError(error);
      return data ? { ...data, monto_mxn: Number(data.monto_mxn || 0) } : null;
    },

    async getInvoiceByPaymentId(paymentId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('billing_invoices')
        .select('*')
        .eq('payment_id', paymentId)
        .maybeSingle();
      throwIfError(error);
      return data ?? null;
    },

    async listPaymentAbstracts(paymentId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('payment_abstracts')
        .select('abstracts(id, folio, titulo)')
        .eq('payment_id', paymentId);
      throwIfError(error);
      return (data || [])
        .map((row) => row.abstracts as unknown as Record<string, unknown> | null)
        .filter((item): item is Record<string, unknown> => Boolean(item));
    },

    async generateNextPaymentFolio() {
      const sb = assertSb();
      const { count, error } = await sb.from('payments').select('id', { count: 'exact', head: true });
      throwIfError(error);
      let n = (count || 0) + 1;
      while (true) {
        const candidate = `PAG-2027-${String(n).padStart(4, '0')}`;
        const { data: exists } = await sb.from('payments').select('id').eq('folio_pago', candidate).maybeSingle();
        if (!exists) return candidate;
        n += 1;
      }
    },

    async getAbstractPaymentCheck(abstractId, userId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('abstracts')
        .select('id, estatus, estatus_pago')
        .eq('id', abstractId)
        .eq('user_id', userId)
        .maybeSingle();
      throwIfError(error);
      return (data as { id: string; estatus: string; estatus_pago: string } | null) ?? undefined;
    },

    async createOfflinePayment(input, abstractIds) {
      const sb = assertSb();
      const { data: created, error } = await sb
        .from('payments')
        .insert({
          ...input,
          estatus: 'por_autorizar'
        })
        .select('*')
        .single();
      throwIfError(error);

      if (input.tipo_pago === 'resumenes' && abstractIds.length > 0) {
        const links = abstractIds.map((absId) => ({ payment_id: input.id, abstract_id: absId }));
        const { error: linkErr } = await sb.from('payment_abstracts').insert(links);
        throwIfError(linkErr);

        const { error: absErr } = await sb
          .from('abstracts')
          .update({ estatus_pago: 'en_validacion', updated_at: new Date().toISOString() })
          .in('id', abstractIds);
        throwIfError(absErr);
      }

      return created;
    },

    async getOwnedPayment(paymentId, userId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('payments')
        .select('*')
        .eq('id', paymentId)
        .eq('user_id', userId)
        .maybeSingle();
      throwIfError(error);
      return data ?? undefined;
    },

    async upsertInvoice(input) {
      const sb = assertSb();
      const existing = await this.getInvoiceByPaymentId(input.payment_id);
      if (existing) {
        const { data, error } = await sb
          .from('billing_invoices')
          .update({
            rfc: input.rfc,
            razon_social: input.razon_social,
            regimen_fiscal: input.regimen_fiscal,
            codigo_postal: input.codigo_postal,
            uso_cfdi: input.uso_cfdi,
            email_facturacion: input.email_facturacion
          })
          .eq('id', String(existing.id))
          .select('*')
          .single();
        throwIfError(error);
        return data;
      }

      const { data, error } = await sb
        .from('billing_invoices')
        .insert({
          ...input,
          estatus_factura: 'solicitada'
        })
        .select('*')
        .single();
      throwIfError(error);
      return data;
    },

    async getDashboardKpis(role, userId) {
      const sb = assertSb();
      if (role === 'evaluador') {
        const [tot, pend, acep, asign] = await Promise.all([
          sb.from('abstracts').select('id', { count: 'exact', head: true }),
          sb.from('abstracts').select('id', { count: 'exact', head: true }).eq('estatus', 'en_revision'),
          sb.from('abstracts').select('id', { count: 'exact', head: true }).eq('estatus', 'aceptado'),
          sb
            .from('abstract_reviews')
            .select('id', { count: 'exact', head: true })
            .eq('evaluator_id', userId)
            .eq('estatus_revision', 'asignado')
        ]);

        return {
          totalResumenes: tot.count || 0,
          resumenesPendientes: pend.count || 0,
          resumenesAceptados: acep.count || 0,
          misAsignacionesPendientes: asign.count || 0
        };
      }

      const [tot, pend, acep, sol, pagPend, pagVal] = await Promise.all([
        sb.from('abstracts').select('id', { count: 'exact', head: true }),
        sb.from('abstracts').select('id', { count: 'exact', head: true }).eq('estatus', 'en_revision'),
        sb.from('abstracts').select('id', { count: 'exact', head: true }).eq('estatus', 'aceptado'),
        sb.from('users').select('id', { count: 'exact', head: true }).eq('estatus_validacion', 'pendiente'),
        sb.from('payments').select('id', { count: 'exact', head: true }).eq('estatus', 'por_autorizar'),
        sb.from('payments').select('monto_mxn').eq('estatus', 'validado')
      ]);

      const ingresosConfirmados = (pagVal.data || []).reduce((acc, row) => acc + Number(row.monto_mxn || 0), 0);
      return {
        totalResumenes: tot.count || 0,
        resumenesPendientes: pend.count || 0,
        resumenesAceptados: acep.count || 0,
        solicitudesPendientes: sol.count || 0,
        pagosPorConciliar: pagPend.count || 0,
        ingresosConfirmados,
        misAsignacionesPendientes: 0
      };
    },

    async listEvaluators() {
      const sb = assertSb();
      const { data, error } = await sb
        .from('users')
        .select('id, nombre, apellido_paterno, institucion, email')
        .in('role', ['evaluador', 'super_admin'])
        .order('nombre', { ascending: true });
      throwIfError(error);
      return data || [];
    },

    async listEvaluatorAbstracts(evaluatorId) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('abstract_reviews')
        .select(
          `id, estatus_revision, promedio, modalidad_sugerida,
           abstracts!inner(
             id, folio, titulo, eje_id, tema_id, subtema_id, palabras_clave,
             conteo_palabras, estatus, modalidad_asignada, created_at,
             ejes_tematicos(nombre), temas(nombre), subtemas(nombre)
           )`
        )
        .eq('evaluator_id', evaluatorId);
      throwIfError(error);

      return (data || [])
        .map((row): Record<string, unknown> => {
          const abs = row.abstracts as unknown as Record<string, unknown>;
          const flat = flattenAbstractRow(abs);
          return {
            ...flat,
            review_id: row.id,
            estatus_revision: row.estatus_revision,
            promedio: row.promedio !== null && row.promedio !== undefined ? Number(row.promedio) : null,
            modalidad_sugerida: row.modalidad_sugerida
          };
        })
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    },

    async listAdminAbstracts() {
      const sb = assertSb();
      const { data: rows, error } = await sb
        .from('abstracts')
        .select('*, ejes_tematicos(nombre), temas(nombre), subtemas(nombre), users(nombre, apellido_paterno, email)')
        .order('created_at', { ascending: false });
      throwIfError(error);

      const { data: reviews, error: revErr } = await sb
        .from('abstract_reviews')
        .select('*, users:evaluator_id(nombre, apellido_paterno)');
      throwIfError(revErr);

      return (rows || []).map((r) => {
        const userObj = r.users as { nombre?: string; apellido_paterno?: string; email?: string } | null | undefined;
        const flat = flattenAbstractRow(r);
        delete flat.users;
        const absReviews = (reviews || [])
          .filter((rev) => rev.abstract_id === r.id)
          .map((rev) => {
            const evUser = rev.users as { nombre?: string; apellido_paterno?: string } | null | undefined;
            const revCopy = { ...rev };
            delete revCopy.users;
            return {
              ...revCopy,
              promedio: rev.promedio !== null && rev.promedio !== undefined ? Number(rev.promedio) : null,
              evaluator_name: evUser ? `${evUser.nombre || ''} ${evUser.apellido_paterno || ''}`.trim() : ''
            };
          });
        return {
          ...flat,
          autor_usuario: userObj ? `${userObj.nombre || ''} ${userObj.apellido_paterno || ''}`.trim() : '',
          autor_email: userObj?.email ?? null,
          reviews: absReviews
        };
      });
    },

    async getEvaluatorAbstractDetail(abstractId, evaluatorId) {
      const sb = assertSb();
      // Doble ciego estricto: seleccionamos explícitamente solo campos anónimos (sin user_id ni abstract_authors)
      const { data: abs, error } = await sb
        .from('abstracts')
        .select(
          `id, folio, titulo, eje_id, tema_id, subtema_id, palabras_clave,
           introduccion, metodos, resultados, conclusiones, conteo_palabras,
           autoriza_difusion_posterior, estatus, modalidad_asignada, created_at,
           ejes_tematicos(nombre), temas(nombre), subtemas(nombre)`
        )
        .eq('id', abstractId)
        .maybeSingle();
      throwIfError(error);
      if (!abs) return { notFound: true };

      const { data: assignment, error: revErr } = await sb
        .from('abstract_reviews')
        .select('*')
        .eq('abstract_id', abstractId)
        .eq('evaluator_id', evaluatorId)
        .maybeSingle();
      throwIfError(revErr);
      if (!assignment) return { forbidden: true };

      const flat = flattenAbstractRow(abs);
      return {
        abstract: {
          ...flat,
          myReview: {
            ...assignment,
            promedio:
              assignment.promedio !== null && assignment.promedio !== undefined ? Number(assignment.promedio) : null
          }
        }
      };
    },

    async getAdminAbstractDetail(abstractId) {
      const sb = assertSb();
      const { data: abs, error } = await sb
        .from('abstracts')
        .select('*, ejes_tematicos(nombre), temas(nombre), subtemas(nombre)')
        .eq('id', abstractId)
        .maybeSingle();
      throwIfError(error);
      if (!abs) return null;

      const [authRes, revRes] = await Promise.all([
        sb.from('abstract_authors').select('*').eq('abstract_id', abstractId).order('orden', { ascending: true }),
        sb.from('abstract_reviews').select('*, users:evaluator_id(nombre, apellido_paterno)').eq('abstract_id', abstractId)
      ]);
      throwIfError(authRes.error);
      throwIfError(revRes.error);

      const reviews = (revRes.data || []).map((rev) => {
        const evUser = rev.users as { nombre?: string; apellido_paterno?: string } | null | undefined;
        const copy = { ...rev };
        delete copy.users;
        return {
          ...copy,
          promedio: rev.promedio !== null && rev.promedio !== undefined ? Number(rev.promedio) : null,
          evaluator_name: evUser ? `${evUser.nombre || ''} ${evUser.apellido_paterno || ''}`.trim() : ''
        };
      });

      return {
        ...flattenAbstractRow(abs),
        abstract_authors: authRes.data || [],
        reviews
      };
    },

    async assignEvaluators(abstractId, evaluatorIds) {
      const sb = assertSb();
      const { data: abs } = await sb.from('abstracts').select('id').eq('id', abstractId).maybeSingle();
      if (!abs) return { status: 404, error: 'Resumen no encontrado.' };

      for (const evId of evaluatorIds) {
        const { data: existing } = await sb
          .from('abstract_reviews')
          .select('id')
          .eq('abstract_id', abstractId)
          .eq('evaluator_id', evId)
          .maybeSingle();
        if (!existing) {
          const { count } = await sb
            .from('abstract_reviews')
            .select('id', { count: 'exact', head: true })
            .eq('abstract_id', abstractId);
          if ((count || 0) >= 2) {
            return { status: 400, error: 'Este resumen ya tiene el máximo de 2 revisores asignados.' };
          }
          const { error } = await sb.from('abstract_reviews').insert({
            id: crypto.randomUUID(),
            abstract_id: abstractId,
            evaluator_id: evId,
            estatus_revision: 'asignado'
          });
          throwIfError(error);
        }
      }
      return {};
    },

    async saveAbstractReview({ abstractId, reviewerId, role, scores, modalidad, observaciones, resolucion }) {
      const sb = assertSb();
      const { data: abs, error: absErr } = await sb.from('abstracts').select('*').eq('id', abstractId).maybeSingle();
      throwIfError(absErr);
      if (!abs) return { status: 404, error: 'Resumen no encontrado.' };

      const reviewFields = {
        score_relevancia: scores[0],
        score_metodologia: scores[1],
        score_resultados: scores[2],
        score_conclusiones: scores[3],
        modalidad_sugerida: modalidad,
        observaciones: observaciones || null,
        estatus_revision: 'completado'
      };

      const { data: existing } = await sb
        .from('abstract_reviews')
        .select('id')
        .eq('abstract_id', abstractId)
        .eq('evaluator_id', reviewerId)
        .maybeSingle();

      if (role === 'evaluador' && !existing) {
        return { status: 403, error: 'No estás asignado como evaluador de este resumen.' };
      }

      if (existing) {
        const { error } = await sb.from('abstract_reviews').update(reviewFields).eq('id', existing.id);
        throwIfError(error);
      } else {
        const { error } = await sb.from('abstract_reviews').insert({
          id: crypto.randomUUID(),
          abstract_id: abstractId,
          evaluator_id: reviewerId,
          ...reviewFields
        });
        throwIfError(error);
      }

      if (resolucion && ['aceptado', 'correcciones', 'rechazado'].includes(resolucion)) {
        let nextEstatusPago = 'no_aplica';
        if (resolucion === 'aceptado') {
          const { data: owner } = await sb
            .from('users')
            .select('categoria_tarifa, estatus_validacion')
            .eq('id', String(abs.user_id))
            .maybeSingle();
          const inscr = owner?.categoria_tarifa === 'socio_activo' && owner?.estatus_validacion === 'aprobado'
            ? await this.getLatestValidatedInscripcionPayment(String(abs.user_id))
            : null;
          nextEstatusPago = inscr ? 'exento_socio' : 'pendiente_pago';
        }
        const nextModalidad = resolucion === 'aceptado' ? modalidad : null;
        const { error: updErr } = await sb
          .from('abstracts')
          .update({
            estatus: resolucion,
            modalidad_asignada: nextModalidad,
            comentarios_comite: observaciones || null,
            estatus_pago: nextEstatusPago,
            updated_at: new Date().toISOString()
          })
          .eq('id', abstractId);
        throwIfError(updErr);
      }

      return { abstract: abs };
    },

    async listSolicitudes() {
      const sb = assertSb();
      const [usersRes, payRes] = await Promise.all([
        sb
          .from('users')
          .select(
            'id, email, nombre, apellido_paterno, apellido_materno, institucion, pais, role, categoria_tarifa, estatus_validacion, documento_url, motivo_rechazo, socio_folio, socio_vigencia_desde, socio_vigencia_hasta, credencial_socio_emitida_at, created_at'
          )
          .eq('role', 'asistente')
          .order('created_at', { ascending: false }),
        sb.from('payments').select('user_id').eq('tipo_pago', 'inscripcion').eq('estatus', 'validado')
      ]);
      throwIfError(usersRes.error);
      throwIfError(payRes.error);

      const paidUserIds = new Set((payRes.data || []).map((p) => String(p.user_id)));
      const rank = (st: string) => (st === 'pendiente' ? 0 : st === 'rechazado' ? 1 : 2);
      return (usersRes.data || [])
        .map((u) => ({ ...u, has_inscripcion_validada: paidUserIds.has(String(u.id)) }))
        .sort((a, b) => rank(String(a.estatus_validacion)) - rank(String(b.estatus_validacion)));
    },

    async decideSolicitud(userId, estatusValidacion, motivoRechazo) {
      const sb = assertSb();
      const { data: target, error } = await sb
        .from('users')
        .select('id, email, nombre, categoria_tarifa, socio_folio, socio_vigencia_desde, socio_vigencia_hasta')
        .eq('id', userId)
        .maybeSingle();
      throwIfError(error);
      if (!target) return null;

      let nextCategoria = String(target.categoria_tarifa);
      let socioActivated = false;
      let waivedCount = 0;
      const updates: Record<string, unknown> = {
        estatus_validacion: estatusValidacion,
        motivo_rechazo: estatusValidacion === 'rechazado' ? motivoRechazo : null,
        updated_at: new Date().toISOString()
      };

      if (estatusValidacion === 'aprobado' && ['aspirante_socio', 'socio_activo'].includes(nextCategoria)) {
        const inscr = await this.getLatestValidatedInscripcionPayment(userId);
        if (inscr) {
          nextCategoria = 'socio_activo';
          updates.categoria_tarifa = 'socio_activo';
          socioActivated = true;
          const baseDate = new Date(String(inscr.created_at || Date.now()));
          const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
          const hastaDate = new Date(safeBase);
          hastaDate.setUTCFullYear(hastaDate.getUTCFullYear() + 1);
          if (!target.socio_vigencia_desde) updates.socio_vigencia_desde = safeBase.toISOString().slice(0, 10);
          if (!target.socio_vigencia_hasta) updates.socio_vigencia_hasta = hastaDate.toISOString().slice(0, 10);
          if (!target.socio_folio) {
            const { count } = await sb.from('users').select('id', { count: 'exact', head: true }).not('socio_folio', 'is', null);
            updates.socio_folio = `SOC-2027-${String((count || 0) + 1).padStart(4, '0')}`;
          }
        }
      }

      const { error: updErr } = await sb.from('users').update(updates).eq('id', userId);
      throwIfError(updErr);

      if (socioActivated) {
        const { data: waivedRows, error: waiveErr } = await sb
          .from('abstracts')
          .update({ estatus_pago: 'exento_socio', updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('estatus', 'aceptado')
          .eq('estatus_pago', 'pendiente_pago')
          .select('id');
        throwIfError(waiveErr);
        waivedCount = (waivedRows || []).length;
      }

      return {
        id: String(target.id),
        email: String(target.email),
        nombre: String(target.nombre),
        categoria_tarifa: nextCategoria,
        socio_activated: socioActivated,
        waived_abstracts: waivedCount
      };
    },

    async listAdminPagos() {
      const sb = assertSb();
      const { data: payments, error } = await sb
        .from('payments')
        .select(
          '*, users!inner(id, nombre, apellido_paterno, apellido_materno, institucion, email, categoria_tarifa, estatus_validacion, socio_folio, socio_vigencia_desde, socio_vigencia_hasta, credencial_socio_emitida_at)'
        )
        .order('created_at', { ascending: false });
      throwIfError(error);

      const [invRes, paRes] = await Promise.all([
        sb.from('billing_invoices').select('*'),
        sb.from('payment_abstracts').select('payment_id, abstracts(id, folio, titulo)')
      ]);
      throwIfError(invRes.error);
      throwIfError(paRes.error);

      const rank = (st: string) => (st === 'por_autorizar' ? 0 : 1);
      return (payments || [])
        .map((p) => {
          const u = p.users as {
            id?: string;
            nombre?: string;
            apellido_paterno?: string;
            apellido_materno?: string;
            institucion?: string;
            email?: string;
            categoria_tarifa?: string;
            estatus_validacion?: string;
            socio_folio?: string | null;
            socio_vigencia_desde?: string | null;
            socio_vigencia_hasta?: string | null;
            credencial_socio_emitida_at?: string | null;
          };
          const copy = { ...p };
          delete copy.users;
          const invoice = (invRes.data || []).find((i) => i.payment_id === p.id) || null;
          const abstracts = (paRes.data || [])
            .filter((pa) => pa.payment_id === p.id)
            .map((pa) => pa.abstracts as unknown as Record<string, unknown> | null)
            .filter(Boolean);
          return {
            ...copy,
            monto_mxn: Number(p.monto_mxn || 0),
            usuario_id: u.id,
            usuario_nombre: `${u.nombre || ''} ${u.apellido_paterno || ''} ${u.apellido_materno || ''}`.trim(),
            usuario_email: u.email,
            usuario_institucion: u.institucion,
            categoria_tarifa: u.categoria_tarifa,
            estatus_validacion: u.estatus_validacion,
            socio_folio: u.socio_folio ?? null,
            socio_vigencia_desde: u.socio_vigencia_desde ?? null,
            socio_vigencia_hasta: u.socio_vigencia_hasta ?? null,
            credencial_socio_emitida_at: u.credencial_socio_emitida_at ?? null,
            invoice,
            abstracts
          };
        })
        .sort((a, b) => rank(String((a as { estatus?: string }).estatus || '')) - rank(String((b as { estatus?: string }).estatus || '')));
    },

    async validatePago(pagoId, estatus) {
      const sb = assertSb();
      const { data: payment, error } = await sb.from('payments').select('*').eq('id', pagoId).maybeSingle();
      throwIfError(error);
      if (!payment) return null;

      const { error: updErr } = await sb.from('payments').update({ estatus }).eq('id', pagoId);
      throwIfError(updErr);

      const { data: linked, error: linkErr } = await sb
        .from('payment_abstracts')
        .select('abstract_id')
        .eq('payment_id', pagoId);
      throwIfError(linkErr);

      const absIds = (linked || []).map((l) => String(l.abstract_id));
      if (absIds.length > 0) {
        const { error: absUpdErr } = await sb
          .from('abstracts')
          .update({ estatus_pago: estatus === 'validado' ? 'pagado' : 'pendiente_pago' })
          .in('id', absIds);
        throwIfError(absUpdErr);
      }

      let socioActivated = false;
      let waivedAbstracts = 0;

      if (estatus === 'validado' && payment.tipo_pago === 'inscripcion') {
        const { data: owner } = await sb
          .from('users')
          .select('id, categoria_tarifa, estatus_validacion, socio_folio, socio_vigencia_desde, socio_vigencia_hasta')
          .eq('id', String(payment.user_id))
          .maybeSingle();

        if (
          owner &&
          owner.estatus_validacion === 'aprobado' &&
          ['aspirante_socio', 'socio_activo'].includes(String(owner.categoria_tarifa))
        ) {
          socioActivated = true;
          const baseDate = new Date(String(payment.created_at || Date.now()));
          const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
          const hastaDate = new Date(safeBase);
          hastaDate.setUTCFullYear(hastaDate.getUTCFullYear() + 1);

          const userUpdates: Record<string, unknown> = {
            categoria_tarifa: 'socio_activo',
            updated_at: new Date().toISOString()
          };
          if (!owner.socio_vigencia_desde) userUpdates.socio_vigencia_desde = safeBase.toISOString().slice(0, 10);
          if (!owner.socio_vigencia_hasta) userUpdates.socio_vigencia_hasta = hastaDate.toISOString().slice(0, 10);
          if (!owner.socio_folio) {
            const { count } = await sb.from('users').select('id', { count: 'exact', head: true }).not('socio_folio', 'is', null);
            userUpdates.socio_folio = `SOC-2027-${String((count || 0) + 1).padStart(4, '0')}`;
          }

          const { error: uErr } = await sb.from('users').update(userUpdates).eq('id', owner.id);
          throwIfError(uErr);

          const { data: waivedRows, error: wErr } = await sb
            .from('abstracts')
            .update({ estatus_pago: 'exento_socio', updated_at: new Date().toISOString() })
            .eq('user_id', owner.id)
            .eq('estatus', 'aceptado')
            .eq('estatus_pago', 'pendiente_pago')
            .select('id');
          throwIfError(wErr);
          waivedAbstracts = (waivedRows || []).length;
        }
      }

      return { ...payment, estatus, socioActivated, waivedAbstracts };
    },

    async issueSocioCredential(userId) {
      const sb = assertSb();
      const { data: user, error } = await sb.from('users').select('*').eq('id', userId).maybeSingle();
      throwIfError(error);
      if (!user) return { status: 404, error: 'Usuario no encontrado.' };

      if (user.estatus_validacion !== 'aprobado') {
        return { status: 400, error: 'La solicitud del congresista debe estar aprobada antes de emitir la credencial de socio.' };
      }
      if (!['socio_activo', 'aspirante_socio'].includes(String(user.categoria_tarifa))) {
        return { status: 400, error: 'Solo los usuarios con categoría Socio Activo o Aspirante aprobado pueden recibir credencial de socio.' };
      }

      const inscr = await this.getLatestValidatedInscripcionPayment(userId);
      if (!inscr) {
        return {
          status: 400,
          error: 'El usuario debe tener un pago de inscripción anual validado en Conciliación para generar su credencial de miembro.'
        };
      }

      const baseDate = new Date(String(inscr.created_at || Date.now()));
      const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
      const hastaDate = new Date(safeBase);
      hastaDate.setUTCFullYear(hastaDate.getUTCFullYear() + 1);

      let socioFolio = user.socio_folio ? String(user.socio_folio) : '';
      if (!socioFolio) {
        const { count } = await sb.from('users').select('id', { count: 'exact', head: true }).not('socio_folio', 'is', null);
        let n = (count || 0) + 1;
        while (true) {
          const candidate = `SOC-2027-${String(n).padStart(4, '0')}`;
          const { data: dup } = await sb.from('users').select('id').eq('socio_folio', candidate).maybeSingle();
          if (!dup) {
            socioFolio = candidate;
            break;
          }
          n += 1;
        }
      }

      const nowIso = new Date().toISOString();
      const vigenciaDesde = String(user.socio_vigencia_desde || safeBase.toISOString().slice(0, 10));
      const vigenciaHasta = String(user.socio_vigencia_hasta || hastaDate.toISOString().slice(0, 10));

      const { data: updatedUser, error: updErr } = await sb
        .from('users')
        .update({
          categoria_tarifa: 'socio_activo',
          socio_folio: socioFolio,
          socio_vigencia_desde: vigenciaDesde,
          socio_vigencia_hasta: vigenciaHasta,
          credencial_socio_emitida_at: nowIso,
          updated_at: nowIso
        })
        .eq('id', userId)
        .select('*')
        .single();
      throwIfError(updErr);

      const { error: wErr } = await sb
        .from('abstracts')
        .update({ estatus_pago: 'exento_socio', updated_at: nowIso })
        .eq('user_id', userId)
        .eq('estatus', 'aceptado')
        .eq('estatus_pago', 'pendiente_pago');
      throwIfError(wErr);

      const safeUser = { ...updatedUser };
      delete (safeUser as Record<string, unknown>).password_hash;
      return { user: safeUser, payment: inscr };
    },

    async emitFactura(pagoId, pdfUrl, xmlUrl) {
      const sb = assertSb();
      const invoice = await this.getInvoiceByPaymentId(pagoId);
      if (!invoice) return null;

      const { error } = await sb
        .from('billing_invoices')
        .update({
          factura_pdf_url: pdfUrl,
          factura_xml_url: xmlUrl,
          estatus_factura: 'emitida'
        })
        .eq('payment_id', pagoId);
      throwIfError(error);
      return invoice;
    },

    async userOwnsConstancia(userId, filename) {
      const sb = assertSb();
      const { data } = await sb
        .from('users')
        .select('id')
        .eq('id', userId)
        .like('documento_url', `%/${filename}`)
        .maybeSingle();
      return Boolean(data);
    },

    async userOwnsComprobanteOrInvoice(userId, filename) {
      const sb = assertSb();
      const { data: ownPay } = await sb
        .from('payments')
        .select('id')
        .eq('user_id', userId)
        .like('comprobante_url', `%/${filename}`)
        .maybeSingle();
      if (ownPay) return true;

      const { data: invs } = await sb
        .from('billing_invoices')
        .select('id, payments!inner(user_id)')
        .eq('payments.user_id', userId)
        .or(`factura_pdf_url.like.%/${filename},factura_xml_url.like.%/${filename}`);
      return Boolean(invs && invs.length > 0);
    },

    async logEmailOutbox(entry) {
      const sb = assertSb();
      const { error } = await sb.from('email_outbox').insert(entry);
      throwIfError(error);
    },

    async listEmailOutbox(limit = 50) {
      const sb = assertSb();
      const { data, error } = await sb
        .from('email_outbox')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      throwIfError(error);
      return data || [];
    }
  };
}
