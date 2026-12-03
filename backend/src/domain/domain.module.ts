import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth';
import { CatalogController } from './catalog';
import { ProfilesController } from './profiles';

@Module({ imports: [AuthModule], controllers: [ProfilesController, CatalogController] })
export class DomainModule {}
