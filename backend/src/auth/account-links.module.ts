import { Module } from '@nestjs/common';
import { AuthModule } from './auth';
import { AccountMail } from './account-mail';
import { AccountLinksController } from './account-links';

@Module({ imports: [AuthModule], controllers: [AccountLinksController], providers: [AccountMail] })
export class AccountLinksModule {}
