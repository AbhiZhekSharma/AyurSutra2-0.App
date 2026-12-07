import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDays, ClipboardList, FileText, Sprout } from 'lucide-react';
import { apiChangeEvent, apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

type Appointment = { startsAt: string; status: string; counterpartName: string | null };
type DailyCare = { todayActivities: { id: string; title: string; completedAt: string | null; skippedAt: string | null }[] };
type Progress = { milestoneCount: number; completedMilestones: number };

async function load<T>(path: `/api/v1/${string}`): Promise<T> {
  const response = await apiFetch(path);
  if (!response.ok) throw new Error();
  return response.json();
}

export default function PatientOverview({ name }: { name?: string }) {
  const language = useLanguage();
  const hi = language === 'hi';
  const t = (english: string, hindi: string) => hi ? hindi : english;
  const [data, setData] = useState<{ appointments: Appointment[]; care: DailyCare; progress: Progress }>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener(apiChangeEvent, refresh);
    return () => window.removeEventListener(apiChangeEvent, refresh);
  }, []);
  useEffect(() => {
    let current = true;
    Promise.all([
      load<Appointment[]>('/api/v1/appointments'),
      load<DailyCare>('/api/v1/notifications/care'),
      load<Progress>('/api/v1/dashboard/summary'),
    ]).then(([appointments, care, progress]) => {
      if (current) { setData({ appointments, care, progress }); setError(false); }
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [revision]);

  const next = data?.appointments
    .filter(visit => ['CONFIRMED', 'REQUESTED'].includes(visit.status) && Date.parse(visit.startsAt) > Date.now())
    .sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt))[0];
  const activities = data?.care.todayActivities;
  const progress = data?.progress;
  const loading = t('Loading…', 'लोड हो रहा है…');
  const cards: {title: string; icon: typeof CalendarDays; target: string; link: string; content?: ReactNode}[] = [
    { title: t('Next appointment', 'अगला अपॉइंटमेंट'), icon: CalendarDays, target: 'portal-appointments', link: t('Manage appointments', 'अपॉइंटमेंट प्रबंधित करें'), content: next ?
      <><strong>{next.counterpartName ?? t('Consultation', 'परामर्श')}</strong><time dateTime={next.startsAt}>{new Date(next.startsAt).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })}</time><p>{next.status === 'CONFIRMED' ? t('Confirmed', 'पुष्ट') : t('Awaiting confirmation', 'पुष्टि बाकी है')}</p></> :
      data && t('No upcoming appointments.', 'कोई आगामी अपॉइंटमेंट नहीं है।') },
    { title: t('Today’s care', 'आज की देखभाल'), icon: ClipboardList, target: 'portal-daily', link: t('View care activities', 'देखभाल गतिविधियाँ देखें'), content: activities?.length ?
      <><p>{activities.filter(activity => activity.completedAt).length} / {activities.length} {t('completed', 'पूरी हुईं')}</p><ul>{activities.slice(0, 3).map(activity => <li key={activity.id}>{activity.title}</li>)}</ul></> :
      data && t('No activities assigned for today.', 'आज कोई गतिविधि निर्धारित नहीं है।') },
    { title: t('Panchakarma progress', 'पंचकर्म की प्रगति'), icon: Sprout, target: 'portal-journey', link: t('View treatment journey', 'उपचार यात्रा देखें'), content: progress?.milestoneCount ?
      <><p>{progress.completedMilestones} / {progress.milestoneCount} {t('milestones completed', 'पड़ाव पूरे हुए')}</p><progress aria-label={t('Milestones completed', 'पूरे हुए पड़ाव')} max={progress.milestoneCount} value={progress.completedMilestones}/></> :
      data && t('No milestones recorded yet.', 'अभी कोई पड़ाव दर्ज नहीं है।') },
    { title: t('Medical records', 'चिकित्सा रिकॉर्ड'), icon: FileText, target: 'portal-records', link: t('Open medical records', 'चिकित्सा रिकॉर्ड खोलें'), content: t('Prescriptions and notes shared by your doctor.', 'चिकित्सक के साझा किए गए पर्चे और नोट।') },
  ];
  const ordered = [cards[1], cards[0], cards[2], cards[3]];

  return <div className="patient-overview">
    <header className="patient-welcome">
      <div><h3>{name ? t(`Welcome, ${name}`, `स्वागत है, ${name}`) : t('Welcome to your care dashboard', 'आपकी देखभाल डैशबोर्ड में स्वागत है')}</h3>
        <p>{t('See what’s next in your care.', 'अपनी देखभाल के अगले कदम देखें।')}</p></div>
    </header>
    {error && <p role="alert">{t('Could not refresh your care summary.', 'देखभाल का सारांश लोड नहीं हुआ।')} <button className="patient-action" onClick={() => setRevision(value => value + 1)}>{t('Retry', 'फिर प्रयास करें')}</button></p>}
    <div className="patient-card-grid">
      {ordered.map(({ title, icon: Icon, target, link, content }) => <section key={target} className="patient-card">
        <h4><Icon aria-hidden="true" size={20}/>{title}</h4>
        <div className="patient-card-content">{content ?? (error ? t('Currently unavailable.', 'अभी उपलब्ध नहीं है।') : loading)}</div>
        <a className="patient-action" href={`#${target}`}>{link}</a>
      </section>)}
    </div>
  </div>;
}
