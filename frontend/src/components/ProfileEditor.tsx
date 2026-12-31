import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '@/lib/language';
import LoadingPanel from './LoadingPanel';
import { apiFetch } from '@/lib/api';

export type BookingStatus = 'READY' | 'PROFILE_REQUIRED' | 'GUARDIAN_REVIEW_REQUIRED';
type PatientProfile = { displayName: string; timeZone: string; phone: string | null; dateOfBirth: string | null; age: number | null; bookingStatus: BookingStatus };
type DoctorProfile = {
  displayName: string;
  credentialReference: string | null;
  specializations: string[];
  languages: string[];
  bio: string | null;
  clinicId: string | null;
  consultationMinutes: number;
  consultationFeeMinor: number | null;
  consultationFeeCurrency: string | null;
};
type Profile = PatientProfile | DoctorProfile;
const fieldClass = 'block w-full rounded border p-2';

function formText(form: FormData, name: string) {
  return String(form.get(name) ?? '').trim();
}

function formList(form: FormData, name: string) {
  return Array.from(new Set(formText(form, name).split(',').map((value) => value.trim()).filter(Boolean)));
}

export default function ProfileEditor({ role, onDisplayName }: { role: 'PATIENT' | 'DOCTOR'; onDisplayName: (name: string, timeZone?: string, bookingStatus?: BookingStatus) => void }) {
  const copy = useWorkflowCopy();
  const language = useLanguage();
  const hi = language === 'hi';
  const [profile, setProfile] = useState<Profile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const path = role === 'PATIENT' ? '/api/v1/profiles/patient' : '/api/v1/profiles/doctor';
  const patient = profile && 'timeZone' in profile ? profile : null;
  const doctor = profile && 'consultationMinutes' in profile ? profile : null;

  useEffect(() => {
    let current = true;
    apiFetch(path).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: { profile: Profile | null } = await response.json();
      if (current) {
        setProfile(data.profile);
        const patientProfile = data.profile && 'timeZone' in data.profile ? data.profile : null;
        onDisplayName(data.profile?.displayName ?? '', patientProfile?.timeZone,
          role === 'PATIENT' ? patientProfile?.bookingStatus ?? 'PROFILE_REQUIRED' : undefined);
        setState('ready');
      }
    }).catch(() => { if (current) setState('failed'); });
    return () => { current = false; };
  }, [attempt, path, role, onDisplayName]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const displayName = formText(form, 'displayName');
    const fee = formText(form, 'consultationFeeMinor');
    const body = role === 'PATIENT' ? {
      displayName,
      timeZone: formText(form, 'timeZone'),
      phone: formText(form, 'phone') || null,
      dateOfBirth: formText(form, 'dateOfBirth'),
    } : {
      displayName,
      credentialReference: formText(form, 'credentialReference') || null,
      specializations: formList(form, 'specializations'),
      languages: formList(form, 'languages'),
      bio: formText(form, 'bio') || null,
      consultationMinutes: Number(formText(form, 'consultationMinutes')),
      consultationFeeMinor: fee === '' ? null : Number(fee),
      consultationFeeCurrency: formText(form, 'consultationFeeCurrency').toUpperCase() || null,
    };
    setBusy(true);
    setMessage('');
    setSaveFailed(false);
    try {
      const response = await apiFetch(path, body, 'PUT');
      if (response.status === 400) throw new Error('Check the profile fields and try again.');
      if (response.status === 409) throw new Error('Date of birth corrections require clinic review.');
      if (!response.ok) throw new Error('Unable to save the profile. Try again.');
      const saved: Profile = await response.json();
      setProfile(saved);
      if ('timeZone' in saved) onDisplayName(saved.displayName, saved.timeZone, saved.bookingStatus);
      else onDisplayName(saved.displayName);
      setMessage('Profile saved.');
    } catch (error) {
      setSaveFailed(true);
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="space-y-3 rounded border p-3">
      <summary className="cursor-pointer font-semibold">{copy("My profile")}</summary>
      {state === 'loading' && <LoadingPanel label={copy('Loading profile…')}/>}
      {state === 'failed' && <button type="button" className="underline" onClick={() => { setState('loading'); setAttempt(attempt + 1); }}>{copy("Retry loading profile")}</button>}
      {state === 'ready' && (
        <form className="space-y-3" onSubmit={save}>
          <label className="block">{copy("Display name")}
            <input className={fieldClass} name="displayName" defaultValue={profile?.displayName} required maxLength={100} autoComplete="name"/>
          </label>
          {role === 'PATIENT' ? (
            <>
              <label className="block">{hi ? 'जन्म तिथि' : 'Date of birth'}
                <input className={fieldClass} type="date" name="dateOfBirth" defaultValue={patient?.dateOfBirth ?? ''} autoComplete="bday" required readOnly={Boolean(patient?.dateOfBirth)}/>
              </label>
              {patient?.dateOfBirth && <p>{copy('Date of birth corrections require clinic review.')}</p>}
              {patient?.age != null && <p>{hi ? 'आयु' : 'Age'} · {new Intl.NumberFormat(language, { style: 'unit', unit: 'year' }).format(patient.age)}</p>}
              <label className="block">{copy("Time zone")}
                <input className={fieldClass} name="timeZone" defaultValue={patient?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone} required placeholder="Asia/Kolkata"/>
              </label>
              <label className="block">{copy("Phone with country code (optional)")}
                <input className={fieldClass} name="phone" type="tel" defaultValue={patient?.phone ?? ''} autoComplete="tel" placeholder="+12025550119"/>
              </label>
            </>
          ) : (
            <>
              <label className="block">{copy("Credential reference (optional)")}
                <input className={fieldClass} name="credentialReference" defaultValue={doctor?.credentialReference ?? ''} maxLength={120}/>
              </label>
              <label className="block">{copy("Specializations (comma-separated)")}
                <input className={fieldClass} name="specializations" defaultValue={doctor?.specializations.join(', ') ?? ''}/>
              </label>
              <label className="block">{copy("Language codes (comma-separated)")}
                <input className={fieldClass} name="languages" defaultValue={doctor?.languages.join(', ') ?? ''} placeholder="en, hi"/>
              </label>
              <label className="block">{copy("Bio (optional)")}
                <textarea className={fieldClass} name="bio" defaultValue={doctor?.bio ?? ''} maxLength={1500}/>
              </label>
              <label className="block">{copy("Consultation duration (minutes)")}
                <input className={fieldClass} type="number" name="consultationMinutes" defaultValue={doctor?.consultationMinutes ?? 30} min={15} max={240} required/>
              </label>
              <label className="block">{copy("Consultation fee in minor units (optional)")}
                <input className={fieldClass} type="number" name="consultationFeeMinor" defaultValue={doctor?.consultationFeeMinor ?? ''} min={0} max={1000000000}/>
              </label>
              <label className="block">{copy("Fee currency code (optional)")}
                <input className={fieldClass} name="consultationFeeCurrency" defaultValue={doctor?.consultationFeeCurrency ?? ''} maxLength={3} placeholder="INR"/>
              </label>
            </>
          )}
          <button disabled={busy} className="rounded bg-emerald-700 p-2 text-white">{copy(busy ? 'Saving…' : 'Save profile')}</button>
          {message && <p className={'workflow-feedback' + (saveFailed ? ' is-error' : '')} role={saveFailed ? 'alert' : 'status'}>{copy(message)}</p>}
        </form>
      )}
    </details>
  );
}
