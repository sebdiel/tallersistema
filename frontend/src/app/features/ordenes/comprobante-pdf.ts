import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { calcularTotales } from '../../core/costos';
import { ESTADO_INFO } from '../../core/estados';
import { OrdenTrabajo, Taller, formatoNumero } from '../../core/models';

/** PDF de texto, generado localmente: funciona con los datos offline de la orden. */
export function crearComprobantePdf(o: OrdenTrabajo, taller: Taller | null): File {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const presupuesto = !['TERMINADO', 'ENTREGADO'].includes(o.estado);
  const titulo = presupuesto ? 'PRESUPUESTO' : 'COMPROBANTE DE SERVICIO';
  const numero = formatoNumero(o.numero);
  const bs = (n: number) => Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fecha = (s: string) => new Date(s).toLocaleDateString('es-BO', { timeZone: 'America/La_Paz' });
  const totales = calcularTotales(o);
  let y = 16;
  const tabla = (head: string[], body: string[][], mantenerJunta = false) => {
    autoTable(doc, {
      startY: y, head: head.length ? [head] : undefined, body,
      margin: { left: 16, right: 16, top: 16, bottom: 20 },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, overflow: 'linebreak' },
      pageBreak: mantenerJunta ? 'avoid' : 'auto',
      headStyles: { fillColor: [36, 36, 36], textColor: 255 },
      theme: 'striped',
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  };
  doc.setProperties({ title: `${titulo} ${numero}` });
  tabla([], [[taller?.nombre ?? 'Taller mecánico', `${titulo}\n${numero}\n${fecha(o.fechaEntrega ?? o.fechaTerminado ?? o.fechaIngreso)}\n${ESTADO_INFO[o.estado].texto}`],
    [taller?.direccion ?? '', taller?.telefono ? `Tel.: ${taller.telefono}` : '']]);
  tabla(['Cliente', 'Vehículo'], [[
    [o.cliente?.nombre, o.cliente?.ciNit ? `CI/NIT: ${o.cliente.ciNit}` : '', `Tel.: ${o.cliente?.telefono ?? ''}`].filter(Boolean).join('\n'),
    [`${o.vehiculo?.placa ?? ''} - ${o.vehiculo?.marca ?? ''} ${o.vehiculo?.modelo ?? ''} ${o.vehiculo?.anio ?? ''}`,
      `Kilometraje: ${o.kilometrajeIngreso} km`, `Ingreso: ${fecha(o.fechaIngreso)}`].join('\n'),
  ]]);
  tabla(['Trabajo solicitado'], [[`Motivo de ingreso: ${o.problemaReportado}${o.diagnostico ? '\nDiagnóstico: ' + o.diagnostico : ''}`]]);
  const conceptos = [
    ...(o.repuestos ?? []).map(l => [l.repuesto?.nombre ?? 'Repuesto', String(l.cantidad), bs(l.precioUnitario), bs(l.cantidad * l.precioUnitario)]),
    ...(o.manoObra ?? []).map(l => [`Servicio: ${l.descripcion}${l.motivoCambio ? '\nCambio: ' + l.motivoCambio : ''}`, '1', bs(l.monto), bs(l.monto)]),
    ...(o.externos ?? []).map(l => [`${l.descripcion} (${l.origen === 'CLIENTE' ? 'provisto por el cliente' : 'compra externa'})${l.motivoCambio ? '\nCambio: ' + l.motivoCambio : ''}`, String(l.cantidad), bs(l.precioUnitario), bs(l.cantidad * l.precioUnitario)]),
  ];
  tabla(['Concepto', 'Cant.', 'Precio (Bs)', 'Importe (Bs)'], conceptos.length ? conceptos : [['Sin conceptos registrados', '', '', '']]);
  const resumen = [
    ['Repuestos', bs(totales.repuestos)], ['Repuestos externos', bs(totales.externos)],
    ['Servicios', bs(totales.manoObra)], ['Descuento', bs(totales.descuento)], ['TOTAL Bs', bs(totales.total)],
  ];
  if (presupuesto && o.costoEstimado != null) resumen.push(['Estimado inicial Bs', bs(o.costoEstimado)]);
  if (o.presupuestoAprobado != null && o.presupuestoAprobado !== totales.total) {
    resumen.push(['Presupuesto guardado Bs', bs(o.presupuestoAprobado)], ['Diferencia Bs', bs(totales.total - o.presupuestoAprobado)]);
  }
  if (!presupuesto) resumen.push(['Pagado Bs', bs(totales.pagado)], ['SALDO Bs', bs(totales.saldo)]);
  tabla(['Resumen', 'Bolivianos'], resumen, true);
  const pagos = (o.pagos ?? []).filter(p => !p.anulado);
  if (!presupuesto && pagos.length) tabla(['Fecha', 'Método / referencia', 'Pago (Bs)'], pagos.map(p => [fecha(p.fecha), `${p.metodo}${p.referencia ? ' / ' + p.referencia : ''}`, bs(p.monto)]));
  tabla([], [['Recibí conforme - Cliente', taller?.nombre ?? 'Taller']]);
  if (presupuesto) tabla([], [['Presupuesto referencial: el costo final puede variar según el trabajo realizado.']]);
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(80);
    doc.text('Documento de control interno. No válido como factura.', 16, 286);
    doc.text(`${i} / ${paginas}`, 194, 286, { align: 'right' });
  }
  return new File([doc.output('arraybuffer')], `${presupuesto ? 'Presupuesto' : 'Comprobante'}-${numero}.pdf`, { type: 'application/pdf' });
}
