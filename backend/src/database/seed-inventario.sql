-- Carga inicial de 35 repuestos compatibles por marca y modelo de vehículo
-- Adaptado al esquema real de MotoraApp (`repuestos` + `movimientos_inventario`).
-- Idempotente: si el código ya existe en el taller destino, se omite sin error.

BEGIN;

WITH destino AS (
  SELECT t.id AS taller_id, u.id AS usuario_id
  FROM talleres t
  JOIN usuarios u ON u.taller_id = t.id AND u.rol = 'ADMIN'
  WHERE t.nombre = 'Taller Demo Vinto'
  ORDER BY u.created_at ASC
  LIMIT 1
),
datos (codigo, nombre, marca_vehiculo, modelo_vehiculo, stock, unidad, precio_venta) AS (
  VALUES
    -- TOYOTA
    ('TY-COR-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Toyota', 'Corolla', 8.00, 'JUEGO', 180.00),
    ('TY-COR-FIL01', 'Filtro de Aceite Motor', 'Toyota', 'Corolla', 20.00, 'UNIDAD', 45.00),
    ('TY-COR-FIL02', 'Filtro de Aire', 'Toyota', 'Corolla', 12.00, 'UNIDAD', 65.00),
    ('TY-HIL-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Toyota', 'Hilux', 6.00, 'JUEGO', 260.00),
    ('TY-HIL-FIL01', 'Filtro de Diésel / Combustible', 'Toyota', 'Hilux', 15.00, 'UNIDAD', 95.00),
    ('TY-HIL-CRU01', 'Cruceta de Cardán', 'Toyota', 'Hilux', 5.00, 'UNIDAD', 140.00),
    ('TY-CAL-BUJ01', 'Juego de Bujías (4 unidades)', 'Toyota', 'Caldina', 10.00, 'JUEGO', 100.00),
    ('TY-CAL-GUA01', 'Guardapolvo de Palier (Lado Rueda)', 'Toyota', 'Caldina', 14.00, 'UNIDAD', 45.00),
    ('TY-NOA-ACE01', 'Aceite de Caja Automática ATF (4L)', 'Toyota', 'Noah', 8.00, 'UNIDAD', 230.00),
    ('TY-NOA-FIL01', 'Filtro de Aire de Cabina', 'Toyota', 'Noah', 9.00, 'UNIDAD', 55.00),
    ('TY-PRO-BAL01', 'Juego de Balatas de Freno Traseras', 'Toyota', 'Probox', 7.00, 'JUEGO', 150.00),
    ('TY-PRO-COR01', 'Correa de Alternador / Accesorios', 'Toyota', 'Probox', 11.00, 'UNIDAD', 70.00),

    -- SUZUKI
    ('SZ-VIT-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Suzuki', 'Grand Vitara', 6.00, 'JUEGO', 195.00),
    ('SZ-VIT-FIL01', 'Filtro de Aceite', 'Suzuki', 'Grand Vitara', 16.00, 'UNIDAD', 42.00),
    ('SZ-SWI-FIL01', 'Filtro de Aire Motor', 'Suzuki', 'Swift', 12.00, 'UNIDAD', 55.00),
    ('SZ-SWI-BUJ01', 'Bujía Iridium', 'Suzuki', 'Swift', 20.00, 'UNIDAD', 65.00),
    ('SZ-CAR-CAB01', 'Cable de Embrague', 'Suzuki', 'Carry', 5.00, 'UNIDAD', 85.00),
    ('SZ-CAR-FIL01', 'Filtro de Gasolina', 'Suzuki', 'Carry', 14.00, 'UNIDAD', 35.00),
    ('SZ-JIM-RET01', 'Retén de Rueda Delantera', 'Suzuki', 'Jimny', 8.00, 'UNIDAD', 50.00),

    -- NISSAN
    ('NS-XTR-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Nissan', 'X-Trail', 7.00, 'JUEGO', 210.00),
    ('NS-XTR-FIL01', 'Filtro de Aceite', 'Nissan', 'X-Trail', 15.00, 'UNIDAD', 45.00),
    ('NS-FRO-FIL01', 'Filtro de Aire Primario', 'Nissan', 'Frontier', 9.00, 'UNIDAD', 90.00),
    ('NS-FRO-ROT01', 'Rótula de Suspensión Inferior', 'Nissan', 'Frontier', 4.00, 'UNIDAD', 165.00),
    ('NS-TII-BOB01', 'Bobina de Encendido Individual', 'Nissan', 'Tiida', 6.00, 'UNIDAD', 240.00),
    ('NS-SEN-TER01', 'Terminal de Dirección', 'Nissan', 'Sentra', 8.00, 'UNIDAD', 95.00),

    -- HYUNDAI
    ('HY-TUC-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Hyundai', 'Tucson', 7.00, 'JUEGO', 200.00),
    ('HY-TUC-FIL01', 'Filtro de Aceite', 'Hyundai', 'Tucson', 18.00, 'UNIDAD', 40.00),
    ('HY-ACC-COR01', 'Kit Correa de Distribución', 'Hyundai', 'Accent', 3.00, 'KIT', 320.00),
    ('HY-SAN-FIL01', 'Filtro de Aire Motor', 'Hyundai', 'Santa Fe', 8.00, 'UNIDAD', 75.00),

    -- MITSUBISHI
    ('MT-L20-FIL01', 'Filtro de Aceite', 'Mitsubishi', 'L200', 12.00, 'UNIDAD', 60.00),
    ('MT-L20-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Mitsubishi', 'L200', 5.00, 'JUEGO', 245.00),
    ('MT-MON-CRU01', 'Cruceta de Cardán', 'Mitsubishi', 'Montero', 6.00, 'UNIDAD', 135.00),

    -- CHEVROLET / KIA
    ('CH-TRA-FIL01', 'Filtro de Aceite', 'Chevrolet', 'Tracker', 10.00, 'UNIDAD', 50.00),
    ('CH-SAI-BUJ01', 'Juego de Cables de Bujía', 'Chevrolet', 'Sail', 5.00, 'JUEGO', 140.00),
    ('KI-SPO-PAST01', 'Juego de Pastillas de Freno Delanteras', 'Kia', 'Sportage', 6.00, 'JUEGO', 195.00)
),
insertados AS (
  INSERT INTO repuestos (
    taller_id,
    codigo,
    nombre,
    marca_vehiculo,
    modelo_vehiculo,
    categoria,
    unidad,
    stock,
    stock_minimo,
    precio_compra,
    precio_venta,
    activo
  )
  SELECT
    dest.taller_id,
    d.codigo,
    d.nombre,
    d.marca_vehiculo,
    d.modelo_vehiculo,
    CASE
      WHEN d.nombre ~* '(pastilla|balata|freno|disco|zapata)' THEN 'FRENOS'
      WHEN d.nombre ~* 'filtro' THEN 'FILTROS'
      WHEN d.nombre ~* '(aceite|lubric|grasa|atf)' THEN 'LUBRICANTES'
      WHEN d.nombre ~* '(buj[ií]a|bobina)' THEN 'ENCENDIDO'
      WHEN d.nombre ~* '(amortiguador|r[oó]tula|terminal|bandeja|buje|espiral|muelle|resorte)' THEN 'SUSPENSION'
      WHEN d.nombre ~* '(embrague|cruceta|card[aá]n|palier|guardapolvo|caja|homocin)' THEN 'TRANSMISION'
      WHEN d.nombre ~* '(bater[ií]a|alternador|arranque|foco|fusible|sensor|rel[eé])' THEN 'ELECTRICO'
      WHEN d.nombre ~* '(radiador|refrigerante|termostato|bomba de agua|anticongelante|ventilador)' THEN 'REFRIGERACION'
      WHEN d.nombre ~* '(correa|empaque|junta|pist[oó]n|anillo|v[aá]lvula|distribuci)' THEN 'MOTOR'
      WHEN d.nombre ~* '(espejo|faro|parachoque|guardabarro|manija|puerta|parabrisas|plumilla)' THEN 'CARROCERIA'
      ELSE 'OTROS'
    END,
    d.unidad,
    d.stock,
    2.00,
    0.00,
    d.precio_venta,
    true
  FROM datos d
  CROSS JOIN destino dest
  ON CONFLICT (taller_id, codigo) DO NOTHING
  RETURNING id, taller_id, stock
)
INSERT INTO movimientos_inventario (
  taller_id,
  repuesto_id,
  tipo,
  cantidad,
  stock_resultante,
  usuario_id,
  motivo
)
SELECT
  i.taller_id,
  i.id,
  'ENTRADA',
  i.stock,
  i.stock,
  dest.usuario_id,
  'Stock inicial'
FROM insertados i
CROSS JOIN destino dest
WHERE i.stock > 0;

COMMIT;
