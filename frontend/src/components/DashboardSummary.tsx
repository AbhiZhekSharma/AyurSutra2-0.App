import { useEffect, useState } from 'react';
import { apiChangeEvent, apiFetch } from '@/lib/api';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/lib/language';
import LoadingPanel from './LoadingPanel';
import { RefreshCw, Activity, Building2, CalendarDays, CheckCheck } from 'lucide-react';

const hindiLabels: Record<string, string> = {
  Clinics: 'क्लिनिक', 'Verified doctors': 'सत्यापित चिकित्सक',
  'Doctors awaiting verification': 'सत्यापन की प्रतीक्षा कर रहे चिकित्सक', 'Therapy types': 'चिकित्सा के प्रकार',
  'Requested appointments': 'अनुरोधित अपॉइंटमेंट', 'Confirmed appointments': 'पुष्ट अपॉइंटमेंट',
  'Completed appointments': 'पूर्ण अपॉइंटमेंट', 'Closed appointments': 'बंद अपॉइंटमेंट',
  'Upcoming therapy sessions': 'आगामी चिकित्सा सत्र', 'Completed milestones': 'पूर्ण पड़ाव', 'Total milestones': 'कुल पड़ाव',
  'Active patients': 'सक्रिय रोगी', 'Upcoming confirmed visits': 'आगामी पुष्ट परामर्श',
};

type Operational = { role: 'ADMIN'; activeClinics: number; verifiedDoctors: number; pendingDoctors: number; therapyTypes: number; activePatients: number; requestedVisits: number; upcomingVisits: number };
type Pending = { role: 'DOCTOR'; verificationPending: true };
type Clinical = {
  role: 'DOCTOR' | 'PATIENT'; verificationPending: false;
  appointments: { REQUESTED: number; CONFIRMED: number; COMPLETED: number; CANCELLED: number };
  upcomingSessions: number; milestoneCount: number; completedMilestones: number;
};
type Summary = Operational | Pending | Clinical;

export default function DashboardSummary() {
  const language = useLanguage();
  const narrow = useIsMobile(640);
  const hindi = language === 'hi';
  const [summary, setSummary] = useState<Summary>();
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const refresh = () => setVersion((previous) => previous + 1);
    window.addEventListener(apiChangeEvent, refresh);
    return () => window.removeEventListener(apiChangeEvent, refresh);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch('/api/v1/dashboard/summary').then(async (response) => {
      if (!response.ok) throw new Error();
      const payload: Summary = await response.json();
      if (active) { setSummary(payload); setMessage(''); }
    }).catch(() => { if (active) setMessage('Unable to load the dashboard summary.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);

  const counts: [string, number][] = !summary ? [] : summary.role === 'ADMIN' ? [
    ['Clinics', summary.activeClinics], ['Verified doctors', summary.verifiedDoctors],
    ['Doctors awaiting verification', summary.pendingDoctors], ['Therapy types', summary.therapyTypes],
    ['Active patients', summary.activePatients], ['Requested appointments', summary.requestedVisits],
    ['Upcoming confirmed visits', summary.upcomingVisits],
  ] : summary.verificationPending === true ? [] : [
    ['Requested appointments', summary.appointments.REQUESTED], ['Confirmed appointments', summary.appointments.CONFIRMED],
    ['Completed appointments', summary.appointments.COMPLETED], ['Closed appointments', summary.appointments.CANCELLED],
    ['Upcoming therapy sessions', summary.upcomingSessions], ['Completed milestones', summary.completedMilestones],
    ['Total milestones', summary.milestoneCount],
  ];

  const chart = counts.slice(0, 4);
  const maximum = Math.max(1, ...chart.map(([, value]) => value));

  return <section className="dashboard-metrics space-y-3" aria-busy={loading} aria-labelledby="overview-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="overview-heading" className="text-lg font-semibold">{hindi ? 'सारांश' : 'Overview'}</h3>
      <button type="button" className="summary-refresh" disabled={loading} onClick={() => setVersion((value) => value + 1)}><RefreshCw aria-hidden="true" size={13}/>{hindi ? 'सारांश फिर से लोड करें' : 'Refresh overview'}</button>
    </div>
    {!summary && !message && <LoadingPanel label={hindi ? 'सारांश लोड हो रहा है…' : 'Loading overview…'}/>}
    {message && <p className="workflow-feedback is-error" role="alert">{hindi ? 'सारांश लोड नहीं हो सका।' : message}</p>}
    {summary?.role === 'DOCTOR' && summary.verificationPending && <p>{hindi ? 'सत्यापन के बाद सारांश उपलब्ध होगा।' : 'Practice overview will be available after verification.'}</p>}
    {counts.length > 0 && <dl className="summary-stats grid grid-cols-2 gap-2 sm:grid-cols-3" tabIndex={narrow ? 0 : undefined} aria-labelledby="overview-heading">
      {counts.map(([label, count], index) => <div key={label} className="summary-stat rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-emerald-950">
        <dt className="text-sm"><span className="stat-icon">{[<CalendarDays key="a"/>,<CheckCheck key="b"/>,<Activity key="c"/>,<Building2 key="d"/>][index % 4]}</span>{hindi ? hindiLabels[label] ?? label : label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{count.toLocaleString(language)}</dd>
      </div>)}
    </dl>}
    {chart.length > 0 && <figure className="summary-chart">
      <figcaption>{summary?.role === 'ADMIN' ? (hindi ? 'क्लिनिक संचालन' : 'Clinic at a glance') : (hindi ? 'अपॉइंटमेंट गतिविधि' : 'Appointment activity')}</figcaption>
      {chart.some(([, count]) => count > 0) ? <ul className="metric-chart" aria-hidden="true">
        {chart.map(([label, count]) => <li key={label}>
          <span>{hindi ? hindiLabels[label] ?? label : label}</span>
          <div className="metric-track"><span style={{ width: (count / maximum * 100) + '%' }}/></div>
          <strong>{count.toLocaleString(language)}</strong>
        </li>)}
      </ul> : <p>{hindi ? 'अभी कोई गतिविधि दर्ज नहीं है।' : 'No activity has been recorded yet.'}</p>}
    </figure>}
  </section>;
}
