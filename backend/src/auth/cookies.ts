export const sessionCookie = 'ayursutra_session';

export function readCookie(header: string | undefined, name: string): string | undefined {
  const prefix = `${name}=`;
  return header?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}
