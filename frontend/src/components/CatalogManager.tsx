import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { apiFetch } from '@/lib/api';

type Item = { id: string; name: string };
type Clinic = Item & { timeZone: string; rooms: Item[]; resources: Item[] };
type Therapy = Item & { phase: string; durationMinutes: number };
type Doctor = { id: string; email: string; doctorProfile: { displayName: string; clinicId: string | null } | null };
type Catalog = { clinics: Clinic[]; therapies: Therapy[]; doctors: Doctor[] };
type Path = `/api/v1/catalog/${string}`;
type FormValues = Record<string, unknown>;
const phases = ['PURVAKARMA', 'PRADHANAKARMA', 'PASCHATKARMA'];
const inputClass = 'block w-full rounded border p-2';

function field(form: FormData, name: string) {
  return String(form.get(name) ?? '').trim();
}

function CatalogForm({ path, method = 'POST', label, fields, onSaved, children }: {
  path: Path;
  method?: 'POST' | 'PUT';
  label: string;
  fields: (form: FormData) => FormValues;
  onSaved: () => void;
  children: ReactNode;
}) {
  const copy = useWorkflowCopy();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage('');
    try {
      const response = await apiFetch(path, fields(new FormData(form)), method);
      if (!response.ok) throw new Error(response.status === 409 ? 'That entry already exists.' : 'Could not save. Check the fields and retry.');
      if (method === 'POST') form.reset();
      setMessage('Saved.');
      onSaved();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={submit}>
      {children}
      <button disabled={busy} className="rounded border px-2 py-1">{busy ? copy('Saving…') : label}</button>
      {message && <p role="status">{copy(message)}</p>}
    </form>
  );
}

function NameField({ name, label }: { name?: string; label: string }) {
  const copy = useWorkflowCopy();
  return <label className="block">{copy(label)}<input className={inputClass} name="name" required maxLength={100} defaultValue={name}/></label>;
}

function ClinicFields({ clinic }: { clinic?: Clinic }) {
  const copy = useWorkflowCopy();
  return <><NameField name={clinic?.name} label={copy("Clinic name")}/><label className="block">{copy("Time zone")}<input className={inputClass} name="timeZone" required defaultValue={clinic?.timeZone} placeholder="Asia/Kolkata"/></label></>;
}

function TherapyFields({ therapy }: { therapy?: Therapy }) {
  const copy = useWorkflowCopy();
  return <><NameField name={therapy?.name} label={copy("Therapy name")}/><label className="block">{copy("Panchakarma phase")}<select className={inputClass} name="phase" defaultValue={therapy?.phase}>{phases.map((phase) => <option key={phase} value={phase}>{copy(phase)}</option>)}</select></label><label className="block">{copy("Duration (minutes)")}<input className={inputClass} name="durationMinutes" type="number" min={1} max={720} defaultValue={therapy?.durationMinutes} required/></label></>;
}

const nameValues = (form: FormData) => ({ name: field(form, 'name') });
const clinicValues = (form: FormData) => ({ ...nameValues(form), timeZone: field(form, 'timeZone') });
const therapyValues = (form: FormData) => ({ ...nameValues(form), phase: field(form, 'phase'), durationMinutes: Number(field(form, 'durationMinutes')) });

async function read<Value>(path: Path | '/api/v1/admin/doctors'): Promise<Value> {
  const response = await apiFetch(path);
  if (!response.ok) throw new Error('Unable to load clinic and therapy settings.');
  return response.json();
}

export default function CatalogManager() {
  const copy = useWorkflowCopy();
  const [catalog, setCatalog] = useState<Catalog>();
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((previous) => previous + 1);

  useEffect(() => {
    let current = true;
    Promise.all([read<Clinic[]>('/api/v1/catalog/clinics'), read<Therapy[]>('/api/v1/catalog/therapies'), read<Doctor[]>('/api/v1/admin/doctors')])
      .then(([clinics, therapies, doctors]) => {
        if (current) { setCatalog({ clinics, therapies, doctors }); setMessage(''); }
      })
      .catch(() => { if (current) setMessage('Unable to load clinic and therapy settings.'); });
    return () => { current = false; };
  }, [version]);

  return (
    <details className="space-y-4 rounded border p-3">
      <summary className="cursor-pointer font-semibold">{copy("Clinics and therapies")}</summary>
      {message && <p role="alert">{message} <button type="button" className="underline" onClick={refresh}>{copy("Retry")}</button></p>}
      {!message && !catalog && <p role="status">{copy("Loading clinic and therapy settings…")}</p>}
      {catalog && (
        <>
          <CatalogForm path="/api/v1/catalog/clinics" label={copy("Add clinic")} fields={clinicValues} onSaved={refresh}><ClinicFields/></CatalogForm>
          {catalog.clinics.map((clinic) => (
            <details key={clinic.id} className="space-y-3 rounded border p-2">
              <summary className="cursor-pointer font-medium">{clinic.name}</summary>
              <CatalogForm path={`/api/v1/catalog/clinics/${clinic.id}`} method="PUT" label={copy("Save clinic")} fields={clinicValues} onSaved={refresh}><ClinicFields clinic={clinic}/></CatalogForm>
              {(['rooms', 'resources'] as const).map((kind) => (
                <section key={kind} className="space-y-2">
                  <h3 className="font-medium">{copy(kind === 'rooms' ? 'Rooms' : 'Resources')}</h3>
                  {clinic[kind].map((item) => <CatalogForm key={item.id} path={`/api/v1/catalog/clinics/${clinic.id}/${kind}/${item.id}`} method="PUT" label={copy("Save name")} fields={nameValues} onSaved={refresh}><NameField name={item.name} label={copy(kind === 'rooms' ? 'Room name' : 'Resource name')}/></CatalogForm>)}
                  <CatalogForm path={`/api/v1/catalog/clinics/${clinic.id}/${kind}`} label={copy(kind === 'rooms' ? 'Add room' : 'Add resource')} fields={nameValues} onSaved={refresh}><NameField label={copy(kind === 'rooms' ? 'New room name' : 'New resource name')}/></CatalogForm>
                </section>
              ))}
            </details>
          ))}
          <h3 className="font-semibold">{copy("Doctor affiliations")}</h3>
          {catalog.doctors.filter((doctor) => doctor.doctorProfile).map((doctor) => (
            <CatalogForm key={doctor.id} path={`/api/v1/catalog/doctors/${doctor.id}/clinic`} method="PUT" label={copy("Save affiliation")} fields={(form) => ({ clinicId: field(form, 'clinicId') || null })} onSaved={refresh}>
              <label className="block">{copy('Clinic for')}: {doctor.doctorProfile?.displayName}<select className={inputClass} name="clinicId" defaultValue={doctor.doctorProfile?.clinicId ?? ''}><option value="">{copy("No clinic")}</option>{catalog.clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}</select></label>
            </CatalogForm>
          ))}
          <h3 className="font-semibold">{copy("Therapy configurations")}</h3>
          <CatalogForm path="/api/v1/catalog/therapies" label={copy("Add therapy")} fields={therapyValues} onSaved={refresh}><TherapyFields/></CatalogForm>
          {catalog.therapies.map((therapy) => <details key={therapy.id} className="space-y-2 rounded border p-2"><summary className="cursor-pointer">{therapy.name}</summary><CatalogForm path={`/api/v1/catalog/therapies/${therapy.id}`} method="PUT" label={copy("Save therapy")} fields={therapyValues} onSaved={refresh}><TherapyFields therapy={therapy}/></CatalogForm></details>)}
        </>
      )}
    </details>
  );
}
