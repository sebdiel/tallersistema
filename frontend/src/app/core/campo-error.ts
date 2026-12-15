/** Parte de la orden a la que se refiere un aviso, para marcarla en rojo. */
export type CampoError =
  | 'tipo' | 'vehiculo' | 'kilometraje' | 'entrega'
  | 'mecanico' | 'diagnostico' | 'repuestos' | 'motivo' | 'motivoCambio' | 'descuento' | 'pagos';

/** El orden importa: se usa la primera regla que coincide. */
const REGLAS: [RegExp, CampoError][] = [
  [/tipo de atención antes/i, 'tipo'],
  [/seleccione el vehículo|ya tiene la orden|el vehículo no existe/i, 'vehiculo'],
  [/el kilometraje no puede/i, 'kilometraje'],
  [/fecha de entrega/i, 'entrega'],
  [/asigne un mecánico|mecánico asignado|el mecánico no existe/i, 'mecanico'],
  [/registre el diagnóstico/i, 'diagnostico'],
  [/registre los repuestos utilizados/i, 'repuestos'],
  [/motivo de la cancelación|motivo para reabrir|indique un comentario/i, 'motivo'],
  [/motivo del cambio|por qué cambia el precio/i, 'motivoCambio'],
  [/descuento/i, 'descuento'],
  [/saldo pendiente|pagos registrados|anule el (adelanto|pago)/i, 'pagos'],
];

/** Los avisos llegan como texto (del servidor o de las reglas sin conexión). */
export function campoDelError(mensaje: string | null): CampoError | null {
  return (mensaje && REGLAS.find(([patron]) => patron.test(mensaje))?.[1]) || null;
}
