import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';

type Slot = { startsAt: string; endsAt: string };
type Appointment = Slot & { id: string; doctorId: string; status: string; closureKind: string | null; closureReason: string | null; treatmentPlan?: { id: string } | null };
type Doctor = { id: string; doctorProfile: { displayName: string; specializations: string[] } | null };
type Closure = 'CANCELLED' | 'REJECTED';
const activeStatuses = ['REQUESTED', 'CONFIRMED'];
const dateLabel = (value: string) => new Date(value).toLocaleString(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

async function request<Result>(path = '', body?: unknown): Promise<Result> {
  const response = await apiFetch(`/api/v1/appointments${path}`, body);
  if (response.status === 409) throw new Error('That time or appointment is no longer available. Refresh and try again.');
  if (!response.ok) throw new Error(`Appointment request failed (${response.status})`);
  return response.json();
}

function SlotPicker({ doctorId, appointmentId, busy, onSubmit }: {
  doctorId: string; appointmentId?: string; busy: boolean; onSubmit: (slot: Slot) => Promise<boolean>;
}) {
  const copy = useWorkflowCopy();
  const choiceId = useId();
  const [date, setDate] = useState('');
  const [choice, setChoice] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams();
    if (appointmentId) query.set('appointmentId', appointmentId);
    if (date) {
      const from = new Date(`${date}T00:00:00`);
      const until = new Date(from);
      until.setDate(until.getDate() + 1);
      query.set('from', from.toISOString());
      query.set('until', until.toISOString());
    }
    request<{ slots: Slot[] }>(`/doctors/${doctorId}/slots?${query}`).then((result) => {
      if (current) { setSlots(result.slots); setMessage(''); }
    }).catch((error: Error) => { if (current) { setSlots([]); setMessage(error.message); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [doctorId, appointmentId, date, version]);

  function reload() {
    setChoice('');
    setLoading(true);
    setVersion((previous) => previous + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slot = slots.find((item) => item.startsAt === choice);
    if (slot) {
      await onSubmit(slot);
      reload();
    }
  }

  return (
    <form className="space-y-2" onSubmit={submit}>
      <label className="block">{copy("Search a specific date (optional)")}
        <input className="block rounded border p-2" type="date" value={date} onChange={(event) => { setDate(event.target.value); setLoading(true); setChoice(''); }}/>
      </label>
      {loading ? <p role="status">{copy("Loading available times…")}</p> : message ? <p role="alert">{copy(message)} <button type="button" className="underline" onClick={reload}>{copy("Retry")}</button></p> : slots.length ? (
        <>
          <div><label className="block" htmlFor={choiceId}>{copy("Available times")}</label>
            <select id={choiceId} required className="block w-full rounded border p-2" value={choice} onChange={(event) => setChoice(event.target.value)}>
              <option value="">{copy("Choose a time")}</option>
              {slots.map((slot) => <option key={slot.startsAt} value={slot.startsAt}>{dateLabel(slot.startsAt)}</option>)}
            </select>
          </div>
          <button disabled={busy || !choice} className="rounded bg-emerald-700 p-2 text-white">{copy(appointmentId ? 'Request new time' : 'Request appointment')}</button>
        </>
      ) : <p>{copy("No available times in this search.")}</p>}
    </form>
  );
}

export default function Appointments({ role }: { role: 'PATIENT' | 'DOCTOR' }) {
  const copy = useWorkflowCopy();
  const [rows, setRows] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctor] = useState('');
  const [reschedule, setReschedule] = useState('');
  const [closing, setClosing] = useState<{ id: string; kind: Closure }>();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = useCallback(async () => {
    const [appointments, practitioners] = await Promise.all([
      request<Appointment[]>(), role === 'PATIENT' ? request<Doctor[]>('/doctors') : Promise.resolve([]),
    ]);
    setRows(appointments);
    setDoctors(practitioners);
  }, [role]);

  useEffect(() => {
    refresh().catch(() => setLoadFailed(true)).finally(() => setLoading(false));
  }, [refresh, reloadKey]);

  async function act(path: string, body: unknown) {
    setBusy(true);
    setMessage('');
    setActionFailed(false);
    try {
      await request(path, body);
      await refresh();
      setMessage('Appointment saved.');
      return true;
    } catch (error) {
      setActionFailed(true);
      setMessage((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4" aria-busy={loading || busy}>
      <h2 className="text-xl font-semibold">{copy("Appointments")}</h2>
      {loading && <p role="status">{copy("Loading appointments…")}</p>}
      {loadFailed && <div className="workflow-feedback is-error" role="alert">
        {copy('Unable to load appointments.')} <button type="button" className="underline" onClick={() => {
          setLoadFailed(false);
          setLoading(true);
          setReloadKey(key => key + 1);
        }}>{copy('Retry')}</button>
      </div>}
      {!loadFailed && role === 'PATIENT' && (
        <div className="space-y-2">
          <label className="block">{copy("Verified practitioner")}
            <select className="w-full rounded border p-2" value={doctorId} onChange={(event) => setDoctor(event.target.value)}>
              <option value="">{copy("Choose a practitioner")}</option>
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.doctorProfile?.displayName ?? (copy('Practitioner') + ' · ' + doctor.id.slice(0, 8))}</option>)}
            </select>
          </label>
          {!loading && doctors.length === 0 && <p>{copy("No verified practitioners are available.")}</p>}
          {doctorId && <SlotPicker key={doctorId} doctorId={doctorId} busy={busy} onSubmit={(slot) => act('', { doctorId, ...slot })}/>}
        </div>
      )}
      {!loading && !loadFailed && rows.length === 0 && <p>{copy("No appointments to display.")}</p>}
      {rows.map((appointment) => (
        <article key={appointment.id} className="space-y-2 rounded border p-3">
          <p>{dateLabel(appointment.startsAt)}</p>
          <p className="capitalize">{copy((appointment.closureKind ?? appointment.status).toLowerCase())}</p>
          {appointment.closureReason && <p className="break-words">{appointment.closureReason}</p>}
          {activeStatuses.includes(appointment.status) && (
            <div className="flex flex-wrap gap-3">
              {role === 'DOCTOR' && appointment.status === 'REQUESTED' && <>
                <button className="underline" disabled={busy} onClick={() => act(`/${appointment.id}/status`, { status: 'CONFIRMED' })}>{copy("Approve")}</button>
                <button className="underline" disabled={busy} onClick={() => setClosing({ id: appointment.id, kind: 'REJECTED' })}>{copy("Reject")}</button>
              </>}
              {role === 'DOCTOR' && appointment.status === 'CONFIRMED' && new Date(appointment.endsAt) <= new Date() &&
                <button className="underline" disabled={busy} onClick={() => act(`/${appointment.id}/status`, { status: 'COMPLETED' })}>{copy("Complete")}</button>}
              {!appointment.treatmentPlan && new Date(appointment.startsAt) > new Date() &&
                <button className="underline" disabled={busy} onClick={() => setReschedule(reschedule === appointment.id ? '' : appointment.id)}>{copy("Reschedule")}</button>}
              <button className="underline" disabled={busy} onClick={() => setClosing({ id: appointment.id, kind: 'CANCELLED' })}>{copy("Cancel appointment")}</button>
            </div>
          )}
          {reschedule === appointment.id && <SlotPicker key={appointment.id} doctorId={appointment.doctorId} appointmentId={appointment.id} busy={busy} onSubmit={async (slot) => {
            const saved = await act(`/${appointment.id}/reschedule`, slot);
            if (saved) setReschedule('');
            return saved;
          }}/>}
          {closing?.id === appointment.id && <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
            if (await act(`/${appointment.id}/status`, { status: closing.kind, ...(reason ? { reason } : {}) })) setClosing(undefined);
          }}>
            <label className="block">{copy(closing.kind === 'REJECTED' ? 'Reason for rejection' : 'Reason for cancellation (optional)')}
              <input className="block w-full rounded border p-2" name="reason" maxLength={500} required={closing.kind === 'REJECTED'}/>
            </label>
            <button className="rounded border p-2" disabled={busy}>{copy(closing.kind === 'REJECTED' ? 'Reject appointment' : 'Confirm cancellation')}</button>
            <button type="button" className="ml-3 underline" disabled={busy} onClick={() => setClosing(undefined)}>{copy("Keep appointment")}</button>
          </form>}
        </article>
      ))}
      {message && <p className={'workflow-feedback ' + (actionFailed ? 'is-error' : '')} role={actionFailed ? 'alert' : 'status'}>{copy(message)}</p>}
    </section>
  );
}
