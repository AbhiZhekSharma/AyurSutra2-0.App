import { Module } from '@nestjs/common';
import { AuthModule } from './auth';
import { AccountLinksController } from './account-links';

@Module({ imports: [AuthModule], controllers: [AccountLinksController] })
export class AccountLinksModule {}
