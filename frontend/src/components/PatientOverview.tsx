import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Check, ClipboardList, FileText, Leaf, Sprout, type LucideIcon } from 'lucide-react';
import { apiChangeEvent, apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';
import PatientClock from './PatientClock';
import LoadingPanel from './LoadingPanel';
import PatientWellness from './PatientWellness';
import type { BookingStatus } from './ProfileEditor';

type Appointment = { id: string; startsAt: string; status: string; counterpartName: string | null };
type DailyCare = {
  todayActivities: { id: string; title: string; completedAt: string | null; skippedAt: string | null }[];
  therapies: { therapyName: string; reservation: { startsAt: string } }[];
};
type Progress = { milestoneCount: number; completedMilestones: number; upcomingSessions: number };
type HomeData = { appointments?: Appointment[]; care?: DailyCare; progress?: Progress };

async function load<T>(path: Parameters<typeof apiFetch>[0]): Promise<T> {
  const response = await apiFetch(path);
  if (!response.ok) throw new Error();
  return response.json();
}

function HomeCard({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return <section className="patient-card">
    <h4><span className="patient-card-icon"><Icon aria-hidden="true" size={19}/></span>{title}</h4>
    <div className="patient-card-content">{children}</div>
  </section>;
}

function HomeLink({ target, children }: { target: string; children: ReactNode }) {
  return <a className="patient-action patient-home-link" href={'#' + target}>{children}<ArrowRight size={16} aria-hidden="true"/></a>;
}

export default function PatientOverview({ name, timeZone, bookingStatus }: { name?: string; timeZone?: string; bookingStatus?: BookingStatus }) {
  const language = useLanguage();
  const t = (english: string, hindi: string) => language === 'hi' ? hindi : english;
  const [data, setData] = useState<HomeData>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function update() {
      const instant = new Date();
      setNow(instant);
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 60_000 - instant.getTime() % 60_000);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener(apiChangeEvent, refresh);
    return () => window.removeEventListener(apiChangeEvent, refresh);
  }, []);
  useEffect(() => {
    let current = true;
    Promise.allSettled([
      load<Appointment[]>('/api/v1/appointments'),
      load<DailyCare>('/api/v1/notifications/care?view=home'),
      load<Progress>('/api/v1/dashboard/summary'),
    ]).then(([appointments, care, progress]) => {
      if (!current) return;
      setData({
        appointments: appointments.status === 'fulfilled' ? appointments.value : undefined,
        care: care.status === 'fulfilled' ? care.value : undefined,
        progress: progress.status === 'fulfilled' ? progress.value : undefined,
      });
      setError([appointments, care, progress].some(result => result.status === 'rejected'));
    });
    return () => { current = false; };
  }, [revision]);

  const upcoming = data?.appointments
    ? data.appointments
    .filter(visit => ['CONFIRMED', 'REQUESTED'].includes(visit.status) && Date.parse(visit.startsAt) > +now)
      .sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt)) : [];
  const appointment = upcoming[0];
  const nextConfirmed = upcoming.find(visit => visit.status === 'CONFIRMED');
  const minutesToVisit = nextConfirmed ? Math.max(1, Math.ceil((Date.parse(nextConfirmed.startsAt) - +now) / 60_000)) : undefined;
  const durationFormat = new Intl.NumberFormat(language, { style: 'unit', unit: minutesToVisit && minutesToVisit >= 60 ? 'hour' : 'minute', maximumFractionDigits: 0 });
  const activities = data?.care?.todayActivities ?? [];
  const pending = activities.find(activity => !activity.completedAt && !activity.skippedAt);
  const therapy = data?.care?.therapies[0];
  const progress = data?.progress;
  const formatVisit = (value: string) => new Date(value).toLocaleString(language, { timeZone, dateStyle: 'medium', timeStyle: 'short' });
  const stateMessage = error ? t('Currently unavailable.', 'अभी उपलब्ध नहीं है।') : t('Loading…', 'लोड हो रहा है…');

  let step = { title: t('Book a consultation', 'परामर्श बुक करें'), description: t('Choose a practitioner and an available time.', 'चिकित्सक और उपलब्ध समय चुनें।'), target: 'portal-appointments', link: t('Find a visit', 'परामर्श खोजें') };
  if (appointment) {
    step = { title: t('Review your upcoming visit', 'अपना आगामी परामर्श देखें'), description: formatVisit(appointment.startsAt), target: 'portal-appointments', link: t('View appointment', 'अपॉइंटमेंट देखें') };
  }
  if (pending) {
    step = { title: pending.title, description: t('Assigned for today by your care team.', 'आपकी देखभाल टीम ने इसे आज के लिए निर्धारित किया है।'), target: 'portal-daily', link: t('View daily care', 'दैनिक देखभाल देखें') };
  }
  if (therapy) {
    step = { title: therapy.therapyName, description: formatVisit(therapy.reservation.startsAt), target: 'portal-journey', link: t('View therapy schedule', 'चिकित्सा कार्यक्रम देखें') };
  }
  if (bookingStatus === 'PROFILE_REQUIRED') {
    step = { title: t('Complete your profile', 'अपनी प्रोफ़ाइल पूरी करें'), description: t('Add your date of birth and check your profile details.', 'अपनी जन्म तिथि जोड़ें और प्रोफ़ाइल विवरण जाँचें।'), target: 'portal-profile', link: t('Open profile', 'प्रोफ़ाइल खोलें') };
  }
  if (bookingStatus === 'GUARDIAN_REVIEW_REQUIRED' && !appointment && !pending && !therapy) {
    step = { title: t('Guardian review required', 'अभिभावक की समीक्षा आवश्यक है'), description: t('Contact your clinic before booking a new visit.', 'नया परामर्श बुक करने से पहले अपने क्लिनिक से संपर्क करें।'), target: 'portal-appointments', link: t('View booking information', 'बुकिंग की जानकारी देखें') };
  }
  if (!bookingStatus && !appointment && !pending && !therapy) {
    step = { title: t('Check booking eligibility', 'बुकिंग की पात्रता जाँचें'), description: t('Open your profile to review your booking details.', 'बुकिंग के विवरण देखने के लिए अपनी प्रोफ़ाइल खोलें।'), target: 'portal-profile', link: t('Open profile', 'प्रोफ़ाइल खोलें') };
  }

  return <div className="patient-overview">
    <PatientClock name={name} timeZone={timeZone} now={now}/>
    {error && <div role="alert" className="patient-home-error">{t('Could not refresh your care summary.', 'देखभाल का सारांश लोड नहीं हुआ।')} <button className="patient-action" onClick={() => setRevision(value => value + 1)}>{t('Retry', 'फिर प्रयास करें')}</button></div>}
    {!data && !error && <LoadingPanel label={t('Loading your care summary…', 'आपकी देखभाल का सारांश लोड हो रहा है…')}/>}
    <div className="patient-card-grid" aria-busy={!data && !error}>
      <section className="patient-next-step">
        <Leaf className="patient-next-leaf" size={144} strokeWidth={0.8} aria-hidden="true"/>
        <h4>{t('Your Next Step', 'आपका अगला कदम')}</h4>
        {data?.appointments || pending || therapy || bookingStatus === 'PROFILE_REQUIRED' ? <><p className="patient-next-title">{step.title}</p><p>{step.description}</p>
          <HomeLink target={step.target}>{step.link}</HomeLink></> : <p>{stateMessage}</p>}
      </section>
      <div className="patient-home-care">
        <HomeCard title={t('Today’s Care', 'आज की देखभाल')} icon={ClipboardList}>
          {activities.length ? <ul className="patient-care-list">{activities.slice(0, 4).map(activity => <li key={activity.id}>
            <span>{activity.title}</span><span className="patient-status">{activity.completedAt ? <><Check size={15} aria-hidden="true"/>{t('Done', 'पूर्ण')}</> : activity.skippedAt ? t('Skipped', 'छोड़ा गया') : t('To do', 'बाकी')}</span>
          </li>)}</ul> : <p>{data?.care ? t('No activities assigned for today.', 'आज कोई गतिविधि निर्धारित नहीं है।') : stateMessage}</p>}
          <HomeLink target="portal-daily">{t('View care activities', 'देखभाल गतिविधियाँ देखें')}</HomeLink>
        </HomeCard>
      </div>
      <div className="patient-home-visits">
        <HomeCard title={t('Upcoming appointments', 'आगामी अपॉइंटमेंट')} icon={CalendarDays}>
          {upcoming.length ? <ul className="patient-care-list">{upcoming.slice(0, 2).map(visit => <li key={visit.id}>
            <div><strong>{visit.counterpartName ?? t('Consultation', 'परामर्श')}</strong><time dateTime={visit.startsAt}>{formatVisit(visit.startsAt)}</time></div>
            <span className="patient-status">{visit.status === 'CONFIRMED' ? t('Confirmed', 'पुष्ट') : t('Requested', 'अनुरोधित')}</span>
          </li>)}</ul> : <p>{data?.appointments ? t('No upcoming appointments.', 'कोई आगामी अपॉइंटमेंट नहीं है।') : stateMessage}</p>}
          {minutesToVisit !== undefined && minutesToVisit < 1440 && <small>{t('Next confirmed visit in', 'अगला पुष्ट परामर्श')} {durationFormat.format(minutesToVisit < 60 ? minutesToVisit : Math.floor(minutesToVisit / 60))}</small>}
          <HomeLink target="portal-appointments">{bookingStatus === 'READY' && data?.appointments && !appointment ? t('Book a visit', 'परामर्श बुक करें') : t('Manage appointments', 'अपॉइंटमेंट प्रबंधित करें')}</HomeLink>
        </HomeCard>
      </div>
      <div className="patient-home-progress">
        <HomeCard title={t('Panchakarma journey', 'पंचकर्म यात्रा')} icon={Sprout}>
          {progress?.milestoneCount ? <>
            <p>{progress.completedMilestones} / {progress.milestoneCount} {t('milestones completed', 'पड़ाव पूरे हुए')}</p>
            <progress aria-label={t('Milestones completed', 'पूरे हुए पड़ाव')} max={progress.milestoneCount} value={progress.completedMilestones}/>
          </> : <p>{progress ? t('No milestones recorded yet.', 'अभी कोई पड़ाव दर्ज नहीं है।') : stateMessage}</p>}
          {!!progress?.upcomingSessions && <p>{t('Upcoming therapy sessions', 'आगामी चिकित्सा सत्र')} · {progress.upcomingSessions}</p>}
          <HomeLink target="portal-journey">{t('View treatment journey', 'उपचार यात्रा देखें')}</HomeLink>
        </HomeCard>
      </div>
      <div className="patient-home-records">
        <HomeCard title={t('Medical records', 'चिकित्सा रिकॉर्ड')} icon={FileText}>
          <p>{t('Prescriptions and notes shared by your doctor.', 'चिकित्सक के साझा किए गए पर्चे और नोट।')}</p>
          <HomeLink target="portal-records">{t('Open medical records', 'चिकित्सा रिकॉर्ड खोलें')}</HomeLink>
        </HomeCard>
      </div>
    </div>
    <section className="patient-card learning-home-card">
      <span className="patient-card-icon"><BookOpen aria-hidden="true" size={19}/></span>
      <div><h4>AyurGyan</h4><p>{t('Browse the Ayurveda learning library.', 'आयुर्वेद के लेख पढ़ें।')}</p></div>
      <HomeLink target="portal-learning">{t('Explore AyurGyan', 'AyurGyan देखें')}</HomeLink>
    </section>
    <PatientWellness dayKey={now.toLocaleDateString('en-CA', { timeZone: timeZone ?? 'UTC' })}/>
  </div>;
}
