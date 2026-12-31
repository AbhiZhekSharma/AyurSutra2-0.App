import { Availability, AdminDoctors, AdminPatients } from "./Management";
import Appointments from "./Appointments";
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch, apiSessionEvent, connectionMessage } from '@/lib/api';
import PatientSignup from '@/components/PatientSignup';
import LoadingPanel from '@/components/LoadingPanel';
import WorkspaceWelcome from '@/components/WorkspaceWelcome';
import AccountInvitationForm from '@/components/AccountInvitationForm';
import EmailVerificationCode from '@/components/EmailVerificationCode';
import ProfileEditor, { type BookingStatus } from '@/components/ProfileEditor';
import CatalogManager from '@/components/CatalogManager';
import TreatmentJourney from '@/components/TreatmentJourney';
import NotificationInbox from '@/components/NotificationInbox';
import AyurAi from '@/components/AyurAi';
import PatientOverview from '@/components/PatientOverview';
import LearningLibrary from '@/components/LearningLibrary';
import LearningEditorial from '@/components/LearningEditorial';
import { useLearningReviewer } from '@/lib/learning';
import './patient-portal.css';
import './workspace-design.css';
import { CareReminders, ReminderHealth } from '@/components/CareReminders';
const DashboardSummary = lazy(() => import('@/components/DashboardSummary'));
import AuditPanel from '@/components/AuditPanel';
import LanguageSwitch from '@/components/LanguageSwitch';
import { setLanguage, useLanguage, type Language } from '@/lib/language';
import PatientEmergency from '@/components/medical/PatientEmergency';
import { useWorkflowCopy } from '@/lib/workflow-copy';
import { Leaf, LayoutDashboard, Bell, PanelsTopLeft, ArrowLeft, UserRound, Stethoscope, ShieldCheck, CalendarDays, Sprout, Eye, EyeOff, LockKeyhole, Settings2, FileText, MessageCircle, BookOpen } from 'lucide-react';
type User = {id: string; email: string; role: 'PATIENT' | 'DOCTOR' | 'ADMIN'; verifiedAt: string | null; emailVerifiedAt: string | null; uiLanguage?: Language | null};
const portalName = { PATIENT: 'Patient', DOCTOR: 'Doctor', ADMIN: 'Admin' };
const formTitle = { login: 'Sign in', register: 'Create patient account', invite: 'Accept invitation' };
const hindiFormTitle = { login: 'साइन इन करें', register: 'रोगी खाता बनाएँ', invite: 'आमंत्रण स्वीकार करें' };
type FormMode = keyof typeof formTitle;

async function api(path: string, body?: unknown) {
  const response = await apiFetch(`/api/v1/auth/${path}`, body);
  if ([502, 503, 504].includes(response.status)) throw new Error(connectionMessage);
  if (response.status === 401) throw new Error('Invalid credentials or expired session');
  if (response.status === 400 && path === 'invitations/accept') throw new Error('This invitation is invalid or expired. Ask your clinic for a new invitation.');
  if (response.status === 429) throw new Error('Too many attempts. Wait a few minutes and try again.');
  if (!response.ok) throw new Error('Unable to complete the request. Try again.');
  return response.status === 204 ? null : response.json();
}

