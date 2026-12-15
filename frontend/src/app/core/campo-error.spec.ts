import { campoDelError } from './campo-error';

describe('campoDelError', () => {
  const casos: [string, ReturnType<typeof campoDelError>][] = [
    ['Seleccione el tipo de atención antes de abrir la orden', 'tipo'],
    ['Seleccione el vehículo', 'vehiculo'],
    ['El vehículo 1001TST ya tiene la orden OT-0001 abierta', 'vehiculo'],
    ['El kilometraje no puede ser menor al último registrado (500 km)', 'kilometraje'],
    ['La fecha de entrega no puede ser anterior a hoy', 'entrega'],
    ['Asigne un mecánico antes de iniciar el trabajo', 'mecanico'],
    ['Registre el diagnóstico antes de iniciar la reparación', 'diagnostico'],
    ['Registre los repuestos utilizados o confirme que no se usaron repuestos', 'repuestos'],
    ['Indique el motivo de la cancelación', 'motivo'],
    ['Saldo pendiente de Bs 50.00: para entregar a crédito indique un comentario', 'motivo'],
    ['Explique por qué cambia el precio (el cliente ya aprobó el presupuesto)', 'motivoCambio'],
    ['Con ese descuento el total quedaría por debajo de lo ya pagado (Bs 10.00)', 'descuento'],
    ['El cliente tiene un saldo pendiente de Bs 50.00. Registre el pago antes de entregar', 'pagos'],
    ['La orden tiene pagos registrados. Anúlelos antes de cancelar', 'pagos'],
    ['No hay conexión con el servidor', null],
  ];
  for (const [mensaje, campo] of casos) {
    it(`${campo ?? 'ninguno'}: ${mensaje}`, () => expect(campoDelError(mensaje)).toBe(campo));
  }
});
