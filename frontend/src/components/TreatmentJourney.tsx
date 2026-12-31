import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useEffect, useState, type FormEvent } from 'react';
import LoadingPanel from './LoadingPanel';
import TherapyAgenda from './TherapyAgenda';
import { apiFetch } from '@/lib/api';
import TherapyScheduler from './TherapyScheduler';
import { CareReminders } from './CareReminders';
import { careLabel } from '@/lib/care-labels';
import { useLanguage } from '@/lib/language';

const phases = [
  ['PURVAKARMA', 'Purvakarma · Preparation'],
  ['PRADHANAKARMA', 'Pradhanakarma · Main treatment'],
  ['PASCHATKARMA', 'Paschatkarma · Follow-up care'],
] as const;
type Path = `/api/v1/${string}`;
type Plan = {
  id: string; appointmentId: string; title: string; appointment: { status: string;patient: { carePreferences: {zone: string} | null; displayName?: string; age?: number | null } };
  preparationInstructions: string | null;
  therapyInstructions: string | null;
  recoveryInstructions: string | null;
  restrictions: string | null;
  activities: { id: string; title: string; localDate: string; category:string; skippedAt:string|null; completedAt: string | null }[];
  milestones: { id: string; phase: string; title: string; completedAt: string | null }[];
  symptoms: { id: string; description: string; createdAt: string }[];
  sessions: { id: string; phase: string; therapyName: string; reservation: { startsAt: string; endsAt: string; status: string } }[];
  observations: { id: string; title: string; narrative: string; createdAt: string }[];
  prescriptions: { id: string; medication: string; dose: string; instructions: string; createdAt: string }[];
};
function phaseText(plan: Plan, phase: string) {
  if (phase === 'PURVAKARMA') return plan.preparationInstructions;
  if (phase === 'PRADHANAKARMA') return plan.therapyInstructions;
  if (phase === 'PASCHATKARMA') return plan.recoveryInstructions;
  return null;
}
type Appointment = { id: string; patientId: string; startsAt: string; status: string; counterpartName: string | null };

async function request<Result>(path: Path, body?: unknown, method: 'POST' | 'PUT' = 'POST'): Promise<Result> {
  const response = await apiFetch(path, body, method);
  if (response.status === 409) throw new Error('The treatment plan changed. Refresh and try again.');
  if (!response.ok) throw new Error('Unable to complete the treatment journey request.');
  return response.json();
}