export default function Portal() {
  const language = useLanguage();
  const hindi = language === 'hi';
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [languageResult, setLanguageResult] = useState<'saved' | 'failed'>();
  const copy = useWorkflowCopy();
  const [user, setUser] = useState<User | null>(null);
  const learningReviewer = useLearningReviewer(user);
  const [loading, setLoading] = useState(true);
  const [sessionRetry, setSessionRetry] = useState(0);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [mode, setMode] = useState<FormMode>(() => new URLSearchParams(window.location.search).get('invitation') === 'admin' ? 'invite' : 'login');
  const [email, setEmail] = useState('');
  const [invitationCode, setInvitationCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [roleIntent, setRoleIntent] = useState<User['role']>(() => new URLSearchParams(window.location.search).get('invitation') === 'admin' ? 'ADMIN' : 'PATIENT');
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [activeSection, setActiveSection] = useState('portal-overview');
  const [chatOpen, setChatOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [profileWelcome, setProfileWelcome] = useState<{ id: string; name: string; timeZone?: string; bookingStatus?: BookingStatus }>();
  const userId = user?.id;
  const updateWelcome = useCallback((name: string, timeZone?: string, bookingStatus?: BookingStatus) => {
    if (userId) setProfileWelcome({ id: userId, name, timeZone, bookingStatus });
  }, [userId]);
  const pendingDoctor = user?.role === 'DOCTOR' && !user.verifiedAt;

  const acceptAccount = useCallback((account: User | null) => {
    if (account?.role === 'PATIENT' && (account.uiLanguage === 'en' || account.uiLanguage === 'hi')) setLanguage(account.uiLanguage);
    setUser(account);
  }, []);

  async function saveLanguage(next: Language) {
    if (!user || savingLanguage) return;
    setSavingLanguage(true);
    setLanguageResult(undefined);
    setLanguage(next);
    try {
      const response = await apiFetch('/api/v1/profiles/patient/language', { language: next }, 'PUT');
      if (!response.ok) throw new Error();
      setLanguageResult('saved');
    } catch {
      setLanguage(language);
      setLanguageResult('failed');
    } finally {
      setSavingLanguage(false);
    }
  }

  const showSection = useCallback((target: string) => {
    const destination = document.getElementById(target);
    if (!destination) return;
    setActiveSection(target);
    const focus = () => {
      const detail = user?.role !== 'PATIENT' || ['portal-notices', 'portal-care-reminders', 'portal-profile'].includes(target)
        ? destination.querySelector('details') : null;
      if (detail) detail.open = true;
      destination.focus({ preventScroll: true });
      if (user?.role === 'PATIENT') window.scrollTo(0, 0);
      else destination.scrollIntoView({ block: 'start' });
    };
    if (user?.role === 'PATIENT') requestAnimationFrame(focus);
    else focus();
  }, [user?.role]);

  useEffect(() => {
    if (!user) { setActiveSection('portal-overview'); return; }
    function followHash() {
      const target = window.location.hash.slice(1);
      if (!target) {
        if (user?.role === 'PATIENT') setActiveSection('portal-overview');
        return;
      }
      if (target === 'portal-ayurai' && user?.role === 'PATIENT') {
        setChatOpen(true);
        return;
      }
      if (!target.startsWith('portal-')) return;
      const section = document.getElementById(target);
      if (!section) return;
      showSection(target);
    }
    followHash();
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, [user, showSection]);

  useEffect(() => {
    let current = true;
    api('me').then(account => {
      if (current) acceptAccount(account);
    }).catch((error: Error) => {
      if (current && error.message !== 'Invalid credentials or expired session') setSessionUnavailable(true);
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [acceptAccount, sessionRetry]);

  useEffect(() => {
    const expired = () => { setUser(null); setPassword(''); setFailed(true); setMessage('Your session expired. Please sign in again.'); };
    window.addEventListener(apiSessionEvent, expired);
    return () => window.removeEventListener(apiSessionEvent, expired);
  }, []);

  function changeMode(nextMode: FormMode) {
    setMode(nextMode);
    setVisiblePassword(false);
    setPassword('');
    setInvitationCode('');
    setMessage('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      if (mode === 'invite') {
        const account: User = await api('invitations/accept', {token: invitationCode.trim(), password, expectedRole: roleIntent});
        setEmail(account.email);
        setInvitationCode('');
        setMode('login');
        setMessage('Invitation accepted. Sign in with your new password.');
      } else {
        acceptAccount(await api('login', {email, password, expectedRole: roleIntent}));
      }
      setPassword('');
      setSessionUnavailable(false);
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut(path: 'logout' | 'logout-all') {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await api(path, {});
      setChatOpen(false);
      setUser(null);
      setVisiblePassword(false);
    } catch {
      setFailed(true);
      setMessage('Unable to sign out. Retry.');
    } finally {
      setBusy(false);
    }
  }

  const patient = user?.role === 'PATIENT';
  const patientView = ({
    'portal-records': 'portal-journey', 'portal-daily': 'portal-journey',
    'portal-care-reminders': 'portal-notices', 'portal-profile': 'portal-account', 'portal-workspace': 'portal-journey',
  } as Record<string, string>)[activeSection] ?? activeSection;
  const hide = (section: string) => patient && patientView !== section;

  return (
    <main className={`wellness-app premium-portal ${user ? 'wellness-authenticated role-' + user.role.toLowerCase() : 'wellness-signin'}`}>
      <a href={user ? '#portal-overview' : '#auth-form'} className="skip-link">{hindi ? 'मुख्य सामग्री पर जाएँ' : 'Skip to content'}</a>
      {user ? <aside className="portal-sidebar">
        <a href="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span><span>AyurSutra<small>{hindi ? 'आपकी देखभाल का स्थान' : 'YOUR CARE SPACE'}</small></span></a>
        <p className="sidebar-caption">{hindi ? 'आपका कार्यस्थल' : 'YOUR WORKSPACE'}</p>
        <nav className="portal-menu" aria-label={hindi ? 'पोर्टल नेविगेशन' : 'Portal navigation'}>
          {patient ? ([
            ['portal-overview', LayoutDashboard, hindi ? 'होम' : 'Home'],
            ['portal-journey', Sprout, hindi ? 'मेरी देखभाल' : 'My Care'],
            ['portal-records', FileText, hindi ? 'रिकॉर्ड' : 'Records'],
            ['portal-account', UserRound, hindi ? 'प्रोफ़ाइल' : 'Profile'],
          ] as const).map(([target, Icon, label]) => <a key={target} href={'#'+target} aria-current={(target === 'portal-journey' ? activeSection !== 'portal-records' && ['portal-journey','portal-appointments'].includes(patientView) : activeSection === target || (target === 'portal-account' && patientView === target)) ? 'location' : undefined} onClick={() => showSection(target)}><Icon aria-hidden="true"/><span>{label}</span></a>) : ([
            ['portal-overview', LayoutDashboard, hindi ? 'सारांश' : 'Overview'],
            ['portal-appointments', user.role === 'ADMIN' ? ShieldCheck : CalendarDays, user.role === 'ADMIN' ? (hindi ? 'चिकित्सक सत्यापन' : 'Practitioners') : (hindi ? 'अपॉइंटमेंट' : 'Appointments')],
            ...(user.role === 'ADMIN' ? [['portal-patients', UserRound, hindi ? 'रोगी खाते' : 'Patients'] as const] : []),
            ['portal-journey', user.role === 'ADMIN' ? Settings2 : Sprout, user.role === 'ADMIN' ? (hindi ? 'क्लिनिक और उपचार' : 'Clinic management') : (hindi ? 'उपचार यात्रा' : 'Treatment journey')],
            ['portal-notices', Bell, hindi ? 'सूचनाएँ' : 'Notifications'],
            ['portal-ayurai', Sprout, hindi ? 'आयुरएआई' : 'AyurAI'],
            ['portal-workspace', PanelsTopLeft, hindi ? 'सभी उपकरण' : 'All care tools'],
            ['portal-account', UserRound, hindi ? 'खाता' : 'Account'],
          ] as const).filter(([target]) => (patient ? !['portal-workspace','portal-ayurai'].includes(target) : target !== 'portal-ayurai') && !(pendingDoctor && ['portal-appointments', 'portal-journey'].includes(target))).map(([target, Icon, label]) => <a key={target} href={'#'+target} aria-current={(patient ? patientView : activeSection) === target ? 'location' : undefined} onClick={() => showSection(target)}><Icon aria-hidden="true"/><span>{patient && target === 'portal-journey' ? (hindi ? 'देखभाल' : 'Care') : label}</span></a>)}
          {patient && <a className="learning-desktop-link" href="#portal-learning" aria-current={patientView === 'portal-learning' ? 'location' : undefined} onClick={() => showSection('portal-learning')}><BookOpen aria-hidden="true"/><span>AyurGyan</span></a>}
          {(user.role === 'ADMIN' || learningReviewer) && <a href="#portal-learning-editor" aria-current={activeSection === 'portal-learning-editor' ? 'location' : undefined} onClick={() => showSection('portal-learning-editor')}><BookOpen aria-hidden="true"/><span>{hindi ? 'AyurGyan संपादन' : 'AyurGyan editorial'}</span></a>}
        </nav>

      </aside> : <aside className="auth-story"><a href="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span><span>AyurSutra<small>{hindi ? 'आयुर्वेद · देखभाल · जुड़ाव' : 'AYURVEDA · CARE · CONNECTION'}</small></span></a><div><p className="eyebrow">{hindi ? 'हर पड़ाव पर आपके साथ' : 'A LITTLE CLOSER TO BALANCE'}</p><h1>{hindi ? 'आपकी देखभाल।\nआपकी गति।' : <>Your care.<br/><em>Your own rhythm.</em></>}</h1><p>{hindi ? 'अपॉइंटमेंट से आगे की देखभाल तक, एक जुड़ी हुई आयुर्वेदिक यात्रा।' : 'From your first appointment to ongoing care. A more connected Ayurveda journey begins here.'}</p></div><p className="auth-story-foot"><ShieldCheck aria-hidden="true"/>{hindi ? 'सुरक्षित सत्र · खाते के अनुसार पहुँच' : 'Secure sessions · Account-based access'}</p></aside>}
      <section className={`wellness-shell ${user ? 'wellness-dashboard' : 'wellness-login'}`}>
        <header className="wellness-brandbar">
          {patient ? <a href="/" className="patient-brand"><Leaf aria-hidden="true" size={18}/>AyurSutra</a> : user ? <span className="workspace-breadcrumb">{hindi ? 'मेरा कार्यस्थल' : 'My workspace'}<span>/</span>{hindi ? { PATIENT: 'रोगी', DOCTOR: 'चिकित्सक', ADMIN: 'व्यवस्थापक' }[user.role] : portalName[user.role]}</span> : <a href="/" className="auth-mobile-brand wellness-brand"><Leaf aria-hidden="true"/>AyurSutra</a>}
          {!patient && (user || mode !== 'register') && <LanguageSwitch/>}
          {user && !patient && <a className="workspace-header-link" href="#portal-notices" onClick={() => showSection('portal-notices')} aria-label={hindi ? 'सूचनाएँ' : 'Notifications'}><Bell aria-hidden="true" size={19}/></a>}
          {patient && <div className="patient-header-actions">
            <PatientEmergency key={user.id}/>
            <a className="patient-notification-link" href="#portal-notices" aria-label={hindi ? 'सूचनाएँ' : 'Notifications'}><Bell aria-hidden="true" size={20}/></a>
          </div>}
        </header>
        {!loading && !user && sessionUnavailable && <div className="session-recovery">
          <p role="status">{hindi ? 'देखभाल सेवाओं से अभी संपर्क नहीं हो पाया। थोड़ी देर बाद फिर प्रयास करें।' : 'We couldn’t connect to care services. Give it a moment and try again.'}</p>
          <button type="button" onClick={() => {
            setSessionUnavailable(false);
            setLoading(true);
            setSessionRetry(value => value + 1);
          }}>{hindi ? 'कनेक्शन फिर जाँचें' : 'Retry connection'}</button>
        </div>}
        {loading ? <LoadingPanel label={hindi ? 'सत्र जाँचा जा रहा है…' : 'Checking session…'}/> : user ? (
          <>
            <div className={patient && ['portal-overview', 'portal-learning'].includes(patientView) ? 'sr-only' : 'dashboard-heading'}><div><h2>{hindi ? `${{ PATIENT: 'रोगी', DOCTOR: 'चिकित्सक', ADMIN: 'व्यवस्थापक' }[user.role]} पोर्टल` : `${portalName[user.role]} portal`}</h2></div><time dateTime={new Date().toISOString().slice(0,10)}><CalendarDays aria-hidden="true" size={16}/>{new Date().toLocaleDateString(hindi ? 'hi' : 'en', { weekday: 'short', month: 'long', day: 'numeric' })}</time></div>

            {user.role !== 'PATIENT' && <WorkspaceWelcome role={user.role} pending={pendingDoctor} displayName={profileWelcome?.id === user.id ? profileWelcome.name : undefined} onNavigate={showSection}/>}
            {patient && <><button className="patient-chat-launch" aria-label={hindi ? 'आयुरएआई खोलें' : 'Open AyurAI'} aria-haspopup="dialog" onClick={() => setChatOpen(true)}><MessageCircle aria-hidden="true" size={22}/><span>AyurAI</span></button>
              <AyurAi key={user.id} open={chatOpen} onClose={() => setChatOpen(false)} navigate={target => { setChatOpen(false); showSection(target); }}/></>}
            <div id="portal-overview" tabIndex={-1} hidden={hide('portal-overview')}>
              {patient ? <PatientOverview key={user.id} name={profileWelcome?.id === user.id ? profileWelcome.name : undefined} timeZone={profileWelcome?.id === user.id ? profileWelcome.timeZone : undefined} bookingStatus={profileWelcome?.id === user.id ? profileWelcome.bookingStatus : undefined}/> :
                <Suspense fallback={<LoadingPanel label={hindi ? 'सारांश लोड हो रहा है…' : 'Loading overview…'}/>}> <DashboardSummary key={user.id}/></Suspense>}
            </div>
            {patient && <section id="portal-learning" tabIndex={-1} hidden={hide('portal-learning')} aria-label={hindi ? 'AyurGyan पुस्तकालय' : 'AyurGyan library'}>
              {patientView === 'portal-learning' && <LearningLibrary key={user.id} patientId={user.id}/>}
            </section>}
            {(user.role === 'ADMIN' || learningReviewer) && <section id="portal-learning-editor" tabIndex={-1} className="workspace-section" aria-label={hindi ? 'AyurGyan संपादन' : 'AyurGyan editorial'}>
              <LearningEditorial key={user.id} userId={user.id} reviewer={learningReviewer}/>
            </section>}
            <div id="portal-notices" tabIndex={-1} hidden={hide('portal-notices')}><NotificationInbox key={user.id}/>{patient && <div id="portal-care-reminders" tabIndex={-1}><CareReminders key={'care-'+user.id}/></div>}{user.role==='ADMIN' && <ReminderHealth/>}</div>
            <div id="portal-workspace" tabIndex={-1} className="space-y-5">
            {user.role === 'ADMIN' ? <><div id="portal-appointments" tabIndex={-1} className="workspace-section"><AdminDoctors/></div><div id="portal-patients" tabIndex={-1} className="workspace-section"><AdminPatients/></div><div id="portal-invitations" tabIndex={-1} className="workspace-section"><AccountInvitationForm/></div><div id="portal-journey" tabIndex={-1} className="workspace-section"><CatalogManager/></div><div id="portal-audit" tabIndex={-1} className="workspace-section"><AuditPanel/></div></> : (
              <>
                <div id="portal-profile" tabIndex={-1} className="workspace-section" hidden={hide('portal-account')}><ProfileEditor key={user.id} role={user.role} onDisplayName={updateWelcome}/></div>
                {user.role === 'DOCTOR' && !user.verifiedAt ? <p>{copy('Appointment and availability tools unlock after an admin verifies your credentials.')}</p> : (
                  <>
                    <div id="portal-appointments" tabIndex={-1} className="workspace-section" hidden={hide('portal-appointments')}><Appointments role={user.role} bookingStatus={profileWelcome?.id === user.id ? profileWelcome.bookingStatus : undefined}/></div>
                    {user.role === 'DOCTOR' && <div id="portal-availability" tabIndex={-1} className="workspace-section"><Availability/></div>}
                    <div id="portal-journey" tabIndex={-1} className="workspace-section" hidden={hide('portal-journey')}>
                      {patient && <nav aria-label={hindi ? 'देखभाल दृश्य' : 'Care views'} className="patient-care-nav">
                        <a className="patient-action" href="#portal-journey">{hindi ? 'उपचार यात्रा' : 'Treatment journey'}</a>
                        <a className="patient-action" id="portal-daily" href="#portal-daily">{hindi ? 'दैनिक गतिविधियाँ' : 'Daily activities'}</a>
                        <a className="patient-action" id="portal-records" href="#portal-records">{hindi ? 'चिकित्सा रिकॉर्ड' : 'Medical records'}</a>
                        <a className="patient-action" href="#portal-appointments">{hindi ? 'अपॉइंटमेंट' : 'Appointments'}</a>
                      </nav>}
                      <TreatmentJourney role={user.role} patientSection={activeSection === 'portal-records' ? 'records' : activeSection === 'portal-daily' ? 'activities' : undefined}/>
                      {patient && activeSection === 'portal-journey' && <details className="patient-statistics"><summary>{hindi ? 'देखभाल के आँकड़े' : 'Care statistics'}</summary><Suspense fallback={<LoadingPanel label={hindi ? 'सारांश लोड हो रहा है…' : 'Loading overview…'}/>}> <DashboardSummary key={user.id}/></Suspense></details>}
                    </div>
                  </>
                )}
              </>
            )}
            </div>
            {patient && <section className="workspace-section patient-preferences" hidden={hide('portal-account')} aria-labelledby="patient-preferences-title">
              <h3 id="patient-preferences-title">{hindi ? 'पसंद' : 'Preferences'}</h3>
              <LanguageSwitch onChange={saveLanguage} disabled={savingLanguage}/>
              {languageResult && <p role={languageResult === 'failed' ? 'alert' : 'status'}>{languageResult === 'saved' ? (hindi ? 'भाषा सहेजी गई।' : 'Language saved.') : (hindi ? 'भाषा सहेजी नहीं जा सकी।' : 'Could not save language. Try again.')}</p>}
              <a className="patient-action" href="#portal-care-reminders">{hindi ? 'अनुस्मारक और शांत समय' : 'Reminders and quiet hours'}</a>
            </section>}
            <div id="portal-account" tabIndex={-1} className="session-controls" hidden={hide('portal-account')}><div className="account-identity"><span className="account-avatar"><UserRound aria-hidden="true"/></span><div><strong>{hindi ? 'आपका खाता' : 'Your account'}</strong><p>{user.email}</p></div></div><div className="flex flex-wrap gap-4">
              {user.role !== 'ADMIN' && <a className="underline" href="#portal-profile" onClick={() => showSection('portal-profile')}>{hindi ? 'प्रोफ़ाइल संपादित करें' : 'Edit profile'}</a>}
              {user.emailVerifiedAt ? <span>{hindi ? 'ईमेल सत्यापित है' : 'Email verified'}</span> :
                <a href="/account/verify" className="underline">{hindi ? 'ईमेल सत्यापित करें' : 'Verify email'}</a>}
              <button className="underline" disabled={busy} onClick={() => signOut('logout')}>{hindi ? 'साइन आउट करें' : 'Sign out'}</button>
              <button className="underline" disabled={busy} onClick={() => signOut('logout-all')}>{hindi ? 'सभी उपकरणों से साइन आउट करें' : 'Sign out on all devices'}</button>
              {!user.emailVerifiedAt && <EmailVerificationCode key={user.id} onVerified={() => {
                setUser(current => current?.id === user.id ? { ...current, emailVerifiedAt: new Date().toISOString() } : current);
              }}/>}
            </div></div>
          </>
        ) : mode === 'register' ? (
          <PatientSignup onCancel={() => changeMode('login')} onSubmit={async signup => {
            await api('register', signup);
            changeMode('login');
            setEmail(signup.email);
            setFailed(false);
            setMessage('Registration received. Check your inbox for a verification link if this is a new account. You can request a new link from sign-in.');
          }}/>
        ) : (
          <form id="auth-form" tabIndex={-1} aria-busy={busy} onSubmit={submit} className="space-y-4" key={mode}>
            <span className="auth-lock"><LockKeyhole aria-hidden="true"/></span>
            <p className="eyebrow">{hindi ? 'आपकी देखभाल से जुड़ें' : 'WELCOME TO YOUR CARE SPACE'}</p>
            <h2 className="text-xl font-semibold">{hindi ? hindiFormTitle[mode] : formTitle[mode]}</h2>
            <p className="wellness-intro">{hindi ? 'अपनी देखभाल और उपचार यात्रा से जुड़ें।' : 'Your appointments, treatment journey, and care team. Together in one place.'}</p>
            <div className="wellness-role-guide" aria-label={hindi ? 'एक साझा सुरक्षित साइन इन' : 'One secure sign-in for every role'}>
              {([['PATIENT', UserRound, hindi ? 'रोगी' : 'Patient'], ['DOCTOR', Stethoscope, hindi ? 'चिकित्सक' : 'Doctor'], ['ADMIN', ShieldCheck, hindi ? 'व्यवस्थापक' : 'Admin']] as const).map(([role, Icon, label]) => <button key={role} type="button" disabled={busy} aria-pressed={roleIntent === role} onClick={() => { if (role !== roleIntent) { setRoleIntent(role); changeMode('login'); } }}><Icon aria-hidden="true"/>{label}</button>)}
            </div>
            <p className="auth-role-note">{roleIntent === 'PATIENT' ? (hindi ? 'अपनी अपॉइंटमेंट और उपचार यात्रा से जुड़ें।' : 'Access your appointments and personal care journey.') : roleIntent === 'DOCTOR' ? (hindi ? 'अपने चिकित्सक खाते से साइन इन करें। नए खातों के लिए आमंत्रण आवश्यक है।' : 'Use your practitioner account. New practitioners join by invitation.') : (hindi ? 'अपने अधिकृत व्यवस्थापक खाते से साइन इन करें।' : 'Sign in with your authorized clinic administrator account.')}</p>
            {mode === 'invite' ? (
              <label className="block">{hindi ? 'आमंत्रण कोड' : 'Invitation code'}
                <input className="block border rounded p-2 w-full" required maxLength={64} value={invitationCode} onChange={event => setInvitationCode(event.target.value)} autoComplete="off" spellCheck={false}/>
              </label>
            ) : (
              <label className="block">{hindi ? 'ईमेल' : 'Email'}
                <input className="block border rounded p-2 w-full" type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} autoComplete="email"/>
              </label>
            )}
            <div className="block"><label htmlFor="account-password">{hindi ? 'पासवर्ड' : 'Password'}</label>
              <span className="password-field"><input id="account-password" className="block border rounded p-2 w-full" type={visiblePassword ? 'text' : 'password'} minLength={12} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/><button type="button" aria-label={hindi ? (visiblePassword ? 'अक्षर छिपाएँ' : 'अक्षर दिखाएँ') : (visiblePassword ? 'Conceal characters' : 'Reveal characters')} aria-pressed={visiblePassword} onClick={() => setVisiblePassword(!visiblePassword)}>{visiblePassword ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}</button></span>
            </div>
            <button disabled={busy} className="bg-emerald-700 text-white rounded p-3 w-full">{busy ? (hindi ? 'कृपया प्रतीक्षा करें…' : 'Please wait…') : hindi ? hindiFormTitle[mode] : formTitle[mode]}</button>
            {mode === 'login' ? (
              <div className="flex flex-wrap gap-4">
                {roleIntent === 'PATIENT' && <a href="/account/verify" className="underline">{hindi ? 'सत्यापन लिंक प्राप्त करें' : 'Get a verification link'}</a>}
                <a href="/account/reset" className="underline">{hindi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}</a>
                {roleIntent === 'PATIENT' && <button disabled={busy} type="button" className="underline" onClick={() => changeMode('register')}>{hindi ? 'रोगी खाता बनाएँ' : 'Create patient account'}</button>}
                {roleIntent === 'DOCTOR' && <button disabled={busy} type="button" className="underline" onClick={() => changeMode('invite')}>{hindi ? 'चिकित्सक आमंत्रण स्वीकार करें' : 'Accept doctor invitation'}</button>}
              </div>
            ) : (
              <button disabled={busy} type="button" className="underline" onClick={() => changeMode('login')}>{hindi ? 'साइन इन पर लौटें' : 'Back to sign in'}</button>
            )}
          </form>
        )}
        {message && <p className={'workflow-feedback ' + (failed ? 'is-error' : '')} role={failed ? 'alert' : 'status'}>{copy(message)}</p>}
        <a href="/" className="wellness-back"><ArrowLeft aria-hidden="true"/>{hindi ? 'मुख्य पृष्ठ पर लौटें' : 'Back to home'}</a>
      </section>
    </main>
  );
}
