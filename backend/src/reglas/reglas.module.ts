import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Repuesto } from '../repuestos/repuesto.entity';
import { Alerta } from './alerta.entity';
import { AlertasController } from './alertas.controller';
import { ReglasListener } from './reglas.listener';
import { ReglasTiempoService } from './reglas-tiempo.service';

@Module({
  imports: [TypeOrmModule.forFeature([Alerta, Repuesto])],
  controllers: [AlertasController],
  providers: [ReglasListener, ReglasTiempoService],
})
export class ReglasModule {}
