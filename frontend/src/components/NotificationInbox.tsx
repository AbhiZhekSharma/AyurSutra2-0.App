import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { careLabel } from '@/lib/care-labels';
function reminderText(category:string,hi:boolean) {
  if(category==='MORNING') return hi?'सुप्रभात! आपका दिन स्वस्थ, सुरक्षित और खुशियों से भरा रहे।':'Good morning! May your day be peaceful, healthy and filled with positivity.';
  if(category==='EVENING') return hi?'शुभ संध्या! आज आपका दिन कैसा रहा?':'Good evening! How was your day?';
  return careLabel(category,hi);
}
import LoadingPanel from './LoadingPanel';
import { useLanguage } from '@/lib/language';
import { apiChangeEvent, apiFetch } from '@/lib/api';

const labels = {
  CARE_REMINDER: 'Daily care reminder',
  APPOINTMENT_REQUESTED: 'New appointment request',
  APPOINTMENT_CHANGED: 'An appointment changed',
  THERAPY_CHANGED: 'A therapy session changed',
  PRESCRIPTION_AVAILABLE: 'A prescription is available in your treatment journey',
  MEDICATION_REMINDER: 'Medication reminder',
};
type Notice = { id: string; kind: keyof typeof labels; availableAt: string; readAt: string | null; reminder?: {category: string; patientInstructions: string | null} | null };
type Inbox = { recent: Notice[]; upcoming: Notice[]; reminderLanguage?:string };

export default function NotificationInbox() {
  const copy = useWorkflowCopy();
  const language = useLanguage();
  const [inbox, setInbox] = useState<Inbox>();
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = () => setVersion((previous) => previous + 1);
    window.addEventListener(apiChangeEvent, refresh);
    return () => window.removeEventListener(apiChangeEvent, refresh);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await apiFetch('/api/v1/notifications');
        if (!response.ok) throw new Error();
        const data: Inbox = await response.json();
        if (active) { setInbox(data); setMessage(''); }
      } catch {
        if (active) setMessage('Unable to load notifications.');
      }
    }
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [version]);

  async function updateNotice(id: string, action: 'read' | 'cancel') {
    setBusy(true);
    try {
      const response = await apiFetch(`/api/v1/notifications/${id}/${action}`, {});
      if (!response.ok) throw new Error();
    } catch {
      setMessage('Unable to update the notification.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="space-y-3 rounded border p-3">
    <summary className="cursor-pointer font-semibold">{copy('Notifications')}{inbox ? ` (${inbox.recent.filter((item) => !item.readAt).length} ${copy('unread')})` : ''}</summary>
    <button type="button" className="underline" onClick={() => setVersion((previous) => previous + 1)}>{copy("Refresh notifications")}</button>
    {message && <p role="alert">{copy(message)}</p>}
    {!inbox && !message && <LoadingPanel label={copy('Loading notifications…')}/>}
    {inbox?.recent.length === 0 && <div className="workflow-empty"><Bell aria-hidden="true"/><p>{copy('No notifications yet.')}</p></div>}
    {inbox?.recent.map((notice) => <div key={notice.id} className="rounded border p-2">
      <p>{notice.reminder ? reminderText(notice.reminder.category,inbox.reminderLanguage==='hi') : copy(labels[notice.kind])}</p><p>{new Date(notice.availableAt).toLocaleString(language)}</p>
      {notice.reminder?.patientInstructions && <p className="whitespace-pre-wrap break-words">{notice.reminder.patientInstructions}</p>}
      {!notice.readAt && <button className="underline" type="button" disabled={busy} onClick={() => void updateNotice(notice.id, 'read')}>{copy("Mark as read")}</button>}
    </div>)}
    {Boolean(inbox?.upcoming.length) && <h3 className="font-medium">{copy("Upcoming reminders")}</h3>}
    {inbox?.upcoming.map((notice) => <div key={notice.id}>
      <p>{new Date(notice.availableAt).toLocaleString(language)}</p>
      <button className="underline" type="button" disabled={busy} onClick={() => void updateNotice(notice.id, 'cancel')}>{copy("Cancel reminder")}</button>
    </div>)}
  </details>;
}
