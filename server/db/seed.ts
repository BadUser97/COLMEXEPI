import crypto from 'node:crypto';
import type { AppDatabase } from './database.js';
import { hashPassword } from '../utils/auth.js';
import { serializeKeywords, toDbBool } from '../utils/dbHelpers.js';
import { ensureStorageBuckets, saveBufferToBucket } from '../services/storageService.js';
import { generateSimplePdfBuffer } from '../services/pdfService.js';

export async function seedDatabase(db: AppDatabase): Promise<void> {
  await ensureStorageBuckets();

  const existingUsers = await db.queryOne<{ cnt: number | string }>('SELECT COUNT(*) AS cnt FROM users');
  if (Number(existingUsers?.cnt ?? 0) > 0) {
    return;
  }

  // Generar archivos de ejemplo en los buckets (Supabase Storage o local)
  const sampleConstancia = await generateSimplePdfBuffer(
    'CONSTANCIA DE ESTUDIOS VIGENTE (DEMO)',
    [
      'Institución: Instituto Nacional de Salud Pública (INSP) / ESPM',
      'Alumna: Dra. Mariana Sofía Méndez Ríos',
      'Programa: Maestría en Ciencias en Epidemiología (Generación 2025-2027)',
      'Estatus: Inscrita y vigente para el ciclo escolar 2026-2027.',
      'Documento validable para tarifa preferencial de Estudiante en COLMEXEPI 2027.'
    ]
  );
  await saveBufferToBucket('constancias', 'demo-constancia-estudiante.pdf', sampleConstancia, 'application/pdf');

  const sampleSocioConstancia = await generateSimplePdfBuffer(
    'CREDENCIAL SOCIO ACTIVO COLMEXEPI A.C. (DEMO)',
    [
      'Colegio Mexicano de Epidemiología A.C.',
      'Miembro: Dr. Alejandro Vargas Paredes',
      'Número de Socio: COL-SA-2024-089',
      'Vigencia de membresía: Enero 2026 – Diciembre 2027',
      'Acredita tarifa preferencial Socio Activo COLMEXEPI.'
    ]
  );
  await saveBufferToBucket('constancias', 'demo-credencial-socio.pdf', sampleSocioConstancia, 'application/pdf');

  const sampleVoucher = await generateSimplePdfBuffer(
    'COMPROBANTE TRANSFERENCIA SPEI (DEMO)',
    [
      'Banco Emisor: BBVA México',
      'Beneficiario: Colegio Mexicano de Epidemiología A.C.',
      'CLABE Destino: 012180001948273615',
      'Monto: $1,200.00 MXN',
      'Clave de Rastreo: BNET0100261201009948271',
      'Concepto: COLMEXEPI-2027 INSCRIPCION'
    ]
  );
  await saveBufferToBucket('comprobantes', 'demo-voucher-spei.pdf', sampleVoucher, 'application/pdf');

  const radarPdf1 = await generateSimplePdfBuffer(
    'Radar Epidemiológico — Sesión 1: Vigilancia Genómica Comunitaria',
    [
      'Journal Club Oficial de COLMEXEPI A.C.',
      'Lectura crítica sobre vigilancia basada en aguas residuales y encuestas territoriales.',
      'Puntos de discusión:',
      '1. Sensibilidad de la detección temprana en zonas urbanas de alta densidad (CDMX).',
      '2. Integración con sistemas nominales de vigilancia clínica (SINAVE).',
      '3. Implicaciones éticas y retorno de resultados a la comunidad.'
    ]
  );
  await saveBufferToBucket('publico', 'radar-sesion-01.pdf', radarPdf1, 'application/pdf');

  const radarPdf2 = await generateSimplePdfBuffer(
    'Radar Epidemiológico — Sesión 2: Reemergencia de Sarampión y Cobertura Vacunal',
    [
      'Journal Club Oficial de COLMEXEPI A.C.',
      'Análisis de brechas inmunitarias y respuesta rápida ante brotes en las Américas.',
      'Metodología: Estimación de inmunidad poblacional y cercos epidemiológicos casa por casa.'
    ]
  );
  await saveBufferToBucket('publico', 'radar-sesion-02.pdf', radarPdf2, 'application/pdf');

  // 1. USUARIOS DEMO (todos usan Colmexepi2027!)
  const defaultPass = hashPassword('Colmexepi2027!');
  const ids = {
    superAdmin: '11111111-1111-4111-8111-111111111101',
    evaluador1: '11111111-1111-4111-8111-111111111102',
    evaluador2: '11111111-1111-4111-8111-111111111103',
    tesoreria: '11111111-1111-4111-8111-111111111104',
    congresista1: '22222222-2222-4222-8222-222222222201',
    congresista2: '22222222-2222-4222-8222-222222222202'
  };

  const demoUsers = [
    [
      ids.superAdmin, 'admin@colmexepi.org.mx', defaultPass,
      'Carlos', 'Valenzuela', 'Ortega', 46, 'Masculino',
      'Colegio Mexicano de Epidemiología A.C.', 'Sede CDMX', 'México',
      'super_admin', 'socio_activo', 'aprobado', null, null
    ],
    [
      ids.evaluador1, 'evaluador@colmexepi.org.mx', defaultPass,
      'Elena', 'Navarro', 'Domínguez', 42, 'Femenino',
      'Instituto Nacional de Salud Pública (INSP)', 'Cuernavaca / CDMX', 'México',
      'evaluador', 'socio_activo', 'aprobado', null, null
    ],
    [
      ids.evaluador2, 'evaluador2@colmexepi.org.mx', defaultPass,
      'Roberto', 'Castellanos', 'Ruiz', 49, 'Masculino',
      'Universidad Nacional Autónoma de México (UNAM)', 'CDMX', 'México',
      'evaluador', 'socio_activo', 'aprobado', null, null
    ],
    [
      ids.tesoreria, 'tesoreria@colmexepi.org.mx', defaultPass,
      'Lucía', 'Hernández', 'Salazar', 39, 'Femenino',
      'COLMEXEPI A.C. — Comité de Tesorería', 'CDMX', 'México',
      'tesoreria', 'socio_activo', 'aprobado', null, null
    ],
    [
      ids.congresista1, 'congresista@colmexepi.org.mx', defaultPass,
      'Mariana Sofía', 'Méndez', 'Ríos', 29, 'Femenino',
      'Escuela de Salud Pública de México (ESPM-INSP)', 'Hotel Fiesta Inn Viaducto', 'México',
      'asistente', 'estudiante', 'aprobado', '/api/storage/constancias/demo-constancia-estudiante.pdf', null
    ],
    [
      ids.congresista2, 'pendiente@colmexepi.org.mx', defaultPass,
      'Alejandro', 'Vargas', 'Paredes', 36, 'Masculino',
      'Jurisdicción Sanitaria Iztacalco', 'Ciudad de México', 'México',
      'asistente', 'socio_activo', 'pendiente', '/api/storage/constancias/demo-credencial-socio.pdf', null
    ]
  ];

  for (const u of demoUsers) {
    await db.execute(
      `INSERT INTO users (
        id, email, password_hash, nombre, apellido_paterno, apellido_materno,
        edad, sexo, institucion, hospedaje, pais, role, categoria_tarifa,
        estatus_validacion, documento_url, motivo_rechazo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      u
    );
  }

  // 2. CATÁLOGO DE EJES TEMÁTICOS -> TEMAS -> SUBTEMAS
  const catalog = [
    {
      eje: 'Vigilancia Epidemiológica y Respuesta en Territorio',
      temas: [
        {
          nombre: 'Vigilancia Basada en Comunidad y Encuestas',
          subtemas: ['Encuestas casa por casa', 'Detección sindrómica comunitaria', 'Sistemas locales de alerta temprana']
        },
        {
          nombre: 'Vigilancia Clínica y Hospitalaria (SINAVE)',
          subtemas: ['Infecciones asociadas a la atención de salud', 'Resistencia antimicrobiana', 'Vigilancia centinela respiratoria']
        }
      ]
    },
    {
      eje: 'One Health, Clima y Enfermedades Emergentes',
      temas: [
        {
          nombre: 'Zoonosis y Arbovirosis',
          subtemas: ['Dengue, Zika y Chikungunya', 'Rabia y reservorios silvestres', 'Vigilancia entomológica']
        },
        {
          nombre: 'Cambio Climático y Salud Poblacional',
          subtemas: ['Olas de calor y mortalidad', 'Seguridad hídrica y enfermedades diarreicas', 'Contaminación atmosférica en megalópolis']
        }
      ]
    },
    {
      eje: 'Enfermedades Prevenibles por Vacunación',
      temas: [
        {
          nombre: 'Sarampión, Rubéola y Poliomielitis',
          subtemas: ['Cercos epidemiológicos de respuesta rápida', 'Brechas de cobertura en infancia', 'Inmunidad de rebaño y seroprevalencia']
        },
        {
          nombre: 'Innovación en Inmunización',
          subtemas: ['Efectividad vacunal en campo', 'Farmacovigilancia de ESAVI', 'Logística de red de frío']
        }
      ]
    },
    {
      eje: 'Inteligencia Artificial, Registros y Ciencia de Datos',
      temas: [
        {
          nombre: 'Registros Poblacionales y Calidad del Dato',
          subtemas: ['Registro Poblacional de Cáncer', 'Estadísticas vitales y subregistro', 'Recolección móvil de datos en campo']
        },
        {
          nombre: 'Modelaje Matemático e IA en Epidemiología',
          subtemas: ['Pronóstico de brotes con aprendizaje automático', 'Procesamiento de lenguaje natural en vigilancia', 'Ética y sesgos en algoritmos de salud']
        }
      ]
    },
    {
      eje: 'Enfermedades Crónicas, Salud Mental y Determinantes Sociales',
      temas: [
        {
          nombre: 'Epidemiología de Enfermedades No Transmisibles',
          subtemas: ['Diabetes mellitus y obesidad', 'Enfermedad renal crónica de causas no tradicionales', 'Tamizaje oportuno de cáncer']
        },
        {
          nombre: 'Epidemiología Social y Equidad Territorial',
          subtemas: ['Desigualdades urbanas en CDMX', 'Salud en poblaciones migrantes e indígenas', 'Medicina social latinoamericana']
        }
      ]
    }
  ];

  const ejeIds: number[] = [];
  const temaIds: number[] = [];
  const subtemaIds: number[] = [];

  for (const e of catalog) {
    const eId = Number(await db.insertReturningId('INSERT INTO ejes_tematicos (nombre) VALUES (?)', [e.eje]));
    ejeIds.push(eId);
    for (const t of e.temas) {
      const tId = Number(await db.insertReturningId('INSERT INTO temas (eje_id, nombre) VALUES (?, ?)', [eId, t.nombre]));
      temaIds.push(tId);
      for (const s of t.subtemas) {
        const sId = Number(await db.insertReturningId('INSERT INTO subtemas (tema_id, nombre) VALUES (?, ?)', [tId, s]));
        subtemaIds.push(sId);
      }
    }
  }

  // 3. RESÚMENES CIENTÍFICOS DEMO
  const abs1Id = '33333333-3333-4333-8333-333333333301';
  const abs2Id = '33333333-3333-4333-8333-333333333302';
  const abs3Id = '33333333-3333-4333-8333-333333333303';

  const insertAbstractSql = `
    INSERT INTO abstracts (
      id, folio, user_id, titulo, eje_id, tema_id, subtema_id,
      palabras_clave, introduccion, metodos, resultados, conclusiones,
      conteo_palabras, estatus, modalidad_asignada, comentarios_comite, estatus_pago
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  await db.execute(insertAbstractSql, [
    abs1Id, 'COLMEXEPI-2027-001', ids.congresista1,
    'Vigilancia comunitaria casa por casa para detección oportuna de sarampión en Iztacalco',
    ejeIds[2], temaIds[4], subtemaIds[12],
    serializeKeywords(db.dialect, ['sarampión', 'vigilancia comunitaria', 'cercos epidemiológicos', 'cobertura vacunal']),
    '<p>El objetivo fue evaluar la efectividad de brigadas territoriales casa por casa para identificar casos sospechosos de sarampión y brechas de vacunación en tres colonias de Iztacalco.</p>',
    '<p>Estudio transversal descriptivo realizado entre enero y junio de 2026 mediante muestreo por conglomerados en 1,420 viviendas con cuestionario digital georreferenciado.</p>',
    '<p>Se entrevistó a 4,812 habitantes. La cobertura documentada de triple viral en menores de 5 años fue de 86.4%. Se identificaron 14 casos febriles exantemáticos referidos oportunamente.</p>',
    '<p>La búsqueda activa territorial incrementa la sensibilidad de la vigilancia clínica y permite dirigir cercos vacunales focalizados antes de la transmisión sostenida.</p>',
    88, 'aceptado', 'oral',
    'Excelente rigor territorial y pertinencia epidemiológica para el eje de enfermedades prevenibles. Aprobado para Presentación Oral.',
    'pendiente_pago'
  ]);

  await db.execute(insertAbstractSql, [
    abs2Id, 'COLMEXEPI-2027-002', ids.congresista1,
    'Dinámica espacio-temporal de Aedes aegypti ante islas de calor urbanas en México',
    ejeIds[1], temaIds[2], subtemaIds[6],
    serializeKeywords(db.dialect, ['Aedes aegypti', 'cambio climático', 'One Health', 'arbovirosis']),
    '<p>Analizar la correlación entre islas de calor urbanas y positividad de ovitrampas de <i>Aedes aegypti</i> bajo un enfoque <b>One Health</b>.</p>',
    '<p>Análisis ecológico multinivel 2022–2026 integrando series térmicas satelitales y lecturas semanales de 840 ovitrampas en cuatro entidades.</p>',
    '<p>Cada incremento de 1.5 °C en temperatura superficial nocturna se asoció con un aumento de 24% en la densidad de huevecillos (RR 1.24; IC95% 1.15–1.34).</p>',
    '<p>El monitoreo microclimático fortalece la anticipación vectorial y orienta intervenciones comunitarias de control larvario.</p>',
    76, 'en_revision', null, null, 'no_aplica'
  ]);

  await db.execute(insertAbstractSql, [
    abs3Id, 'COLMEXEPI-2027-003', ids.congresista2,
    'Calidad de datos del Registro Poblacional de Cáncer en unidades de primer nivel',
    ejeIds[3], temaIds[6], subtemaIds[18],
    serializeKeywords(db.dialect, ['registro de cáncer', 'calidad del dato', 'vigilancia clínica']),
    '<p>Evaluar la completitud y concordancia diagnóstica de los reportes tempranos enviados al Registro Poblacional de Cáncer durante 2025.</p>',
    '<p>Auditoría de 610 expedientes de atención primaria contrastados contra confirmación histopatológica mediante índice kappa de Cohen.</p>',
    '<p>La concordancia global fue moderada (kappa = 0.68), identificando omisiones frecuentes en fecha de inicio de síntomas y estadificación clínica.</p>',
    '<p>Se requiere capacitación continua al personal registrador y validación automatizada en la captura primaria.</p>',
    69, 'borrador', null, null, 'no_aplica'
  ]);

  // 4. AUTORES
  const insertAuthorSql = `
    INSERT INTO abstract_authors (id, abstract_id, profesion, nombre, apellidos, email, institucion, rol, es_ponente, orden)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const authorsSeed = [
    [crypto.randomUUID(), abs1Id, 'Dra.', 'Mariana Sofía', 'Méndez Ríos', 'congresista@colmexepi.org.mx', 'ESPM-INSP', 'principal', toDbBool(db.dialect, true), 1],
    [crypto.randomUUID(), abs1Id, 'Mtro.', 'Diego', 'Téllez Mora', 'dtellez@salud.cdmx.gob.mx', 'Jurisdicción Sanitaria Iztacalco', 'coautor', toDbBool(db.dialect, false), 2],
    [crypto.randomUUID(), abs2Id, 'Dra.', 'Mariana Sofía', 'Méndez Ríos', 'congresista@colmexepi.org.mx', 'ESPM-INSP', 'principal', toDbBool(db.dialect, true), 1],
    [crypto.randomUUID(), abs2Id, 'Dr.', 'Héctor', 'Solís Aguilar', 'hsolis@unam.mx', 'UNAM — Programa One Health', 'coautor', toDbBool(db.dialect, false), 2],
    [crypto.randomUUID(), abs3Id, 'Dr.', 'Alejandro', 'Vargas Paredes', 'pendiente@colmexepi.org.mx', 'Jurisdicción Sanitaria Iztacalco', 'principal', toDbBool(db.dialect, true), 1]
  ];
  for (const author of authorsSeed) {
    await db.execute(insertAuthorSql, author);
  }

  // 5. EVALUACIONES DOBLE CIEGO
  const insertReviewSql = `
    INSERT INTO abstract_reviews (
      id, abstract_id, evaluator_id, score_relevancia, score_metodologia,
      score_resultados, score_conclusiones, modalidad_sugerida, observaciones, estatus_revision
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(insertReviewSql, [
    crypto.randomUUID(), abs1Id, ids.evaluador1,
    5, 5, 4, 5, 'oral',
    'Trabajo sólido con trabajo de campo verificable y relevancia directa para control de brotes.',
    'completado'
  ]);
  await db.execute(insertReviewSql, [
    crypto.randomUUID(), abs2Id, ids.evaluador1,
    null, null, null, null, null, null, 'asignado'
  ]);
  await db.execute(insertReviewSql, [
    crypto.randomUUID(), abs2Id, ids.evaluador2,
    null, null, null, null, null, null, 'asignado'
  ]);

  // 6. PAGO DEMO Y FACTURA DEMO
  const pay1Id = '44444444-4444-4444-8444-444444444401';
  const pay2Id = '44444444-4444-4444-8444-444444444402';
  const insertPaymentSql = `
    INSERT INTO payments (
      id, folio_pago, user_id, tipo_pago, metodo_pago, monto_mxn,
      comprobante_url, referencia_externa, estatus, qr_acceso_token
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(insertPaymentSql, [
    pay1Id, 'PAG-2027-0001', ids.congresista1, 'inscripcion', 'spei', 1200.0,
    '/api/storage/comprobantes/demo-voucher-spei.pdf', 'BNET0100261201009948270', 'validado', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
  ]);
  await db.execute(insertPaymentSql, [
    pay2Id, 'PAG-2027-0002', ids.congresista2, 'inscripcion', 'spei', 1800.0,
    '/api/storage/comprobantes/demo-voucher-spei.pdf', 'BNET0100261201009948271', 'por_autorizar', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
  ]);

  await db.execute(
    `INSERT INTO billing_invoices (
      id, payment_id, rfc, razon_social, regimen_fiscal, codigo_postal,
      uso_cfdi, email_facturacion, estatus_factura
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(), pay1Id, 'MERM970412AB1', 'MARIANA SOFIA MENDEZ RIOS',
      '605', '06700', 'G03', 'congresista@colmexepi.org.mx', 'solicitada'
    ]
  );

  // 7. PROGRAMA ACADÉMICO OFICIAL (Pre-congreso 6 abr, Día 1 7 abr, Día 2 8 abr, Día 3 9 abr)
  const sessions: [string, string, string, string, string, string, string, string][] = [
    ['precongreso', '2027-04-06', '08:30', '09:00', 'Taller', 'Registro y entrega de kits de trabajo territorial', 'Comité Organizador COLMEXEPI A.C.', 'Explanada Central Utopía Mixiuhca'],
    ['precongreso', '2027-04-06', '09:00', '13:00', 'Taller', 'Taller: Registro Poblacional de Cáncer — Calidad, codificación y análisis', 'Dra. Patricia Ortega & Equipo INCan/INSP', 'Aula A — Pabellón Científico'],
    ['precongreso', '2027-04-06', '14:00', '18:00', 'Taller', 'Taller: Recolección de Datos en Campo y Georreferenciación Comunitaria', 'Mtro. Diego Téllez & Brigadas CDMX', 'Aula B + Explanada Territorial'],

    ['dia_1', '2027-04-07', '09:00', '10:00', 'Magistral', 'Inauguración y Conferencia Magistral: El futuro de la epidemiología en México', 'Dr. David Kershenobich', 'Auditorio Principal Mixiuhca'],
    ['dia_1', '2027-04-07', '10:30', '12:00', 'Simposio', 'Simposio One Health: Interfaz humano-animal-ecosistema y vigilancia integrada', 'Dra. Elena Navarro, Dr. Héctor Solís, OPS/OMS', 'Auditorio Principal Mixiuhca'],
    ['dia_1', '2027-04-07', '12:30', '13:30', 'Magistral', 'Conferencia Magistral: Salud urbana, vigilancia territorial y respuesta comunitaria en CDMX', 'Dra. Nadine Gasman', 'Auditorio Principal Mixiuhca'],
    ['dia_1', '2027-04-07', '16:00', '18:00', 'Simposio', 'Simposio: Sarampión y enfermedades prevenibles por vacunación — Estrategias de cerco', 'Dr. José Luis Díaz Ortega & Serum Institute of India', 'Salón 2 — Iztacalco'],
    ['dia_1', '2027-04-07', '18:30', '20:30', 'Cultural', 'Evento Cultural Inaugural: Música tradicional, muralismo y encuentro comunitario', 'Colectivo Cultural Iztacalco & COLMEXEPI', 'Anfiteatro Utopía Mixiuhca'],

    ['dia_2', '2027-04-08', '09:00', '10:15', 'Magistral', 'Conferencia Magistral: Sindemia de obesidad, diabetes y entornos alimentarios', 'Dr. Simón Barquera', 'Auditorio Principal Mixiuhca'],
    ['dia_2', '2027-04-08', '10:30', '12:15', 'Simposio', 'Simposio de Inteligencia Artificial: Modelos predictivos y ciencia de datos en brotes', 'Dr. Roberto Castellanos & Red Mexicana de Datos en Salud', 'Auditorio Principal Mixiuhca'],
    ['dia_2', '2027-04-08', '12:30', '14:00', 'Simposio', 'Sesión de Trabajos Libres Orales y Recorrido de Carteles Científicos', 'Comité Científico COLMEXEPI A.C.', 'Galería de Carteles y Salas 1–3'],
    ['dia_2', '2027-04-08', '16:00', '18:00', 'Taller', 'Homenaje y Mesa: Premio "Dr. Jorge Fernández de Castro" — Medicina Social y Epidemiología Crítica', 'Comité de Nominaciones (Nominación Dra. Asa Cristina Laurell)', 'Auditorio Principal Mixiuhca'],

    ['dia_3', '2027-04-09', '09:00', '10:30', 'Magistral', 'Conferencia Magistral: Formación de epidemiólogos de campo y memoria histórica institucional', 'Dr. José Luis Canales', 'Auditorio Principal Mixiuhca'],
    ['dia_3', '2027-04-09', '11:00', '12:45', 'Simposio', 'Simposio Clima y Salud: Olas de calor, arbovirosis y resiliencia comunitaria', 'Dra. Mariana Méndez & Panel Latinoamericano', 'Salón 1 — Mixiuhca'],
    ['dia_3', '2027-04-09', '13:00', '14:30', 'Magistral', 'Clausura, premiación de mejores trabajos científicos y Declaratoria Utopía Mixiuhca 2027', 'Mesa Directiva COLMEXEPI A.C.', 'Auditorio Principal Mixiuhca']
  ];

  for (const s of sessions) {
    await db.execute(
      `INSERT INTO program_sessions (dia, fecha, hora_inicio, hora_fin, tipo, titulo, ponentes, sala)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      s
    );
  }

  // 8. SESIONES DE RADAR EPIDEMIOLÓGICO (JOURNAL CLUB)
  const radarSeed = [
    [
      1,
      'Vigilancia genómica comunitaria y monitoreo en aguas residuales en la Ciudad de México',
      '2026-10-15',
      '/storage-public/radar-sesion-01.pdf',
      'https://colmexepi.org.mx/radar/sesion-01-grabacion'
    ],
    [
      2,
      'Reemergencia de sarampión en las Américas: brechas inmunitarias y cercos casa por casa',
      '2026-11-19',
      '/storage-public/radar-sesion-02.pdf',
      'https://colmexepi.org.mx/radar/sesion-02-grabacion'
    ],
    [
      3,
      'Inteligencia artificial aplicada a detección temprana de conglomerados febriles',
      '2027-01-21',
      '/storage-public/radar-sesion-01.pdf',
      'https://colmexepi.org.mx/radar/sesion-03-grabacion'
    ]
  ];
  for (const r of radarSeed) {
    await db.execute(
      `INSERT INTO radar_sessions (numero_sesion, titulo, fecha, articulo_pdf_url, grabacion_url)
       VALUES (?, ?, ?, ?, ?)`,
      r
    );
  }
}
