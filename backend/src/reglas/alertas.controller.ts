import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, In, Repository } from 'typeorm';
import {
  CurrentUser,
  Roles,
  UsuarioActual,
} from '../common/decorators/auth.decorators';
import { Rol } from '../common/enums/rol.enum';
import { tallerDe } from '../common/utils/taller.util';
import { ALERTAS_SOLO_ADMIN, Alerta } from './alerta.entity';
import { ReglasTiempoService } from './reglas-tiempo.service';

@Controller('alertas')
@Roles(Rol.ADMIN, Rol.MECANICO)
export class AlertasController {
  constructor(
    @InjectRepository(Alerta) private readonly repo: Repository<Alerta>,
    private readonly reglasTiempo: ReglasTiempoService,
  ) {}

  /** Alertas abiertas del taller, la más reciente primero. */
  @Get()
  async listar(@CurrentUser() user: UsuarioActual) {
    const tallerId = tallerDe(user);
    // Avisos que dependen del tiempo (atrasos, entregas de mañana, etc.).
    await this.reglasTiempo.revisar(tallerId);
    return this.repo.find({
      where: {
        tallerId,
        resuelta: false,
        // El mecánico no ve cobros, atrasos ni órdenes estancadas.
        ...(user.rol === Rol.ADMIN
          ? {}
          : { tipo: Not(In(ALERTAS_SOLO_ADMIN)) }),
      },
      order: { createdAt: 'DESC' },
    });
  }

  /** Descartar manualmente (p. ej. "ya avisé al cliente"). */
  @Post(':id/resolver')
  async resolver(
    @CurrentUser() user: UsuarioActual,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { affected } = await this.repo.update(
      { id, tallerId: tallerDe(user), resuelta: false },
      { resuelta: true, resueltaEn: new Date() },
    );
    if (!affected) throw new NotFoundException('Alerta no encontrada');
    return { ok: true };
  }
}
