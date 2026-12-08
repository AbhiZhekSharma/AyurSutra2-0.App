import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth';
import { CatalogController } from './catalog';
import { ProfilesController } from './profiles';
import { WellnessController } from './wellness';

@Module({ imports: [AuthModule], controllers: [ProfilesController, CatalogController, WellnessController] })
export class DomainModule {}
