import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/lib/language';
import { useWorkflowCopy } from '@/lib/workflow-copy';

type Session = { instructions: string | null; id: string; therapyName: string; reservation: { startsAt: string; endsAt: string; status: string } };
const dayKey = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map(value => String(value).padStart(2, '0')).join('-');

export default function TherapyAgenda({ sessions }: { sessions: Session[] }) {
  const language = useLanguage();
  const hi = language === 'hi';
  const copy = useWorkflowCopy();
  const [day, setDay] = useState(() => dayKey(new Date()));
  const visible = sessions.filter(session => dayKey(new Date(session.reservation.startsAt)) === day)
    .sort((a, b) => Date.parse(a.reservation.startsAt) - Date.parse(b.reservation.startsAt));
  const time = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  function move(offset: number) {
    const date = new Date(day + 'T12:00:00');
    date.setDate(date.getDate() + offset);
    setDay(dayKey(date));
  }
  return <section className="therapy-agenda" aria-labelledby="therapy-agenda-title">
    <h3 id="therapy-agenda-title"><CalendarDays size={19} aria-hidden="true"/>{hi ? 'चिकित्सा कैलेंडर' : 'Therapy calendar'}</h3>
    <div className="agenda-controls">
      <button type="button" aria-label={hi ? 'पिछला दिन' : 'Previous day'} onClick={() => move(-1)}><ChevronLeft aria-hidden="true"/></button>
      <input type="date" aria-label={hi ? 'चिकित्सा की तारीख' : 'Therapy date'} value={day}
        onChange={event => { if (event.target.value) setDay(event.target.value); }}/>
      <button type="button" aria-label={hi ? 'अगला दिन' : 'Next day'} onClick={() => move(1)}><ChevronRight aria-hidden="true"/></button>
      <button type="button" onClick={() => setDay(dayKey(new Date()))}>{hi ? 'आज' : 'Today'}</button>
    </div>
    <p role="status">{hi ? `${visible.length} सत्र` : `${visible.length} ${visible.length === 1 ? 'session' : 'sessions'}`}</p>
    {visible.length ? <ul>{visible.map(({ id, therapyName, reservation, instructions }) => <li key={id}>
      <strong>{therapyName}</strong>
      <span><time dateTime={reservation.startsAt}>{time.format(new Date(reservation.startsAt))}</time> – {time.format(new Date(reservation.endsAt))}</span>
      <span>{copy(reservation.status.toLowerCase())}</span>
      {instructions && <p className="basis-full whitespace-pre-wrap">{instructions}</p>}
    </li>)}</ul> : <p className="workflow-empty">{hi ? 'इस तारीख के लिए कोई चिकित्सा सत्र नहीं है।' : 'No therapy sessions on this date.'}</p>}
  </section>;
}
