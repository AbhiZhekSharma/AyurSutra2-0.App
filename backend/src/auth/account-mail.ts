import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { deliverLink, prepareInbox } from './local-inbox';

export type LinkPurpose = 'reset' | 'verify' | 'verify-code';
type MailPurpose = LinkPurpose | 'doctor-invite';
type MailConfig = { mode: 'disabled' } | { mode: 'inbox' } | { mode: 'resend'; key: string; sender: string };

class ProviderRejection extends Error {
  constructor(readonly status: number) { super('Account mail delivery failed'); }
}

export function mailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  const mode = env.ACCOUNT_MAIL_MODE ?? (env.NODE_ENV === 'production' ? 'disabled' : 'inbox');
  if (mode === 'disabled') return { mode };
  if (mode === 'inbox' && env.NODE_ENV !== 'production') return { mode };
  if (mode !== 'resend') throw new Error('Invalid ACCOUNT_MAIL_MODE');
  const key = env.ACCOUNT_MAIL_API_KEY;
  const sender = env.ACCOUNT_MAIL_FROM;
  if (!key || !/^[A-Za-z0-9_-]+$/.test(key) || !sender || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(sender) || sender.length > 254) {
    throw new Error('Account mail requires a valid API credential and sender address');
  }
  return { mode, key, sender };
}

export function accountMessage(purpose: MailPurpose, link: string) {
  if (purpose === 'doctor-invite') return {
    subject: 'Your AyurSutra doctor invitation',
    text: ['Open the portal and select Doctor, then Accept doctor invitation. Enter the code below within 24 hours.',
      'पोर्टल में चिकित्सक चुनें, फिर चिकित्सक आमंत्रण स्वीकार करें और 24 घंटे के भीतर नीचे दिया गया कोड दर्ज करें।',
      '', link, '', 'Clinical access requires administrator approval.'].join('\r\n'),
  };
  if (purpose === 'verify-code') return {
    subject: 'Your AyurSutra email verification code',
    text: "Enter this code within 10 minutes. इसे 10 मिनट के भीतर दर्ज करें।\r\n\r\n" + link,
  };
  const subject = purpose === 'reset' ? 'Reset your AyurSutra password' : 'Verify your AyurSutra email';
  const hindi = purpose === 'reset' ? 'अपना आयुरसूत्र पासवर्ड रीसेट करें।' : 'अपना आयुरसूत्र ईमेल सत्यापित करें।';
  return { subject, text: [subject, hindi, '', 'Open this link within 30 minutes. यह लिंक 30 मिनट के लिए मान्य है।', link, ''].join('\r\n') };
}

export async function sendAccountEmail(config: Extract<MailConfig, { mode: 'resend' }>, email: string,
  purpose: MailPurpose, link: string, send = fetch) {
  const response = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.sender, to: [email], ...accountMessage(purpose, link) }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  await response.body?.cancel();
  if (!response.ok) throw new ProviderRejection(response.status);
}

@Injectable()
export class AccountMail implements OnModuleDestroy {
  private readonly logger = new Logger(AccountMail.name);
  private readonly config = mailConfig();
  private queue = Promise.resolve();
  private pending = 0;
  private stopping = false;
  private invitationSends = new Set<Promise<unknown>>();

  async sendDoctorInvitation(origin: string, email: string, token: string): Promise<boolean> {
    const config = this.config;
    if (config.mode === 'disabled' || this.stopping || this.pending + this.invitationSends.size >= 8) return false;
    const details = origin + '/portal\r\n\r\n' + token;
    const send = config.mode === 'inbox'
      ? prepareInbox().then(() => {
        const { subject, text } = accountMessage('doctor-invite', details);
        return deliverLink(email, subject, text);
      })
      : sendAccountEmail(config, email, 'doctor-invite', details);
    this.invitationSends.add(send);
    try {
      await send;
      return true;
    } catch (error) {
      this.logFailure('doctor-invite', 'request', error);
      return false;
    } finally {
      this.invitationSends.delete(send);
    }
  }

  async accept(origin: string, purpose: LinkPurpose, email: string, issue: () => Promise<string | undefined>,
    source: 'registration' | 'request' = 'request') {
    const config = this.config;
    if (config.mode === 'disabled' || this.stopping) throw new ServiceUnavailableException('Email delivery unavailable');
    if (config.mode === 'inbox') {
      await prepareInbox();
      const token = await issue();
      if (token) {
        const { subject, text } = accountMessage(purpose, this.link(origin, purpose, token));
        await deliverLink(email, subject, text);
      }
      return;
    }
    if (this.pending + this.invitationSends.size >= 8) throw new ServiceUnavailableException('Email delivery temporarily busy');

    // Apply the same public response before looking up the address or contacting the provider.
    this.pending++;
    this.queue = this.queue.then(async () => {
      const token = await issue();
      if (token) await sendAccountEmail(config, email, purpose, this.link(origin, purpose, token));
    }).catch(error => {
      this.logFailure(purpose, source, error);
    }).finally(() => { this.pending--; });
  }

  private logFailure(purpose: MailPurpose, source: 'registration' | 'request', error: unknown) {
    this.logger.warn({ event: 'account_mail_failed', purpose, source,
      ...(error instanceof ProviderRejection ? { providerStatus: error.status } : {}) });
  }

  async onModuleDestroy() {
    this.stopping = true;
    await Promise.allSettled([this.queue, ...this.invitationSends]);
  }

  private link(origin: string, purpose: LinkPurpose, token: string) {
    return purpose === 'verify-code' ? token : origin + '/account/' + purpose + '#' + token;
  }
}
