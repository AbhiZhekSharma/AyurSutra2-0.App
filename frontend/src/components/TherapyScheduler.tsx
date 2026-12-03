import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useEffect, useState, type FormEvent } from 'react';
import LoadingPanel from './LoadingPanel';
import { useLanguage } from '@/lib/language';
import { apiFetch } from '@/lib/api';

type Slot = { startsAt: string; endsAt: string };
type Therapy = { id: string; name: string };
type Path = `/api/v1/${string}`;

export default function TherapyScheduler({ planId, busy, onSave }: {
  planId: string; busy: boolean; onSave: (path: Path, body: unknown) => Promise<boolean>;
}) {
  const copy = useWorkflowCopy();
  const hi = useLanguage() === 'hi';
  const [types, setTypes] = useState<Therapy[]>();
  const [catalogError, setCatalogError] = useState(false);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [therapyTypeId, setTherapy] = useState('');
  const [gap, setGap] = useState('0');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[]>();
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let current = true;
    apiFetch('/api/v1/catalog/therapies').then(async (response) => {
      if (!response.ok) throw new Error('Unable to load therapy configurations.');
      const catalog: Therapy[] = await response.json();
      if (current) setTypes(catalog);
    }).catch((error: Error) => { if (current) setCatalogError(true); });
    return () => { current = false; };
  }, [catalogVersion]);

  function clearSlots() {
    setSlots(undefined);
    setSelected('');
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    clearSlots();
    setLoading(true);
    setMessage('');
    try {
      const query = new URLSearchParams({ therapyTypeId, minimumGapMinutes: gap || '0' });
      if (date) {
        const start = new Date(`${date}T00:00:00`);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        query.set('from', start.toISOString());
        query.set('until', end.toISOString());
      }
      const result = await apiFetch(`/api/v1/care/${planId}/therapy-slots?${query}`);
      if (!result.ok) throw new Error('Unable to find slots. Check the date and try again.');
      const data: { slots: Slot[] } = await result.json();
      setSlots(data.slots);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function schedule() {
    const slot = slots?.find((item) => item.startsAt === selected);
    if (slot && await onSave(`/api/v1/care/${planId}/sessions`, { ...slot, therapyTypeId, minimumGapMinutes: Number(gap) })) clearSlots();
  }

  return <div className="therapy-scheduler space-y-2">
    <h4 className="font-medium">{copy("Schedule a therapy session")}</h4>
    {catalogError ? <div className="workflow-feedback is-error" role="alert">{copy('Unable to load therapy configurations.')} <button type="button" className="underline" onClick={() => { setCatalogError(false); setCatalogVersion(value => value + 1); }}>{copy('Retry')}</button></div> :
      !types ? <LoadingPanel label={hi ? 'चिकित्सा विकल्प लोड हो रहे हैं…' : 'Loading therapy options…'}/> :
      types.length === 0 && <div className="workflow-empty"><p>{hi ? 'क्लिनिक टीम ने अभी कोई चिकित्सा विकल्प नहीं जोड़ा है।' : 'No therapy options have been configured by the clinic team.'}</p></div>}
    {Boolean(types?.length) && <form className="space-y-2" onSubmit={search} aria-busy={loading}>
      <label className="block">{copy("Therapy")}<select className="block w-full rounded border p-2" required value={therapyTypeId} disabled={loading || busy} onChange={(event) => { setTherapy(event.target.value); clearSlots(); }}>
        <option value="">{copy("Choose a therapy")}</option>{types?.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select></label>
      <label className="block">{copy("Minimum gap after the previous session (minutes)")}<input className="block rounded border p-2" type="number" min={0} max={43200} value={gap} disabled={loading || busy} onChange={(event) => { setGap(event.target.value); clearSlots(); }}/></label>
      <label className="block">{copy("Search a specific date (optional)")}<input className="block rounded border p-2" type="date" value={date} disabled={loading || busy} onChange={(event) => { setDate(event.target.value); clearSlots(); }}/></label>
      <button disabled={loading || busy || !therapyTypeId} className="rounded border p-2">{copy(loading ? 'Searching…' : 'Find available times')}</button>
    </form>}
    {message && <p role="alert">{copy(message)}</p>}
    {slots?.length === 0 && <p>{copy("No matching times were found.")}</p>}
    {Boolean(slots?.length) && <>
      <label className="block">{copy("Session time")}<select className="block w-full rounded border p-2" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">{copy("Choose a time")}</option>{slots?.map((slot) => <option key={slot.startsAt} value={slot.startsAt}>{new Date(slot.startsAt).toLocaleString()}</option>)}
      </select></label>
      <button type="button" disabled={busy || !selected} className="rounded border p-2" onClick={() => void schedule()}>{copy("Schedule session")}</button>
    </>}
  </div>;
}
