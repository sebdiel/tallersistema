import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateOrdenDto } from './orden.dto';

describe('Fotos opcionales de recepción', () => {
  const foto = 'data:image/jpeg;base64,/9j/AAAA';
  const errores = async (fotosRecepcion?: unknown) =>
    validate(
      plainToInstance(CreateOrdenDto, {
        vehiculoId: 'bf850d0a-333e-4ea4-89ba-209645008f07',
        problemaReportado: 'Revisión de frenos',
        kilometrajeIngreso: 100,
        ...(fotosRecepcion === undefined ? {} : { fotosRecepcion }),
      }),
    );
  it('permite recibir sin fotos y acepta hasta cinco JPEG limitados', async () => {
    expect(await errores()).toHaveLength(0);
    expect(await errores(Array(5).fill(foto))).toHaveLength(0);
  });
  it('rechaza seis fotos, contenido activo y fotos demasiado grandes', async () => {
    expect((await errores(Array(6).fill(foto))).length).toBeGreaterThan(0);
    expect(
      (await errores(['data:image/svg+xml;base64,AAAA'])).length,
    ).toBeGreaterThan(0);
    expect((await errores([foto + 'A'.repeat(180000)])).length).toBeGreaterThan(
      0,
    );
  });
});