export default function TreatmentJourney({ role, patientSection }: { role: 'PATIENT' | 'DOCTOR'; patientSection?: 'records' | 'activities' }) {
  const copy = useWorkflowCopy();
  const language = useLanguage();
  const [plans, setPlans] = useState<Plan[]>();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.all([
      request<Plan[]>('/api/v1/care'),
      role === 'DOCTOR' ? request<Appointment[]>('/api/v1/appointments') : Promise.resolve([]),
    ]).then(([journeys, visits]) => {
      if (current) { setPlans(journeys); setAppointments(visits); }
    }).catch((error: Error) => { if (current) { setFailed(true); setMessage(error.message); } });
    return () => { current = false; };
  }, [role, version]);

  async function save(path: Path, body: unknown, method: 'POST' | 'PUT' = 'POST') {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await request(path, body, method);
      setVersion((previous) => previous + 1);
      setMessage('Saved.');
      return true;
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function submit(path: Path, method: 'POST' | 'PUT' = 'POST') {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (await save(path, Object.fromEntries(new FormData(form)), method) && method === 'POST') form.reset();
    };
  }

  const eligible = appointments.filter((appointment) =>
    ['CONFIRMED', 'COMPLETED'].includes(appointment.status) && !plans?.some((plan) => plan.appointmentId === appointment.id));
  const field = 'block w-full rounded border p-2';

  return (
    <section className="care-workspace space-y-4" data-patient-section={patientSection}>
      <h2 className="text-xl font-semibold">{patientSection === 'records' ? (language === 'hi' ? 'चिकित्सा रिकॉर्ड' : 'Medical records') : patientSection === 'activities' ? (language === 'hi' ? 'दैनिक गतिविधियाँ' : 'Daily activities') : copy("Treatment journey")}</h2>
      {plans && !patientSection && <TherapyAgenda sessions={plans.flatMap(plan => plan.sessions.map(session => ({ ...session, instructions: phaseText(plan, session.phase) })))}/>}
      {message ? <p className={'workflow-feedback ' + (failed ? 'is-error' : '')} role={failed ? 'alert' : 'status'}>{copy(message)}</p> :
        !plans && <LoadingPanel label={copy('Loading treatment plans…')}/>}
      <button type="button" className="underline" onClick={() => { setMessage(''); setFailed(false); setVersion((previous) => previous + 1); }}>{copy("Refresh treatment journey")}</button>
      {plans?.length === 0 && <p>{copy("No treatment plans yet.")}</p>}
      {role === 'DOCTOR' && eligible.length > 0 && (
        <form className="space-y-2" onSubmit={submit('/api/v1/care')}>
          <label className="block">{copy("Appointment")}<select className={field} name="appointmentId" required><option value="">{copy("Choose appointment")}</option>{eligible.map((visit) => <option key={visit.id} value={visit.id}>{new Date(visit.startsAt).toLocaleString(language)} · {visit.counterpartName ?? visit.id.slice(0, 8)}</option>)}</select></label>
          <label className="block">{copy("Plan title")}<input className={field} name="title" required maxLength={160}/></label>
          <button className="rounded border p-2" disabled={busy}>{copy("Create plan")}</button>
        </form>
      )}
      {plans?.map((plan) => {
        const writable = ['CONFIRMED', 'COMPLETED'].includes(plan.appointment.status);
        const consultation = appointments.find(visit => visit.id === plan.appointmentId);
        const followUps = consultation ? appointments.filter(visit => visit.patientId === consultation.patientId &&
          visit.status === 'CONFIRMED' && Date.parse(visit.startsAt) > Date.now() &&
          Date.parse(visit.startsAt) >= Date.parse(consultation.startsAt)) : [];
        const patientToday = new Intl.DateTimeFormat('en-CA',{timeZone:plan.appointment.patient.carePreferences?.zone??'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        return <article key={plan.id} className="care-plan space-y-3 rounded border p-3">
          <h3 className="font-semibold">{plan.title}</h3>
          {plan.restrictions && <p>{language==='hi'?'देखभाल संबंधी प्रतिबंध':'Care restrictions'} · {plan.restrictions}</p>}
          {role === 'DOCTOR' && plan.appointment.patient.displayName && <p>{plan.appointment.patient.displayName}
            {plan.appointment.patient.age != null && <> · {new Intl.NumberFormat(language, { style: 'unit', unit: 'year' }).format(plan.appointment.patient.age)}</>}
          </p>}
          {role==='DOCTOR' && writable && <>
            <details><summary>{language === 'hi' ? 'योजना का नाम बदलें' : 'Rename treatment plan'}</summary>
              <form onSubmit={submit(`/api/v1/care/${plan.id}/title`, 'PUT')}>
                <label>{copy('Plan title')}<input key={plan.title} className={field} name="title" required maxLength={160} defaultValue={plan.title}/></label>
                <button disabled={busy}>{language === 'hi' ? 'नाम सहेजें' : 'Save title'}</button>
              </form>
            </details>
            <details><summary>{language==='hi'?'प्रतिबंध बदलें':'Update care restrictions'}</summary>
              <form onSubmit={submit(`/api/v1/care/${plan.id}/restrictions`)}><label>{language==='hi'?'संशोधित प्रतिबंध':'Revised restrictions'}<textarea required name="description" maxLength={2000} defaultValue={plan.restrictions??''}/></label>
                <button disabled={busy}>{language==='hi'?'सहेजें और अनुस्मारक रद्द करें':'Save and cancel pending plan reminders'}</button></form>
            </details>
            <CareReminders doctor planId={plan.id} sources={[
              { category: 'CONDITION_CARE', id: plan.id, label: careLabel('CONDITION_CARE', language === 'hi') },
              ...plan.activities.filter(a=>!a.completedAt&&!a.skippedAt).map(a=>({category:a.category,id:a.id,label:a.title})),
              ...plan.prescriptions.map(p=>({category:'MEDICATION',id:p.id,label:p.medication})),
              ...plan.sessions.filter(s=>s.reservation.status==='CONFIRMED').map(s=>({category:'THERAPY',id:s.id,label:s.therapyName})),
              ...plan.observations.map(o=>({category:'REPORT',id:o.id,label:o.title})),
              ...(plan.preparationInstructions?[{category:'PREPARATION',id:plan.id,label:careLabel('PREPARATION',language==='hi')}]:[]),
              ...(plan.recoveryInstructions?[{category:'RECOVERY',id:plan.id,label:careLabel('RECOVERY',language==='hi')}]:[]),
              ...followUps.map(visit => ({ category: 'FOLLOW_UP', id: visit.id,
                label: careLabel('FOLLOW_UP', language === 'hi') + ' · ' + new Date(visit.startsAt).toLocaleString(language) })),
            ]}/>
          </>}
          <section className="space-y-2 plan-activities">
            <h4>{language === 'hi' ? 'दैनिक गतिविधियाँ' : 'Daily activities'}</h4>
            {plan.activities.length === 0 && <p>{language === 'hi' ? 'अभी कोई गतिविधि निर्धारित नहीं है।' : 'No activities assigned yet.'}</p>}
            {plan.activities.map(activity => <div key={activity.id}>
              <time dateTime={activity.localDate.slice(0, 10)}>{new Date(activity.localDate).toLocaleDateString(language, { timeZone: 'UTC' })}</time>
              {' · '}{activity.title}{' · '}{activity.skippedAt ? (language==='hi'?'छोड़ा गया':'Skipped') : copy(activity.completedAt ? 'Completed' : 'Pending')}
              {!activity.completedAt && !activity.skippedAt && activity.localDate.slice(0,10)<patientToday && <span> · {language==='hi'?'समय बीत गया':'Past due'}</span>}
              {role === 'PATIENT' && writable && !activity.completedAt && !activity.skippedAt && <>
                <button disabled={busy} onClick={() => void save(`/api/v1/care/${plan.id}/activities/${activity.id}/complete`, {})}>{copy('Mark complete')}</button>
                <button disabled={busy} onClick={() => void save(`/api/v1/care/${plan.id}/activities/${activity.id}/skip`, {})}>{language==='hi'?'छोड़ें':'Skip activity'}</button>
              </>}
            </div>)}
            {role === 'DOCTOR' && writable && <form onSubmit={submit(`/api/v1/care/${plan.id}/activities`)}>
              <label>{language === 'hi' ? 'गतिविधि' : 'Activity'}<input className={field} name="title" required maxLength={160}/></label>
              <label>{language==='hi'?'गतिविधि का प्रकार':'Activity type'}<select name="category">{['ACTIVITY','YOGA','VYAYAM','PRANAYAMA','AHARA','VIHARA','DINACHARYA','HYDRATION'].map(k=><option key={k} value={k}>{careLabel(k,language==='hi')}</option>)}</select></label>
              <label>{language === 'hi' ? 'रोगी की स्थानीय तारीख' : 'Patient-local date'}<input className={field} type="date" name="localDate" required/></label>
              <button disabled={busy}>{language === 'hi' ? 'गतिविधि निर्धारित करें' : 'Assign activity'}</button>
            </form>}
          </section>
          {plan.milestones.length > 0 && <progress className="wellness-progress" value={plan.milestones.filter((milestone) => milestone.completedAt).length} max={plan.milestones.length} aria-label={copy('Treatment journey')}/>}
          <p>{language === 'hi'
            ? `${plan.milestones.length} में से ${plan.milestones.filter((milestone) => milestone.completedAt).length} पड़ाव पूरे हुए`
            : `${plan.milestones.filter((milestone) => milestone.completedAt).length} of ${plan.milestones.length} milestones completed`}</p>
          {!writable && <p>{copy("This journey is read-only because its appointment is closed.")}</p>}
          {phases.map(([phase, label]) => <section key={phase} className="space-y-2 rounded-r-lg border-l-4 border-emerald-600 bg-emerald-50 p-3">
            <h4 className="font-medium">{copy(label)}</h4>
            {phaseText(plan, phase) && <p className="whitespace-pre-wrap">{phaseText(plan, phase)}</p>}
            {role === 'DOCTOR' && writable && <details>
              <summary>{language === 'hi' ? 'निर्देश संपादित करें' : 'Edit phase instructions'}</summary>
              <form key={phaseText(plan, phase) ?? ''} onSubmit={submit(`/api/v1/care/${plan.id}/instructions`)}>
                <input type="hidden" name="phase" value={phase}/>
                <label>{copy(label)} · {language === 'hi' ? 'निर्देश' : 'Instructions'}
                  <textarea name="description" required maxLength={2000} className={field} defaultValue={phaseText(plan, phase) ?? ''}/>
                </label>
                <button disabled={busy}>{language === 'hi' ? 'निर्देश सहेजें' : 'Save instructions'}</button>
              </form>
            </details>}
            {plan.sessions.filter((session) => session.phase === phase).map((session) => <div key={session.id} className="space-y-1">
              <p>{session.therapyName} · {new Date(session.reservation.startsAt).toLocaleString(language)} · {copy(session.reservation.status.toLowerCase())}</p>
              {role === 'DOCTOR' && writable && session.reservation.status === 'CONFIRMED' && <>
                {new Date(session.reservation.endsAt) <= new Date() && <button className="mr-3 underline" type="button" disabled={busy} onClick={() => void save(`/api/v1/care/${plan.id}/sessions/${session.id}/status`, { status: 'COMPLETED' })}>{copy("Complete session")}</button>}
                <button className="underline" type="button" disabled={busy} onClick={() => void save(`/api/v1/care/${plan.id}/sessions/${session.id}/status`, { status: 'CANCELLED' })}>{copy("Cancel session")}</button>
              </>}
            </div>)}
            {plan.milestones.filter((milestone) => milestone.phase === phase).map((milestone) => <div key={milestone.id}>
              <p className="clinical-record break-words">{milestone.title} · {copy(milestone.completedAt ? 'Completed' : 'Pending')}</p>
              {role === 'DOCTOR' && writable && !milestone.completedAt && <button type="button" className="underline" disabled={busy} onClick={() => void save(`/api/v1/care/${plan.id}/milestones/${milestone.id}/complete`, {})}>{copy("Mark complete")}</button>}
            </div>)}
          </section>)}
          {role === 'DOCTOR' && writable && <TherapyScheduler planId={plan.id} busy={busy} onSave={save}/>}
          {writable && (role === 'DOCTOR' ? (
            <form className="space-y-2" onSubmit={submit(`/api/v1/care/${plan.id}/milestones`)}>
              <label className="block">{copy("Phase")}<select className={field} name="phase">{phases.map(([phase, label]) => <option key={phase} value={phase}>{copy(label)}</option>)}</select></label>
              <label className="block">{copy("Milestone")}<input className={field} name="title" required maxLength={160}/></label>
              <button className="rounded border p-2" disabled={busy}>{copy("Add milestone")}</button>
            </form>
          ) : (
            <form className="space-y-2" onSubmit={submit(`/api/v1/care/${plan.id}/symptoms`)}>
              <label className="block">{copy("Report symptoms")}<textarea className={field} name="description" required maxLength={2000}/></label>
              <button className="rounded border p-2" disabled={busy}>{copy("Submit report")}</button>
            </form>
          ))}
          <h4 className="font-medium">{copy("Symptom reports")}</h4>
          {plan.symptoms.length ? plan.symptoms.map((report) => <p className="break-words" key={report.id}>{report.description}</p>) : <p>{copy("No reports yet.")}</p>}
          <details className="space-y-3 rounded border p-2 plan-records" open={patientSection === 'records' || undefined}>
            <summary className="cursor-pointer font-medium">{copy("Shared clinical records and prescriptions")}</summary>
            {patientSection === 'records' && plan.observations.length === 0 && plan.prescriptions.length === 0 &&
              <p>{language === 'hi' ? 'इस योजना में अभी कोई रिकॉर्ड साझा नहीं किया गया है।' : 'Your doctor hasn’t shared any records for this plan yet.'}</p>}
            <h4 className="font-medium">{copy("Observations")}</h4>
            {plan.observations.length === 0 && <p>{copy("No shared observations yet.")}</p>}
            {plan.observations.map((record) => <div key={record.id} className="clinical-record break-words">
              <p className="font-medium">{record.title}</p><p className="whitespace-pre-wrap">{record.narrative}</p>
              <p>{new Date(record.createdAt).toLocaleDateString()}</p>
            </div>)}
            <h4 className="font-medium">{copy("Prescriptions")}</h4>
            {plan.prescriptions.length === 0 && <p>{copy("No prescriptions yet.")}</p>}
            {plan.prescriptions.map((record) => <div key={record.id} className="clinical-record break-words">
              <p className="font-medium">{record.medication}</p><p>{copy('Dose')}: {record.dose}</p>
              <p className="whitespace-pre-wrap">{record.instructions}</p><p>{new Date(record.createdAt).toLocaleDateString()}</p>
              {role === 'PATIENT' && <form className="space-y-2" onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const date = new Date(String(new FormData(form).get('remindAt')));
                if (Number.isNaN(+date)) return;
                if (await save('/api/v1/notifications/medication-reminders', { prescriptionId: record.id, remindAt: date.toISOString() })) form.reset();
              }}>
                <label className="block">{copy("In-app reminder time")}<input className={field} type="datetime-local" name="remindAt" required/></label>
                <button className="rounded border p-2" disabled={busy}>{copy("Set reminder")}</button>
              </form>}
            </div>)}
            {role === 'DOCTOR' && writable && <>
              <form className="space-y-2" onSubmit={submit(`/api/v1/care/${plan.id}/observations`)}>
                <label className="block">{copy("Observation title")}<input className={field} name="title" required maxLength={160}/></label>
                <label className="block">{copy("Observation shared with the patient")}<textarea className={field} name="narrative" required maxLength={4000}/></label>
                <button className="rounded border p-2" disabled={busy}>{copy("Share observation")}</button>
              </form>
              <form className="space-y-2" onSubmit={async event=>{
                event.preventDefault();
                const form=event.currentTarget;
                const data=new FormData(form);
                const start=String(data.get('courseStart')), end=String(data.get('courseEnd'));
                if((start||end) && !(start && end && new Date(start)<new Date(end))){
                  setFailed(true); setMessage(language==='hi'?'आरंभ और उसके बाद की समाप्ति दर्ज करें।':'Enter both course dates with the end after the start.'); return;
                }
                for(const [key,value] of [['courseStart',start],['courseEnd',end]]) {
                  if(value)data.set(key,new Date(value).toISOString()); else data.delete(key);
                }
                if(await save(`/api/v1/care/${plan.id}/prescriptions`,Object.fromEntries(data)))form.reset();
              }}>
                <label className="block">{language==='hi'?'निर्धारित अवधि आरंभ (वैकल्पिक)':'Course start (optional)'}<input className={field} name="courseStart" type="datetime-local"/></label>
                <label className="block">{language==='hi'?'निर्धारित अवधि समाप्ति (वैकल्पिक)':'Course end (optional)'}<input className={field} name="courseEnd" type="datetime-local"/></label>
                <label className="block">{copy("Medication")}<input className={field} name="medication" required maxLength={160}/></label>
                <label className="block">{copy("Dose")}<input className={field} name="dose" required maxLength={160}/></label>
                <label className="block">{copy("Instructions")}<textarea className={field} name="instructions" required maxLength={1500}/></label>
                <button className="rounded border p-2" disabled={busy}>{copy("Record prescription")}</button>
              </form>
            </>}
          </details>
        </article>;
      })}
    </section>
  );
}
