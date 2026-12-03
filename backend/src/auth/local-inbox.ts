import { ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../config';

export function inboxDirectory() {
  return join(homedir(), '.ayursutra-inbox', process.env.NODE_ENV === 'test' ? 'test' : 'development');
}

export async function prepareInbox() {
  const { origin } = loadConfig();
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(new URL(origin).hostname)) {
    throw new ServiceUnavailableException('Email delivery unavailable');
  }
  await mkdir(inboxDirectory(), { recursive: true, mode: 0o700 });
  return origin;
}

export async function deliverLink(email: string, subject: string, text: string) {
  const message = ['From: AyurSutra <local@ayursutra.invalid>', 'To: ' + email, 'Subject: ' + subject,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit',
    '', text, ''].join('\r\n');
  await writeFile(join(inboxDirectory(), randomUUID() + '.eml'), message, { mode: 0o600, flag: 'wx' });
}
