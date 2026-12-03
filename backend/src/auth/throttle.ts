import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const minute = 60_000;
const maximumEntries = 10_000;
type Bucket = { count: number; expiresAt: number };

@Injectable()
export class AuthThrottle {
  private readonly buckets = new Map<string, Bucket>();
  private nextCleanup = 0;

  register(remoteAddress: string) {
    this.consume(this.key('register', remoteAddress), 12, minute);
  }

  login(remoteAddress: string, email: string) {
    this.consume(this.key('login-address', remoteAddress), 60, minute);
    this.consume(this.key('login-account', email), 5, 5 * minute);
  }

  linkRequest(purpose: string, address: string, email: string) {
    this.consume(this.key(purpose + '-address', address), 30, minute);
    this.consume(this.key(purpose + '-email', email), 5, 15 * minute);
  }

  linkConfirm(purpose: string, address: string) {
    this.consume(this.key(purpose + '-confirm', address), 60, minute);
  }

  loginSucceeded(email: string) {
    this.buckets.delete(this.key('login-account', email));
  }

  private key(scope: string, value: string) {
    return `${scope}:${createHash('sha256').update(value).digest('hex')}`;
  }

  private consume(key: string, limit: number, windowMs: number) {
    const now = performance.now();
    if (now >= this.nextCleanup) {
      for (const [entry, bucket] of this.buckets) {
        if (bucket.expiresAt <= now) this.buckets.delete(entry);
      }
      this.nextCleanup = now + minute;
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.expiresAt <= now) {
      if (!existing && this.buckets.size >= maximumEntries) this.reject(this.nextCleanup - now);
      this.buckets.set(key, { count: 1, expiresAt: now + windowMs });
      return;
    }

    if (existing.count >= limit) this.reject(existing.expiresAt - now);
    existing.count += 1;
  }

  private reject(remainingMs: number): never {
    throw new HttpException({
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: 'Too Many Requests',
      retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
