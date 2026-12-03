import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { readCookie, sessionCookie } from './cookies';

const tokenFormat = /^[a-f0-9]{64}\.[a-f0-9]{64}$/;

export function createCsrfProtection(secure: boolean, secret?: string) {
  const key = secret ? Buffer.from(secret, 'hex') : randomBytes(32);
  const cookieName = secure ? '__Host-ayursutra_csrf' : 'ayursutra_csrf';

  function sign(request: IncomingMessage, nonce: string) {
    const session = readCookie(request.headers.cookie, sessionCookie) ?? '';
    return createHmac('sha256', key).update(session).update('\0').update(nonce).digest('hex');
  }

  function validCookie(request: IncomingMessage, token?: string): token is string {
    if (!token || !tokenFormat.test(token)) return false;
    const [nonce, signature] = token.split('.');
    return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(sign(request, nonce), 'hex'));
  }

  function issue(request: IncomingMessage, response: ServerResponse) {
    let token = readCookie(request.headers.cookie, cookieName);
    if (!validCookie(request, token)) {
      const nonce = randomBytes(32).toString('hex');
      token = `${nonce}.${sign(request, nonce)}`;
      const attributes = ['Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=3600', ...(secure ? ['Secure'] : [])];
      response.setHeader('Set-Cookie', `${cookieName}=${token}; ${attributes.join('; ')}`);
    }
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ token }));
  }

  function accepts(request: IncomingMessage) {
    const token = readCookie(request.headers.cookie, cookieName);
    const submitted = request.headers['x-csrf-token'];
    return typeof submitted === 'string' && tokenFormat.test(submitted) && validCookie(request, token) &&
      timingSafeEqual(Buffer.from(token), Buffer.from(submitted));
  }

  return { issue, accepts };
}
