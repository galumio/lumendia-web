CREATE TABLE tiradas (
  id TEXT PRIMARY KEY,
  intencion TEXT NOT NULL CHECK (intencion IN ('amor','decision','trabajo','general')),
  pregunta TEXT NOT NULL DEFAULT '' CHECK (length(pregunta) <= 140),
  cartas TEXT NOT NULL,
  conector_idx INTEGER NOT NULL CHECK (conector_idx BETWEEN 0 AND 2),
  estado TEXT NOT NULL DEFAULT 'pendiente_pago'
    CHECK (estado IN ('pendiente_pago','confirmando','generando','lista','rechazado','error_ia')),
  precio_ars INTEGER,
  preference_id TEXT,
  pago_id TEXT,
  lectura TEXT,
  intentos_ia INTEGER NOT NULL DEFAULT 0,
  consulta_mp_en TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE pagos (
  payment_id TEXT NOT NULL UNIQUE,
  tirada_id TEXT NOT NULL REFERENCES tiradas(id),
  estado_mp TEXT NOT NULL,
  monto_centavos INTEGER,
  moneda TEXT,
  procesado INTEGER NOT NULL DEFAULT 0,
  nota TEXT,
  recibido_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX pagos_por_tirada ON pagos(tirada_id);
