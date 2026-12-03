import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';
async function request(path:string,body?:unknown,method:'POST'|'PUT'|'DELETE'='POST'){const response=await apiFetch(`/api/v1/${path}`,body,method);if(response.status===409)throw new Error('This entry changed or has an appointment. Refresh and try again.');if(!response.ok)throw new Error(`Request failed (${response.status})`);return response.status===204?undefined:response.json();}
type AvailabilityWindow = { id: string; startsAt: string; endsAt: string; timeZone: string; roomId: string | null; resourceId: string | null };
type Options = { rooms: {id: string; name: string}[]; resources: {id: string; name: string}[] };
type Doctor={id:string;email:string;active:boolean;verifiedAt:string|null};

function localInput(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function Availability() {
  const copy = useWorkflowCopy();
  const [rows, setRows] = useState<AvailabilityWindow[]>([]);
  const [options, setOptions] = useState<Options>({ rooms: [], resources: [] });
  const [editing, setEditing] = useState<AvailabilityWindow>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const refresh = useCallback(async () => {
    const [windows, choices] = await Promise.all([request('appointments/availability'), request('appointments/availability/options')]);
    setRows(windows);
    setOptions(choices);
    setLoaded(true);
  }, []);

  useEffect(() => { refresh().catch((error: Error) => setMessage(error.message)); }, [refresh]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setMessage('');
    try {
      const body = {
        startsAt: new Date(String(form.get('start'))).toISOString(),
        endsAt: new Date(String(form.get('end'))).toISOString(),
        timeZone: zone,
        roomId: form.get('room') || null,
        resourceId: form.get('resource') || null,
      };
      await request(editing ? `appointments/availability/${editing.id}` : 'appointments/availability', body, editing ? 'PUT' : 'POST');
      element.reset();
      setEditing(undefined);
      await refresh();
      setMessage('Availability saved.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: AvailabilityWindow) {
    if (!window.confirm('Remove this availability window?')) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`appointments/availability/${row.id}`, {}, 'DELETE');
      if (editing?.id === row.id) setEditing(undefined);
      await refresh();
      setMessage('Availability removed.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{copy("Availability")}</h2>
      <p>{copy('Times are shown in')}: {zone}</p>
      {!loaded && <button type="button" className="underline" onClick={() => refresh().catch((error: Error) => setMessage(error.message))}>{copy("Reload availability")}</button>}
      {loaded && <form key={editing?.id ?? 'new'} className="space-y-2" onSubmit={save}>
        <label className="block">{copy("Start")} <input className="block rounded border p-2" required name="start" type="datetime-local" defaultValue={localInput(editing?.startsAt)}/></label>
        <label className="block">{copy("End")} <input className="block rounded border p-2" required name="end" type="datetime-local" defaultValue={localInput(editing?.endsAt)}/></label>
        {(['rooms', 'resources'] as const).map((kind) => options[kind].length > 0 && (
          <label className="block" key={kind}>{copy(kind === 'rooms' ? 'Clinic room' : 'Clinic resource')}
            <select className="block w-full rounded border p-2" name={kind === 'rooms' ? 'room' : 'resource'} defaultValue={(kind === 'rooms' ? editing?.roomId : editing?.resourceId) ?? ''}>
              <option value="">{copy("None")}</option>
              {options[kind].map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
        ))}
        <button disabled={busy} className="rounded border p-2">{copy(editing ? 'Save availability' : 'Add availability')}</button>
        {editing && <button type="button" className="ml-3 underline" disabled={busy} onClick={() => setEditing(undefined)}>{copy("Cancel edit")}</button>}
      </form>}
      {loaded && !rows.length && <p>{copy("No future availability windows.")}</p>}
      {rows.map((row) => (
        <article className="space-y-1 rounded border p-2" key={row.id}>
          <p>{new Date(row.startsAt).toLocaleString()} – {new Date(row.endsAt).toLocaleString()}</p>
          {new Date(row.startsAt) > new Date() && <div className="flex gap-3">
            <button className="underline" disabled={busy} onClick={() => setEditing(row)}>{copy("Edit")}</button>
            <button className="underline" disabled={busy} onClick={() => remove(row)}>{copy("Remove")}</button>
          </div>}
        </article>
      ))}
      {message && <p role="status">{copy(message)}</p>}
    </section>
  );
}
export function AdminDoctors() {
  const copy = useWorkflowCopy();
  const [rows, setRows] = useState<Doctor[]>();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(8);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => { setRows(await request('admin/doctors')); }, []);
  useEffect(() => { refresh().catch((error: Error) => setMessage(error.message)); }, [refresh]);

  async function verify(doctor: Doctor) {
    if (!window.confirm(copy('Have you independently verified this doctor’s credentials?'))) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`admin/doctors/${doctor.id}/verify`, {});
      await refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const matches = rows?.filter((doctor) => doctor.email.toLowerCase().includes(query.trim().toLowerCase()));
  async function changeAccount(doctor: Doctor) {
    if (!window.confirm(copy(doctor.active ? 'Suspend this practitioner account and revoke its sessions?' : 'Reactivate this practitioner account?'))) return;
    setBusy(true);
    setMessage('');
    try {
      await request(`admin/users/${doctor.id}/${doctor.active ? 'suspend' : 'reactivate'}`, {});
      await refresh();
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3" aria-labelledby="doctor-verification-heading">
    <h2 id="doctor-verification-heading" className="font-semibold">{copy('Doctor verification')}</h2>
    <p className="text-sm">{copy('Verify professional credentials independently before approving.')}</p>
    <label className="block">{copy('Filter loaded doctors by email')}
      <input type="search" className="block w-full rounded-lg border p-2" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(8); }}/>
    </label>
    {!matches && !message && <p role="status">{copy('Loading doctors…')}</p>}
    {matches?.length === 0 && <p>{copy('No matching doctors.')}</p>}
    <div className="grid gap-2 sm:grid-cols-2">
      {matches?.slice(0, limit).map((doctor) => <article key={doctor.id} className="min-w-0 space-y-1 rounded-lg border p-3">
        <p className="break-words text-sm font-medium">{doctor.email}</p>
        <p className="text-sm">{copy(!doctor.active ? 'Suspended' : doctor.verifiedAt ? 'Verified' : 'Not verified')}</p>
        {doctor.active && !doctor.verifiedAt && <button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={() => void verify(doctor)}>{copy('Verify doctor')}</button>}
        <button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={() => void changeAccount(doctor)}>{copy(doctor.active ? 'Suspend account' : 'Reactivate account')}</button>
      </article>)}
    </div>
    {matches && matches.length > limit && <button type="button" className="underline" onClick={() => setLimit(limit + 8)}>{copy('Show more doctors')}</button>}
    {message && <p role="alert">{copy(message)}</p>}
  </section>;
}
