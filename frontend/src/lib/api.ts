let pendingCsrfToken: Promise<string> | undefined;
export const apiChangeEvent = 'ayursutra:api-change';
export const apiSessionEvent = 'ayursutra:session-expired';

function checkSession(response: Response, path: string) {
  if (response.status === 401 && !path.startsWith('/api/v1/auth/')) window.dispatchEvent(new Event(apiSessionEvent));
  return response;
}

export const connectionMessage = 'Care services are temporarily unavailable. Check your connection and try again.';
const temporaryStatuses = [502, 503, 504];

async function connect(path: string, options: RequestInit, safeToRetry = false): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(path, options);
      if (!temporaryStatuses.includes(response.status) || !safeToRetry || attempt > 0) return response;
    } catch {
      if (!safeToRetry || attempt > 0 || options.signal?.aborted) throw new Error(connectionMessage);
    }
    await new Promise(resolve => setTimeout(resolve, 650));
  }
}

function getCsrfToken() {
  pendingCsrfToken ??= connect('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000) }, true)
    .then(async (response) => {
      if (temporaryStatuses.includes(response.status)) throw new Error(connectionMessage);
      if (!response.ok) throw new Error('Unable to prepare a secure request. Try again.');
      const { token }: { token: unknown } = await response.json();
      if (typeof token !== 'string' || !token) throw new Error('Unable to prepare a secure request. Try again.');
      return token;
    })
    .finally(() => { pendingCsrfToken = undefined; });
  return pendingCsrfToken;
}

export async function apiFetch(path: `/api/v1/${string}`, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST') {
  if (body === undefined) return checkSession(await connect(path, { credentials: 'same-origin', signal: AbortSignal.timeout(15000) }, true), path);

  const token = await getCsrfToken();
  const response = await connect(path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  if (response.ok && !path.startsWith('/api/v1/auth/') && path !== '/api/v1/ayurai/ask') window.dispatchEvent(new Event(apiChangeEvent));
  return checkSession(response, path);
}
