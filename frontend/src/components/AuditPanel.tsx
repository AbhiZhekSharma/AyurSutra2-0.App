import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';
import { useWorkflowCopy } from '@/lib/workflow-copy';

type Entry = { id: string; action: string; createdAt: string };

export default function AuditPanel() {
  const copy = useWorkflowCopy();
  const language = useLanguage();
  const [events, setEvents] = useState<Entry[]>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await apiFetch('/api/v1/admin/audit');
      if (!response.ok) throw new Error();
      setEvents(await response.json());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <details className="space-y-3 rounded-lg border p-3" onToggle={(event) => {
    if (event.currentTarget.open && !events && !busy && !failed) void load();
  }}>
    <summary className="cursor-pointer font-semibold">{copy('Security audit log')}</summary>
    <button type="button" className="underline" disabled={busy} onClick={() => void load()}>{copy('Refresh audit log')}</button>
    {busy && <p role="status">{copy('Loading audit events…')}</p>}
    {failed && <p role="alert">{copy('Could not load audit events.')}</p>}
    {events?.length === 0 && <p>{copy('No audit events yet.')}</p>}
    {Boolean(events?.length) && <ul className="divide-y overflow-y-auto max-h-72" tabIndex={0} aria-label={copy('Security audit log')}>
      {events?.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
        <span>{copy(entry.action)}</span>
        <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(language)}</time>
      </li>)}
    </ul>}
  </details>;
}
