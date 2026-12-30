import { Module } from '@nestjs/common';
import { AuthModule } from './auth';
import { AccountMail } from './account-mail';
import { AccountLinkIssuer, AccountLinksController } from './account-links';

import { EmailCodeController } from './email-code';

@Module({ imports: [AuthModule], controllers: [AccountLinksController, EmailCodeController], providers: [AccountMail, AccountLinkIssuer], exports: [AccountLinkIssuer, AccountMail] })
export class AccountLinksModule {}
