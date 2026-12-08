import crypto from 'node:crypto';
import type { AppDatabase } from './database.js';
import type { DataStore, StoreAuthorInput } from './store.js';
import { formatDateStr, formatTimeStr, parseKeywords, serializeKeywords, toDbBool } from '../utils/dbHelpers.js';

export function createSqlStore(
  db: AppDatabase,
  backend: 'supabase-postgres' | 'sqlite-local'
): DataStore {
  return {
    backend,

    async ping(): Promise<void> {
      await db.queryOne('SELECT 1 AS ok');
    },

    async getProgramSessions() {
      const rows = await db.queryAll<Record<string, unknown>>(
        'SELECT id, dia, fecha, hora_inicio, hora_fin, tipo, titulo, ponentes, sala FROM program_sessions ORDER BY fecha ASC, hora_inicio ASC'
      );
      return rows.map((r) => ({
        ...r,
        fecha: formatDateStr(r.fecha),
        hora_inicio: formatTimeStr(r.hora_inicio),
        hora_fin: formatTimeStr(r.hora_fin)
      }));
    },

    async getRadarSessions() {
      const rows = await db.queryAll<Record<string, unknown>>(
        'SELECT id, numero_sesion, titulo, fecha, articulo_pdf_url, grabacion_url FROM radar_sessions ORDER BY numero_sesion DESC'
      );
      return rows.map((r) => ({
        ...r,
        fecha: formatDateStr(r.fecha)
      }));
    },

    async getCatalog() {
      const [ejes, temas, subtemas] = await Promise.all([
        db.queryAll<{ id: number; nombre: string }>('SELECT id, nombre FROM ejes_tematicos ORDER BY id ASC'),
        db.queryAll<{ id: number; eje_id: number; nombre: string }>('SELECT id, eje_id, nombre FROM temas ORDER BY id ASC'),
        db.queryAll<{ id: number; tema_id: number; nombre: string }>('SELECT id, tema_id, nombre FROM subtemas ORDER BY id ASC')
      ]);
      return { ejes, temas, subtemas };
    },

    async createContactMessage(input) {
      await db.execute(
        'INSERT INTO contact_messages (id, nombre, email, asunto, mensaje) VALUES (?, ?, ?, ?, ?)',
        [input.id, input.nombre, input.email, input.asunto, input.mensaje]
      );
    },

    async findUserByEmail(email) {
      return db.queryOne<Record<string, unknown>>('SELECT * FROM users WHERE lower(email) = lower(?)', [email.trim()]);
    },

    async findUserById(id) {
      return db.queryOne<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [id]);
    },

    async createUser(input) {
      await db.execute(
        `INSERT INTO users (
          id, email, password_hash, nombre, apellido_paterno, apellido_materno,
          edad, sexo, institucion, hospedaje, pais, role, categoria_tarifa,
          estatus_validacion, documento_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'asistente', ?, ?, ?)`,
        [
          input.id,
          input.email.trim().toLowerCase(),
          input.password_hash,
          input.nombre,
          input.apellido_paterno,
          input.apellido_materno,
          input.edad,
          input.sexo,
          input.institucion,
          input.hospedaje,
          input.pais,
          input.categoria_tarifa,
          input.estatus_validacion,
          input.documento_url
        ]
      );
      return (await this.findUserById(input.id))!;
    },

    async updateUserProfile(userId, input) {
      await db.execute(
        `UPDATE users SET
          nombre = ?, apellido_paterno = ?, apellido_materno = ?,
          edad = ?, sexo = ?, institucion = ?, hospedaje = ?, pais = ?,
          categoria_tarifa = ?, estatus_validacion = ?, password_hash = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [
          input.nombre,
          input.apellido_paterno,
          input.apellido_materno,
          input.edad,
          input.sexo,
          input.institucion,
          input.hospedaje,
          input.pais,
          input.categoria_tarifa,
          input.estatus_validacion,
          input.password_hash,
          userId
        ]
      );
      return (await this.findUserById(userId))!;
    },

    async updateUserConstancia(userId, docUrl, categoriaTarifa) {
      if (categoriaTarifa) {
        await db.execute(
          `UPDATE users
           SET documento_url = ?, categoria_tarifa = ?, estatus_validacion = 'pendiente', motivo_rechazo = NULL, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [docUrl, categoriaTarifa, userId]
        );
      } else {
        await db.execute(
          `UPDATE users
           SET documento_url = ?, estatus_validacion = 'pendiente', motivo_rechazo = NULL, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [docUrl, userId]
        );
      }
      return (await this.findUserById(userId))!;
    },

    async loadAbstractWithDetails(abstractId) {
      const abs = await db.queryOne<Record<string, unknown>>(
        `SELECT a.*, e.nombre AS eje_nombre, t.nombre AS tema_nombre, s.nombre AS subtema_nombre
         FROM abstracts a
         LEFT JOIN ejes_tematicos e ON e.id = a.eje_id
         LEFT JOIN temas t ON t.id = a.tema_id
         LEFT JOIN subtemas s ON s.id = a.subtema_id
         WHERE a.id = ?`,
        [abstractId]
      );
      if (!abs) return null;

      const authors = await db.queryAll<Record<string, unknown>>(
        'SELECT * FROM abstract_authors WHERE abstract_id = ? ORDER BY orden ASC',
        [abstractId]
      );

      return {
        ...abs,
        palabras_clave: parseKeywords(abs.palabras_clave),
        autoriza_difusion_posterior: Boolean(abs.autoriza_difusion_posterior),
        authors: authors.map((a) => ({ ...a, es_ponente: Boolean(a.es_ponente) }))
      };
    },

    async listUserAbstracts(userId) {
      const rows = await db.queryAll<{ id: string }>(
        'SELECT id FROM abstracts WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      const list = await Promise.all(rows.map((r) => this.loadAbstractWithDetails(r.id)));
      return list.filter((item): item is Record<string, unknown> => Boolean(item));
    },

    async generateNextAbstractFolio() {
      const countRow = await db.queryOne<{ cnt: number | string }>('SELECT COUNT(*) AS cnt FROM abstracts');
      let num = Number(countRow?.cnt ?? 0) + 1;
      while (true) {
        const candidate = `COLMEXEPI-2027-${String(num).padStart(3, '0')}`;
        const exists = await db.queryOne('SELECT id FROM abstracts WHERE folio = ?', [candidate]);
        if (!exists) return candidate;
        num += 1;
      }
    },

    async createAbstract(input, authors: StoreAuthorInput[]) {
      await db.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO abstracts (
            id, folio, user_id, titulo, eje_id, tema_id, subtema_id,
            palabras_clave, introduccion, metodos, resultados, conclusiones,
            conteo_palabras, autoriza_difusion_posterior, estatus, estatus_pago
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'no_aplica')`,
          [
            input.id,
            input.folio,
            input.user_id,
            input.titulo,
            input.eje_id,
            input.tema_id,
            input.subtema_id,
            serializeKeywords(tx.dialect, input.palabras_clave),
            input.introduccion,
            input.metodos,
            input.resultados,
            input.conclusiones,
            input.conteo_palabras,
            toDbBool(tx.dialect, Boolean(input.autoriza_difusion_posterior)),
            input.estatus
          ]
        );

        for (let idx = 0; idx < authors.length; idx += 1) {
          const a = authors[idx];
          await tx.execute(
            `INSERT INTO abstract_authors (id, abstract_id, profesion, nombre, apellidos, email, institucion, rol, es_ponente, orden)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              input.id,
              a.profesion?.trim() || null,
              a.nombre.trim(),
              a.apellidos.trim(),
              a.email.trim(),
              a.institucion.trim(),
              a.rol === 'principal' ? 'principal' : 'coautor',
              toDbBool(tx.dialect, Boolean(a.es_ponente)),
              idx + 1
            ]
          );
        }

        if (input.estatus === 'en_revision') {
          const evaluators = await tx.queryAll<{ id: string }>(
            "SELECT id FROM users WHERE role = 'evaluador' ORDER BY email ASC LIMIT 2"
          );
          for (const ev of evaluators) {
            await tx.execute(
              `INSERT INTO abstract_reviews (id, abstract_id, evaluator_id, estatus_revision)
               VALUES (?, ?, ?, 'asignado')`,
              [crypto.randomUUID(), input.id, ev.id]
            );
          }
        }
      });

      return this.loadAbstractWithDetails(input.id);
    },

    async getOwnedAbstract(abstractId, userId) {
      return db.queryOne<Record<string, unknown>>('SELECT * FROM abstracts WHERE id = ? AND user_id = ?', [
        abstractId,
        userId
      ]);
    },

    async updateAbstract(abstractId, input, authors) {
      await db.transaction(async (tx) => {
        await tx.execute(
          `UPDATE abstracts SET
            titulo = ?, eje_id = ?, tema_id = ?, subtema_id = ?,
            palabras_clave = ?, introduccion = ?, metodos = ?, resultados = ?,
            conclusiones = ?, conteo_palabras = ?, autoriza_difusion_posterior = ?, estatus = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
          [
            input.titulo,
            input.eje_id,
            input.tema_id,
            input.subtema_id,
            serializeKeywords(tx.dialect, input.palabras_clave),
            input.introduccion,
            input.metodos,
            input.resultados,
            input.conclusiones,
            input.conteo_palabras,
            toDbBool(tx.dialect, Boolean(input.autoriza_difusion_posterior)),
            input.estatus,
            abstractId
          ]
        );

        await tx.execute('DELETE FROM abstract_authors WHERE abstract_id = ?', [abstractId]);
        for (let idx = 0; idx < authors.length; idx += 1) {
          const a = authors[idx];
          await tx.execute(
            `INSERT INTO abstract_authors (id, abstract_id, profesion, nombre, apellidos, email, institucion, rol, es_ponente, orden)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              abstractId,
              a.profesion?.trim() || null,
              a.nombre.trim(),
              a.apellidos.trim(),
              a.email.trim(),
              a.institucion.trim(),
              a.rol === 'principal' ? 'principal' : 'coautor',
              toDbBool(tx.dialect, Boolean(a.es_ponente)),
              idx + 1
            ]
          );
        }

        if (input.estatus === 'en_revision') {
          const revCount = await tx.queryOne<{ c: number | string }>(
            'SELECT COUNT(*) AS c FROM abstract_reviews WHERE abstract_id = ?',
            [abstractId]
          );
          if (Number(revCount?.c ?? 0) === 0) {
            const evaluators = await tx.queryAll<{ id: string }>(
              "SELECT id FROM users WHERE role = 'evaluador' ORDER BY email ASC LIMIT 2"
            );
            for (const ev of evaluators) {
              await tx.execute(
                `INSERT INTO abstract_reviews (id, abstract_id, evaluator_id, estatus_revision)
                 VALUES (?, ?, ?, 'asignado')`,
                [crypto.randomUUID(), abstractId, ev.id]
              );
            }
          }
        }
      });

      return this.loadAbstractWithDetails(abstractId);
    },

    async deleteAbstract(abstractId) {
      await db.execute('DELETE FROM abstracts WHERE id = ?', [abstractId]);
    },

    async listUserPayments(userId) {
      const rows = await db.queryAll<Record<string, unknown>>(
        'SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      return rows.map((p) => ({ ...p, monto_mxn: Number(p.monto_mxn || 0) }));
    },

    async getLatestValidatedInscripcionPayment(userId) {
      const row = await db.queryOne<Record<string, unknown>>(
        `SELECT * FROM payments
         WHERE user_id = ? AND tipo_pago = 'inscripcion' AND estatus = 'validado'
         ORDER BY created_at DESC LIMIT 1`,
        [userId]
      );
      return row ? { ...row, monto_mxn: Number(row.monto_mxn || 0) } : null;
    },

    async getInvoiceByPaymentId(paymentId) {
      return (await db.queryOne<Record<string, unknown>>('SELECT * FROM billing_invoices WHERE payment_id = ?', [paymentId])) || null;
    },

    async listPaymentAbstracts(paymentId) {
      return db.queryAll(
        `SELECT a.id, a.folio, a.titulo
         FROM payment_abstracts pa
         JOIN abstracts a ON a.id = pa.abstract_id
         WHERE pa.payment_id = ?`,
        [paymentId]
      );
    },

    async generateNextPaymentFolio() {
      const row = await db.queryOne<{ cnt: number | string }>('SELECT COUNT(*) AS cnt FROM payments');
      let n = Number(row?.cnt ?? 0) + 1;
      while (true) {
        const candidate = `PAG-2027-${String(n).padStart(4, '0')}`;
        if (!(await db.queryOne('SELECT id FROM payments WHERE folio_pago = ?', [candidate]))) return candidate;
        n += 1;
      }
    },

    async getAbstractPaymentCheck(abstractId, userId) {
      return db.queryOne<{ id: string; estatus: string; estatus_pago: string }>(
        'SELECT id, estatus, estatus_pago FROM abstracts WHERE id = ? AND user_id = ?',
        [abstractId, userId]
      );
    },

    async createOfflinePayment(input, abstractIds) {
      await db.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO payments (
            id, folio_pago, user_id, tipo_pago, metodo_pago, monto_mxn,
            comprobante_url, referencia_externa, estatus, qr_acceso_token
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'por_autorizar', ?)`,
          [
            input.id,
            input.folio_pago,
            input.user_id,
            input.tipo_pago,
            input.metodo_pago,
            input.monto_mxn,
            input.comprobante_url,
            input.referencia_externa,
            input.qr_acceso_token
          ]
        );

        if (input.tipo_pago === 'resumenes' && abstractIds.length > 0) {
          for (const absId of abstractIds) {
            await tx.execute('INSERT INTO payment_abstracts (payment_id, abstract_id) VALUES (?, ?)', [
              input.id,
              absId
            ]);
            await tx.execute(
              "UPDATE abstracts SET estatus_pago = 'en_validacion', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              [absId]
            );
          }
        }
      });

      return (await db.queryOne('SELECT * FROM payments WHERE id = ?', [input.id]))!;
    },

    async getOwnedPayment(paymentId, userId) {
      return db.queryOne('SELECT * FROM payments WHERE id = ? AND user_id = ?', [paymentId, userId]);
    },

    async upsertInvoice(input) {
      const existing = await this.getInvoiceByPaymentId(input.payment_id);
      if (existing) {
        await db.execute(
          `UPDATE billing_invoices
           SET rfc = ?, razon_social = ?, regimen_fiscal = ?, codigo_postal = ?, uso_cfdi = ?, email_facturacion = ?
           WHERE id = ?`,
          [
            input.rfc,
            input.razon_social,
            input.regimen_fiscal,
            input.codigo_postal,
            input.uso_cfdi,
            input.email_facturacion,
            existing.id
          ]
        );
        return (await db.queryOne('SELECT * FROM billing_invoices WHERE id = ?', [existing.id]))!;
      }

      await db.execute(
        `INSERT INTO billing_invoices (
          id, payment_id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email_facturacion, estatus_factura
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'solicitada')`,
        [
          input.id,
          input.payment_id,
          input.rfc,
          input.razon_social,
          input.regimen_fiscal,
          input.codigo_postal,
          input.uso_cfdi,
          input.email_facturacion
        ]
      );
      return (await db.queryOne('SELECT * FROM billing_invoices WHERE id = ?', [input.id]))!;
    },

    async getDashboardKpis(role, userId) {
      if (role === 'evaluador') {
        const [totalRow, pendRow, acepRow, asignRow] = await Promise.all([
          db.queryOne<{ c: number | string }>('SELECT COUNT(*) AS c FROM abstracts'),
          db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM abstracts WHERE estatus = 'en_revision'"),
          db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM abstracts WHERE estatus = 'aceptado'"),
          db.queryOne<{ c: number | string }>(
            "SELECT COUNT(*) AS c FROM abstract_reviews WHERE evaluator_id = ? AND estatus_revision = 'asignado'",
            [userId]
          )
        ]);

        return {
          totalResumenes: Number(totalRow?.c ?? 0),
          resumenesPendientes: Number(pendRow?.c ?? 0),
          resumenesAceptados: Number(acepRow?.c ?? 0),
          misAsignacionesPendientes: Number(asignRow?.c ?? 0)
        };
      }

      const [totalRow, pendRow, acepRow, solRow, pagosRow, ingRow] = await Promise.all([
        db.queryOne<{ c: number | string }>('SELECT COUNT(*) AS c FROM abstracts'),
        db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM abstracts WHERE estatus = 'en_revision'"),
        db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM abstracts WHERE estatus = 'aceptado'"),
        db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM users WHERE estatus_validacion = 'pendiente'"),
        db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM payments WHERE estatus = 'por_autorizar'"),
        db.queryOne<{ s: number | string }>("SELECT COALESCE(SUM(monto_mxn), 0) AS s FROM payments WHERE estatus = 'validado'")
      ]);

      return {
        totalResumenes: Number(totalRow?.c ?? 0),
        resumenesPendientes: Number(pendRow?.c ?? 0),
        resumenesAceptados: Number(acepRow?.c ?? 0),
        solicitudesPendientes: Number(solRow?.c ?? 0),
        pagosPorConciliar: Number(pagosRow?.c ?? 0),
        ingresosConfirmados: Number(ingRow?.s ?? 0),
        misAsignacionesPendientes: 0
      };
    },

    async listEvaluators() {
      return db.queryAll(
        "SELECT id, nombre, apellido_paterno, institucion, email FROM users WHERE role IN ('evaluador', 'super_admin') ORDER BY nombre ASC"
      );
    },

    async listEvaluatorAbstracts(evaluatorId) {
      const rows = await db.queryAll<Record<string, unknown>>(
        `SELECT
          a.id, a.folio, a.titulo, a.eje_id, a.tema_id, a.subtema_id,
          a.palabras_clave, a.conteo_palabras, a.estatus, a.modalidad_asignada, a.created_at,
          e.nombre AS eje_nombre, t.nombre AS tema_nombre, s.nombre AS subtema_nombre,
          ar.id AS review_id, ar.estatus_revision, ar.promedio, ar.modalidad_sugerida
        FROM abstract_reviews ar
        JOIN abstracts a ON a.id = ar.abstract_id
        LEFT JOIN ejes_tematicos e ON e.id = a.eje_id
        LEFT JOIN temas t ON t.id = a.tema_id
        LEFT JOIN subtemas s ON s.id = a.subtema_id
        WHERE ar.evaluator_id = ?
        ORDER BY a.created_at DESC`,
        [evaluatorId]
      );
      return rows.map((r) => ({
        ...r,
        promedio: r.promedio !== null && r.promedio !== undefined ? Number(r.promedio) : null,
        palabras_clave: parseKeywords(r.palabras_clave)
      }));
    },

    async listAdminAbstracts() {
      const rows = await db.queryAll<Record<string, unknown>>(
        `SELECT a.*, e.nombre AS eje_nombre, t.nombre AS tema_nombre, s.nombre AS subtema_nombre,
          u.nombre || ' ' || u.apellido_paterno AS autor_usuario, u.email AS autor_email
        FROM abstracts a
        LEFT JOIN ejes_tematicos e ON e.id = a.eje_id
        LEFT JOIN temas t ON t.id = a.tema_id
        LEFT JOIN subtemas s ON s.id = a.subtema_id
        LEFT JOIN users u ON u.id = a.user_id
        ORDER BY a.created_at DESC`
      );
      return Promise.all(
        rows.map(async (r) => {
          const reviews = await db.queryAll<Record<string, unknown>>(
            `SELECT ar.*, u.nombre || ' ' || u.apellido_paterno AS evaluator_name
             FROM abstract_reviews ar
             JOIN users u ON u.id = ar.evaluator_id
             WHERE ar.abstract_id = ?`,
            [String(r.id)]
          );
          return {
            ...r,
            palabras_clave: parseKeywords(r.palabras_clave),
            reviews: reviews.map((rev) => ({
              ...rev,
              promedio: rev.promedio !== null && rev.promedio !== undefined ? Number(rev.promedio) : null
            }))
          };
        })
      );
    },

    async getEvaluatorAbstractDetail(abstractId, evaluatorId) {
      const abs = await db.queryOne<Record<string, unknown>>(
        `SELECT a.*, e.nombre AS eje_nombre, t.nombre AS tema_nombre, s.nombre AS subtema_nombre
         FROM abstracts a
         LEFT JOIN ejes_tematicos e ON e.id = a.eje_id
         LEFT JOIN temas t ON t.id = a.tema_id
         LEFT JOIN subtemas s ON s.id = a.subtema_id
         WHERE a.id = ?`,
        [abstractId]
      );
      if (!abs) return { notFound: true };

      const assignment = await db.queryOne<Record<string, unknown>>(
        'SELECT * FROM abstract_reviews WHERE abstract_id = ? AND evaluator_id = ?',
        [abstractId, evaluatorId]
      );
      if (!assignment) return { forbidden: true };

      return {
        abstract: {
          id: abs.id,
          folio: abs.folio,
          titulo: abs.titulo,
          eje_id: abs.eje_id,
          tema_id: abs.tema_id,
          subtema_id: abs.subtema_id,
          eje_nombre: abs.eje_nombre,
          tema_nombre: abs.tema_nombre,
          subtema_nombre: abs.subtema_nombre,
          palabras_clave: parseKeywords(abs.palabras_clave),
          introduccion: abs.introduccion,
          metodos: abs.metodos,
          resultados: abs.resultados,
          conclusiones: abs.conclusiones,
          conteo_palabras: abs.conteo_palabras,
          autoriza_difusion_posterior: Boolean(abs.autoriza_difusion_posterior),
          estatus: abs.estatus,
          modalidad_asignada: abs.modalidad_asignada,
          created_at: abs.created_at,
          myReview: {
            ...assignment,
            promedio:
              assignment.promedio !== null && assignment.promedio !== undefined ? Number(assignment.promedio) : null
          }
        }
      };
    },

    async getAdminAbstractDetail(abstractId) {
      const abs = await db.queryOne<Record<string, unknown>>(
        `SELECT a.*, e.nombre AS eje_nombre, t.nombre AS tema_nombre, s.nombre AS subtema_nombre
         FROM abstracts a
         LEFT JOIN ejes_tematicos e ON e.id = a.eje_id
         LEFT JOIN temas t ON t.id = a.tema_id
         LEFT JOIN subtemas s ON s.id = a.subtema_id
         WHERE a.id = ?`,
        [abstractId]
      );
      if (!abs) return null;

      const [authors, reviews] = await Promise.all([
        db.queryAll('SELECT * FROM abstract_authors WHERE abstract_id = ? ORDER BY orden ASC', [abstractId]),
        db.queryAll<Record<string, unknown>>(
          `SELECT ar.*, u.nombre || ' ' || u.apellido_paterno AS evaluator_name
           FROM abstract_reviews ar
           JOIN users u ON u.id = ar.evaluator_id
           WHERE ar.abstract_id = ?`,
          [abstractId]
        )
      ]);

      return {
        ...abs,
        palabras_clave: parseKeywords(abs.palabras_clave),
        autoriza_difusion_posterior: Boolean(abs.autoriza_difusion_posterior),
        abstract_authors: authors,
        reviews: reviews.map((rev) => ({
          ...rev,
          promedio: rev.promedio !== null && rev.promedio !== undefined ? Number(rev.promedio) : null
        }))
      };
    },

    async assignEvaluators(abstractId, evaluatorIds) {
      const abs = await db.queryOne('SELECT id FROM abstracts WHERE id = ?', [abstractId]);
      if (!abs) return { status: 404, error: 'Resumen no encontrado.' };

      for (const evId of evaluatorIds) {
        const existing = await db.queryOne(
          'SELECT id FROM abstract_reviews WHERE abstract_id = ? AND evaluator_id = ?',
          [abstractId, evId]
        );
        if (!existing) {
          const countRow = await db.queryOne<{ c: number | string }>(
            'SELECT COUNT(*) AS c FROM abstract_reviews WHERE abstract_id = ?',
            [abstractId]
          );
          if (Number(countRow?.c ?? 0) >= 2) {
            return { status: 400, error: 'Este resumen ya tiene el máximo de 2 revisores asignados.' };
          }
          await db.execute(
            `INSERT INTO abstract_reviews (id, abstract_id, evaluator_id, estatus_revision)
             VALUES (?, ?, ?, 'asignado')`,
            [crypto.randomUUID(), abstractId, evId]
          );
        }
      }
      return {};
    },

    async saveAbstractReview({ abstractId, reviewerId, role, scores, modalidad, observaciones, resolucion }) {
      const abs = await db.queryOne<Record<string, unknown>>('SELECT * FROM abstracts WHERE id = ?', [abstractId]);
      if (!abs) return { status: 404, error: 'Resumen no encontrado.' };

      const existing = await db.queryOne<{ id: string }>(
        'SELECT id FROM abstract_reviews WHERE abstract_id = ? AND evaluator_id = ?',
        [abstractId, reviewerId]
      );
      if (role === 'evaluador' && !existing) {
        return { status: 403, error: 'No estás asignado como evaluador de este resumen.' };
      }

      if (existing) {
        await db.execute(
          `UPDATE abstract_reviews SET
            score_relevancia = ?, score_metodologia = ?, score_resultados = ?, score_conclusiones = ?,
            modalidad_sugerida = ?, observaciones = ?, estatus_revision = 'completado'
          WHERE id = ?`,
          [scores[0], scores[1], scores[2], scores[3], modalidad, observaciones || null, existing.id]
        );
      } else {
        await db.execute(
          `INSERT INTO abstract_reviews (
            id, abstract_id, evaluator_id, score_relevancia, score_metodologia,
            score_resultados, score_conclusiones, modalidad_sugerida, observaciones, estatus_revision
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completado')`,
          [crypto.randomUUID(), abstractId, reviewerId, scores[0], scores[1], scores[2], scores[3], modalidad, observaciones || null]
        );
      }

      if (resolucion && ['aceptado', 'correcciones', 'rechazado'].includes(resolucion)) {
        let nextEstatusPago = 'no_aplica';
        if (resolucion === 'aceptado') {
          const owner = await db.queryOne<{ categoria_tarifa: string; estatus_validacion: string }>(
            'SELECT categoria_tarifa, estatus_validacion FROM users WHERE id = ?',
            [String(abs.user_id)]
          );
          const inscr =
            owner?.categoria_tarifa === 'socio_activo' && owner?.estatus_validacion === 'aprobado'
              ? await this.getLatestValidatedInscripcionPayment(String(abs.user_id))
              : null;
          nextEstatusPago = inscr ? 'exento_socio' : 'pendiente_pago';
        }
        const nextModalidad = resolucion === 'aceptado' ? modalidad : null;

        await db.execute(
          `UPDATE abstracts SET
            estatus = ?, modalidad_asignada = ?, comentarios_comite = ?,
            estatus_pago = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
          [resolucion, nextModalidad, observaciones || null, nextEstatusPago, abstractId]
        );
      }

      return { abstract: abs };
    },

    async listSolicitudes() {
      return db.queryAll(
        `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.institucion, u.pais,
          u.role, u.categoria_tarifa, u.estatus_validacion, u.documento_url, u.motivo_rechazo,
          u.socio_folio, u.socio_vigencia_desde, u.socio_vigencia_hasta, u.credencial_socio_emitida_at,
          u.created_at,
          EXISTS(
            SELECT 1 FROM payments p
            WHERE p.user_id = u.id AND p.tipo_pago = 'inscripcion' AND p.estatus = 'validado'
          ) AS has_inscripcion_validada
        FROM users u
        WHERE u.role = 'asistente'
        ORDER BY CASE u.estatus_validacion WHEN 'pendiente' THEN 0 WHEN 'rechazado' THEN 1 ELSE 2 END, u.created_at DESC`
      );
    },

    async decideSolicitud(userId, estatusValidacion, motivoRechazo) {
      const target = await db.queryOne<{
        id: string;
        email: string;
        nombre: string;
        categoria_tarifa: string;
        socio_folio?: string | null;
        socio_vigencia_desde?: string | null;
        socio_vigencia_hasta?: string | null;
      }>(
        'SELECT id, email, nombre, categoria_tarifa, socio_folio, socio_vigencia_desde, socio_vigencia_hasta FROM users WHERE id = ?',
        [userId]
      );
      if (!target) return null;

      let nextCategoria = target.categoria_tarifa;
      let socioActivated = false;
      let waivedAbstracts = 0;

      let socioFolio = target.socio_folio ?? null;
      let vigenciaDesde = target.socio_vigencia_desde ?? null;
      let vigenciaHasta = target.socio_vigencia_hasta ?? null;

      if (estatusValidacion === 'aprobado' && ['aspirante_socio', 'socio_activo'].includes(nextCategoria)) {
        const inscr = await this.getLatestValidatedInscripcionPayment(userId);
        if (inscr) {
          nextCategoria = 'socio_activo';
          socioActivated = true;
          const baseDate = new Date(String(inscr.created_at || Date.now()));
          const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
          const hastaDate = new Date(safeBase);
          hastaDate.setUTCFullYear(hastaDate.getUTCFullYear() + 1);
          if (!vigenciaDesde) vigenciaDesde = safeBase.toISOString().slice(0, 10);
          if (!vigenciaHasta) vigenciaHasta = hastaDate.toISOString().slice(0, 10);
          if (!socioFolio) {
            const cnt = await db.queryOne<{ c: number | string }>('SELECT COUNT(*) AS c FROM users WHERE socio_folio IS NOT NULL');
            socioFolio = `SOC-2027-${String(Number(cnt?.c ?? 0) + 1).padStart(4, '0')}`;
          }
        }
      }

      await db.execute(
        `UPDATE users
         SET estatus_validacion = ?, motivo_rechazo = ?, categoria_tarifa = ?,
             socio_folio = ?, socio_vigencia_desde = ?, socio_vigencia_hasta = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          estatusValidacion,
          estatusValidacion === 'rechazado' ? motivoRechazo : null,
          nextCategoria,
          socioFolio,
          vigenciaDesde,
          vigenciaHasta,
          userId
        ]
      );

      if (socioActivated) {
        const res = await db.execute(
          `UPDATE abstracts SET estatus_pago = 'exento_socio', updated_at = CURRENT_TIMESTAMP
           WHERE user_id = ? AND estatus = 'aceptado' AND estatus_pago = 'pendiente_pago'`,
          [userId]
        );
        waivedAbstracts = res.rowCount;
      }

      return {
        id: target.id,
        email: target.email,
        nombre: target.nombre,
        categoria_tarifa: nextCategoria,
        socio_activated: socioActivated,
        waived_abstracts: waivedAbstracts
      };
    },

    async listAdminPagos() {
      const payments = await db.queryAll<Record<string, unknown>>(
        `SELECT p.*,
          u.id AS usuario_id,
          TRIM(u.nombre || ' ' || u.apellido_paterno || ' ' || COALESCE(u.apellido_materno, '')) AS usuario_nombre,
          u.email AS usuario_email,
          u.institucion AS usuario_institucion,
          u.categoria_tarifa,
          u.estatus_validacion,
          u.socio_folio,
          u.socio_vigencia_desde,
          u.socio_vigencia_hasta,
          u.credencial_socio_emitida_at
         FROM payments p
         JOIN users u ON u.id = p.user_id
         ORDER BY CASE p.estatus WHEN 'por_autorizar' THEN 0 ELSE 1 END, p.created_at DESC`
      );

      return Promise.all(
        payments.map(async (p) => {
          const invoice = await this.getInvoiceByPaymentId(String(p.id));
          const abstracts = await this.listPaymentAbstracts(String(p.id));
          return { ...p, monto_mxn: Number(p.monto_mxn || 0), invoice, abstracts };
        })
      );
    },

    async validatePago(pagoId, estatus) {
      const payment = await db.queryOne<Record<string, unknown>>('SELECT * FROM payments WHERE id = ?', [pagoId]);
      if (!payment) return null;

      let socioActivated = false;
      let waivedAbstracts = 0;

      await db.transaction(async (tx) => {
        await tx.execute('UPDATE payments SET estatus = ? WHERE id = ?', [estatus, pagoId]);
        const linked = await tx.queryAll<{ abstract_id: string }>(
          'SELECT abstract_id FROM payment_abstracts WHERE payment_id = ?',
          [pagoId]
        );
        for (const row of linked) {
          await tx.execute('UPDATE abstracts SET estatus_pago = ? WHERE id = ?', [
            estatus === 'validado' ? 'pagado' : 'pendiente_pago',
            row.abstract_id
          ]);
        }

        if (estatus === 'validado' && payment.tipo_pago === 'inscripcion') {
          const owner = await tx.queryOne<{
            id: string;
            categoria_tarifa: string;
            estatus_validacion: string;
            socio_folio: string | null;
            socio_vigencia_desde: string | null;
            socio_vigencia_hasta: string | null;
          }>(
            'SELECT id, categoria_tarifa, estatus_validacion, socio_folio, socio_vigencia_desde, socio_vigencia_hasta FROM users WHERE id = ?',
            [String(payment.user_id)]
          );

          if (
            owner &&
            owner.estatus_validacion === 'aprobado' &&
            ['aspirante_socio', 'socio_activo'].includes(owner.categoria_tarifa)
          ) {
            socioActivated = true;
            const baseDate = new Date(String(payment.created_at || Date.now()));
            const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
            const hastaDate = new Date(safeBase);
            hastaDate.setUTCFullYear(hastaDate.getUTCFullYear() + 1);

            const vigenciaDesde = owner.socio_vigencia_desde || safeBase.toISOString().slice(0, 10);
            const vigenciaHasta = owner.socio_vigencia_hasta || hastaDate.toISOString().slice(0, 10);
            let socioFolio = owner.socio_folio;
            if (!socioFolio) {
              const cnt = await tx.queryOne<{ c: number | string }>(
                'SELECT COUNT(*) AS c FROM users WHERE socio_folio IS NOT NULL'
              );
              socioFolio = `SOC-2027-${String(Number(cnt?.c ?? 0) + 1).padStart(4, '0')}`;
            }

            await tx.execute(
              `UPDATE users
               SET categoria_tarifa = 'socio_activo', socio_folio = ?,
                   socio_vigencia_desde = ?, socio_vigencia_hasta = ?,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = ?`,
              [socioFolio, vigenciaDesde, vigenciaHasta, owner.id]
            );

            const wRes = await tx.execute(
              `UPDATE abstracts SET estatus_pago = 'exento_socio', updated_at = CURRENT_TIMESTAMP
               WHERE user_id = ? AND estatus = 'aceptado' AND estatus_pago = 'pendiente_pago'`,
              [owner.id]
            );
            waivedAbstracts = wRes.rowCount;
          }
        }
      });

      return { ...payment, estatus, socioActivated, waivedAbstracts };
    },

    async issueSocioCredential(userId) {
      const user = await db.queryOne<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [userId]);
      if (!user) return { status: 404, error: 'Usuario no encontrado.' };

      if (user.estatus_validacion !== 'aprobado') {
        return {
          status: 400,
          error: 'La solicitud del congresista debe estar aprobada antes de emitir la credencial de socio.'
        };
      }
      if (!['socio_activo', 'aspirante_socio'].includes(String(user.categoria_tarifa))) {
        return {
          status: 400,
          error: 'Solo los usuarios con categoría Socio Activo o Aspirante aprobado pueden recibir credencial de socio.'
        };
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
        const cnt = await db.queryOne<{ c: number | string }>('SELECT COUNT(*) AS c FROM users WHERE socio_folio IS NOT NULL');
        let n = Number(cnt?.c ?? 0) + 1;
        while (true) {
          const candidate = `SOC-2027-${String(n).padStart(4, '0')}`;
          const dup = await db.queryOne('SELECT id FROM users WHERE socio_folio = ?', [candidate]);
          if (!dup) {
            socioFolio = candidate;
            break;
          }
          n += 1;
        }
      }

      const vigenciaDesde = String(user.socio_vigencia_desde || safeBase.toISOString().slice(0, 10));
      const vigenciaHasta = String(user.socio_vigencia_hasta || hastaDate.toISOString().slice(0, 10));
      const nowIso = new Date().toISOString();

      await db.execute(
        `UPDATE users
         SET categoria_tarifa = 'socio_activo', socio_folio = ?,
             socio_vigencia_desde = ?, socio_vigencia_hasta = ?,
             credencial_socio_emitida_at = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [socioFolio, vigenciaDesde, vigenciaHasta, nowIso, userId]
      );

      await db.execute(
        `UPDATE abstracts SET estatus_pago = 'exento_socio', updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND estatus = 'aceptado' AND estatus_pago = 'pendiente_pago'`,
        [userId]
      );

      const updatedUser = (await db.queryOne<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [userId]))!;
      const safeUser = { ...updatedUser };
      delete safeUser.password_hash;
      return { user: safeUser, payment: inscr };
    },

    async emitFactura(pagoId, pdfUrl, xmlUrl) {
      const invoice = await this.getInvoiceByPaymentId(pagoId);
      if (!invoice) return null;
      await db.execute(
        `UPDATE billing_invoices SET factura_pdf_url = ?, factura_xml_url = ?, estatus_factura = 'emitida' WHERE payment_id = ?`,
        [pdfUrl, xmlUrl, pagoId]
      );
      return invoice;
    },

    async userOwnsConstancia(userId, filename) {
      const row = await db.queryOne('SELECT id FROM users WHERE id = ? AND documento_url LIKE ?', [
        userId,
        `%/${filename}`
      ]);
      return Boolean(row);
    },

    async userOwnsComprobanteOrInvoice(userId, filename) {
      const ownsPayment = await db.queryOne('SELECT id FROM payments WHERE user_id = ? AND comprobante_url LIKE ?', [
        userId,
        `%/${filename}`
      ]);
      if (ownsPayment) return true;

      const ownsInvoice = await db.queryOne(
        `SELECT bi.id FROM billing_invoices bi
         JOIN payments p ON p.id = bi.payment_id
         WHERE p.user_id = ? AND (bi.factura_pdf_url LIKE ? OR bi.factura_xml_url LIKE ?)`,
        [userId, `%/${filename}`, `%/${filename}`]
      );
      return Boolean(ownsInvoice);
    },

    async logEmailOutbox(entry) {
      await db.execute(
        `INSERT INTO email_outbox (id, recipient_email, event_type, subject, body_text, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [entry.id, entry.recipient_email, entry.event_type, entry.subject, entry.body_text, entry.status]
      );
    },

    async listEmailOutbox(limit = 50) {
      return db.queryAll('SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT ?', [limit]);
    }
  };
}
