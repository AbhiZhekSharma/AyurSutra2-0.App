let pendingCsrfToken: Promise<string> | undefined;
export const apiChangeEvent = 'ayursutra:api-change';
export const apiSessionEvent = 'ayursutra:session-expired';

function checkSession(response: Response, path: string) {
  if (response.status === 401 && !path.startsWith('/api/v1/auth/')) window.dispatchEvent(new Event(apiSessionEvent));
  return response;
}

function getCsrfToken() {
  pendingCsrfToken ??= fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000) })
    .then(async (response) => {
      if (!response.ok) throw new Error('Unable to prepare a secure request. Try again.');
      const { token }: { token: unknown } = await response.json();
      if (typeof token !== 'string' || !token) throw new Error('Unable to prepare a secure request. Try again.');
      return token;
    })
    .finally(() => { pendingCsrfToken = undefined; });
  return pendingCsrfToken;
}

export async function apiFetch(path: `/api/v1/${string}`, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST') {
  if (body === undefined) return checkSession(await fetch(path, { credentials: 'same-origin', signal: AbortSignal.timeout(15000) }), path);

  const token = await getCsrfToken();
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  if (response.ok && !path.startsWith('/api/v1/auth/')) window.dispatchEvent(new Event(apiChangeEvent));
  return checkSession(response, path);
}
