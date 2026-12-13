import { calcularTotales } from './costos';
import { OrdenTrabajo, formatoNumero } from './models';

/**
 * Enlace de WhatsApp para avisar que el vehículo está listo, con total,
 * pagado y saldo. Devuelve null si el teléfono del cliente no es válido.
 */
export function enlaceWhatsAppListo(o: OrdenTrabajo, nombreTaller?: string | null): string | null {
  const original = o.cliente?.telefono?.trim() ?? '';
  let telefono = original.replace(/[\s().-]/g, '');
  if (telefono.startsWith('00')) telefono = '+' + telefono.slice(2);
  if (/^[67]\d{7}$/.test(telefono)) telefono = '591' + telefono;
  else if (telefono.startsWith('+')) telefono = telefono.slice(1);
  if (!/^[1-9]\d{7,14}$/.test(telefono)) return null;
  const t = calcularTotales(o);
  const bs = (n: number) => n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const vehiculo = [o.vehiculo?.marca, o.vehiculo?.modelo].filter(Boolean).join(' ') || 'vehículo';
  const taller = nombreTaller ?? 'nuestro taller';
  const mensaje = [
    `Hola${o.cliente?.nombre ? ', ' + o.cliente.nombre : ''}. Su ${vehiculo}${o.vehiculo?.placa ? ' (placa ' + o.vehiculo.placa + ')' : ''} ya está listo en ${taller}.`,
    `Orden: ${formatoNumero(o.numero)}.`,
    `Total: Bs ${bs(t.total)}`,
    `Pagado: Bs ${bs(t.pagado)}`,
    `Saldo pendiente: Bs ${bs(Math.max(0, t.saldo))}`,
    'Puede pasar a recogerlo. ¡Gracias por su confianza!',
  ].join('\n');
  return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
}

/** Desplaza la página hasta el elemento con ese id (enlaces #pagos, #entrada…). */
export function irAFragmento(fragmento: string | null | undefined) {
  if (!fragmento) return;
  setTimeout(() => {
    const el = document.getElementById(fragmento);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, 80);
}
