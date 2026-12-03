import { Availability, AdminDoctors } from "./Management";
import Appointments from "./Appointments";
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { apiFetch, apiSessionEvent } from '@/lib/api';
import AccountInvitationForm from '@/components/AccountInvitationForm';
import ProfileEditor from '@/components/ProfileEditor';
import CatalogManager from '@/components/CatalogManager';
import TreatmentJourney from '@/components/TreatmentJourney';
import NotificationInbox from '@/components/NotificationInbox';
const DashboardSummary = lazy(() => import('@/components/DashboardSummary'));
import AuditPanel from '@/components/AuditPanel';
import LanguageSwitch from '@/components/LanguageSwitch';
import { useLanguage } from '@/lib/language';
import { useWorkflowCopy } from '@/lib/workflow-copy';
import BotanicalArt from '@/components/BotanicalArt';
import { Leaf, LayoutDashboard, Bell, PanelsTopLeft, ArrowLeft, UserRound, Stethoscope, ShieldCheck, CalendarDays, Sprout, ArrowUpRight, Eye, EyeOff, LockKeyhole, Settings2 } from 'lucide-react';
type User = {id: string; email: string; role: 'PATIENT' | 'DOCTOR' | 'ADMIN'; verifiedAt: string | null; emailVerifiedAt: string | null};
const portalName = { PATIENT: 'Patient', DOCTOR: 'Doctor', ADMIN: 'Admin' };
const formTitle = { login: 'Sign in', register: 'Create patient account', invite: 'Accept invitation' };
const hindiFormTitle = { login: 'साइन इन करें', register: 'रोगी खाता बनाएँ', invite: 'आमंत्रण स्वीकार करें' };
type FormMode = keyof typeof formTitle;

async function api(path: string, body?: unknown) {
  const response = await apiFetch(`/api/v1/auth/${path}`, body);
  if (response.status === 401) throw new Error('Invalid credentials or expired session');
  if (response.status === 429) throw new Error('Too many attempts. Wait a few minutes and try again.');
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.status === 204 ? null : response.json();
}

export default function Portal() {
  const hindi = useLanguage() === 'hi';
  const copy = useWorkflowCopy();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<FormMode>('login');
  const [email, setEmail] = useState('');
  const [invitationCode, setInvitationCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [roleIntent, setRoleIntent] = useState<User['role']>('PATIENT');
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [activeSection, setActiveSection] = useState('portal-overview');
  const [failed, setFailed] = useState(false);
  const pendingDoctor = user?.role === 'DOCTOR' && !user.verifiedAt;
  const welcomeTarget = pendingDoctor ? 'portal-profile' : 'portal-appointments';

  function showSection(target: string) {
    const destination = document.getElementById(target);
    if (!destination) return;
    const detail = destination.querySelector('details');
    if (detail) detail.open = true;
    destination.focus({ preventScroll: true });
    setActiveSection(target);
  }

  useEffect(() => {
    api('me').then(setUser).catch((error: Error) => {
      if (error.message !== 'Invalid credentials or expired session') {
        setFailed(true);
        setMessage('Care services are temporarily unavailable. Please retry sign in.');
      }
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const expired = () => { setUser(null); setPassword(''); setFailed(true); setMessage('Your session expired. Please sign in again.'); };
    window.addEventListener(apiSessionEvent, expired);
    return () => window.removeEventListener(apiSessionEvent, expired);
  }, []);

  function changeMode(nextMode: FormMode) {
    setMode(nextMode);
    if (nextMode === 'register') setRoleIntent('PATIENT');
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
      if (mode === 'register') {
        await api('register', {email, password});
        setMode('login');
        setMessage('Account created. Please sign in.');
      } else if (mode === 'invite') {
        const account: User = await api('invitations/accept', {token: invitationCode.trim(), password});
        setEmail(account.email);
        setInvitationCode('');
        setMode('login');
        setMessage('Invitation accepted. Sign in with your new password.');
      } else {
        setUser(await api('login', {email, password}));
      }
      setPassword('');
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
      setUser(null);
      setVisiblePassword(false);
    } catch {
      setFailed(true);
      setMessage('Unable to sign out. Retry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`wellness-app premium-portal ${user ? 'wellness-authenticated role-' + user.role.toLowerCase() : 'wellness-signin'}`}>
      <a href={user ? '#portal-overview' : '#auth-form'} className="skip-link">{hindi ? 'मुख्य सामग्री पर जाएँ' : 'Skip to content'}</a>
      {user ? <aside className="portal-sidebar">
        <a href="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span><span>AyurSutra<small>{hindi ? 'आपकी देखभाल का स्थान' : 'YOUR CARE SPACE'}</small></span></a>
        <p className="sidebar-caption">{hindi ? 'आपका कार्यस्थल' : 'YOUR WORKSPACE'}</p>
        <nav className="portal-menu" aria-label={hindi ? 'पोर्टल नेविगेशन' : 'Portal navigation'}>
          {([
            ['portal-overview', LayoutDashboard, hindi ? 'सारांश' : 'Overview'],
            ['portal-appointments', user.role === 'ADMIN' ? ShieldCheck : CalendarDays, user.role === 'ADMIN' ? (hindi ? 'चिकित्सक सत्यापन' : 'Practitioners') : (hindi ? 'अपॉइंटमेंट' : 'Appointments')],
            ['portal-journey', user.role === 'ADMIN' ? Settings2 : Sprout, user.role === 'ADMIN' ? (hindi ? 'क्लिनिक और उपचार' : 'Clinic management') : (hindi ? 'उपचार यात्रा' : 'Treatment journey')],
            ['portal-notices', Bell, hindi ? 'सूचनाएँ' : 'Notifications'],
            ['portal-workspace', PanelsTopLeft, hindi ? 'सभी उपकरण' : 'All care tools'],
            ['portal-account', UserRound, hindi ? 'खाता' : 'Account'],
          ] as const).filter(([target]) => !(pendingDoctor && ['portal-appointments', 'portal-journey'].includes(target))).map(([target, Icon, label]) => <a key={target} href={'#'+target} aria-current={activeSection === target ? 'location' : undefined} onClick={() => showSection(target)}><Icon aria-hidden="true"/><span>{label}</span></a>)}
        </nav>
        <div className="sidebar-note"><Sprout aria-hidden="true"/><strong>{hindi ? 'छोटे कदम। निरंतर देखभाल।' : 'Small steps. Connected care.'}</strong><p>{hindi ? 'आपकी उपचार यात्रा, आपके चिकित्सक के साथ।' : 'Your treatment journey, together with your practitioner.'}</p></div>
        <span className="sidebar-foot">{hindi ? 'आयुर्वेद से प्रेरित' : 'ROOTED IN AYURVEDA'}</span>
      </aside> : <aside className="auth-story"><a href="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span><span>AyurSutra<small>{hindi ? 'आयुर्वेद · देखभाल · जुड़ाव' : 'AYURVEDA · CARE · CONNECTION'}</small></span></a><div><p className="eyebrow">{hindi ? 'हर पड़ाव पर आपके साथ' : 'A LITTLE CLOSER TO BALANCE'}</p><h1>{hindi ? 'आपकी देखभाल।\nआपकी गति।' : <>Your care.<br/><em>Your own rhythm.</em></>}</h1><p>{hindi ? 'अपॉइंटमेंट से आगे की देखभाल तक, एक जुड़ी हुई आयुर्वेदिक यात्रा।' : 'From your first appointment to ongoing care. A more connected Ayurveda journey begins here.'}</p></div><BotanicalArt/><p className="auth-story-foot"><ShieldCheck aria-hidden="true"/>{hindi ? 'सुरक्षित सत्र · खाते के अनुसार पहुँच' : 'Secure sessions · Account-based access'}</p></aside>}
      <section className={`wellness-shell ${user ? 'wellness-dashboard' : 'wellness-login'}`}>
        <header className="wellness-brandbar">
          {user ? <span className="workspace-breadcrumb">{hindi ? 'मेरा कार्यस्थल' : 'My workspace'}<span>/</span>{hindi ? { PATIENT: 'रोगी', DOCTOR: 'चिकित्सक', ADMIN: 'व्यवस्थापक' }[user.role] : portalName[user.role]}</span> : <a href="/" className="auth-mobile-brand wellness-brand"><Leaf aria-hidden="true"/>AyurSutra</a>}
          <LanguageSwitch/>
        </header>
        {loading ? <p role="status">{hindi ? 'सत्र जाँचा जा रहा है…' : 'Checking session…'}</p> : user ? (
          <>
            <div className="dashboard-heading"><div><p className="eyebrow">{hindi ? 'आपसे जुड़ा हुआ' : 'CONNECTED TO YOU'}</p><h2>{hindi ? `${{ PATIENT: 'रोगी', DOCTOR: 'चिकित्सक', ADMIN: 'व्यवस्थापक' }[user.role]} पोर्टल` : `${portalName[user.role]} portal`}</h2></div><time dateTime={new Date().toISOString().slice(0,10)}><CalendarDays aria-hidden="true" size={16}/>{new Date().toLocaleDateString(hindi ? 'hi' : 'en', { weekday: 'short', month: 'long', day: 'numeric' })}</time></div>
            <section className="welcome-garden"><div><p className="eyebrow">{hindi ? 'नमस्ते, स्वागत है' : 'NAMASTE, WELCOME BACK'}</p><h1>{user.role === 'PATIENT' ? (hindi ? 'आपकी सेहत का एक शांत स्थान।' : 'A calmer space for your care.') : user.role === 'DOCTOR' ? (hindi ? 'हर रोगी, हर पड़ाव पर साथ।' : 'Thoughtful care starts with you.') : (hindi ? 'बेहतर देखभाल के पीछे आपकी टीम।' : 'Good care begins behind the scenes.')}</h1><p>{user.role === 'ADMIN' ? (hindi ? 'चिकित्सक सत्यापन, क्लिनिक और संचालन का प्रबंधन करें।' : 'Keep practitioners, clinics, and daily operations connected.') : (hindi ? 'अपॉइंटमेंट, उपचार और अगले कदम, एक ही जगह।' : 'Appointments, treatment journeys, and the next step. All in one place.')}</p><a href={'#' + welcomeTarget} onClick={() => showSection(welcomeTarget)} className="welcome-action">{pendingDoctor ? (hindi ? 'प्रोफ़ाइल देखें' : 'Review your profile') : user.role === 'ADMIN' ? (hindi ? 'चिकित्सकों का प्रबंधन' : 'Manage practitioners') : (hindi ? 'अपॉइंटमेंट देखें' : 'View appointments')}<ArrowUpRight aria-hidden="true" size={16}/></a></div><BotanicalArt/></section>
            <div id="portal-overview" tabIndex={-1}><Suspense fallback={<p role="status">{hindi ? 'सारांश लोड हो रहा है…' : 'Loading overview…'}</p>}><DashboardSummary key={user.id}/></Suspense></div>
            <div id="portal-notices" tabIndex={-1}><NotificationInbox key={user.id}/></div>
            <div id="portal-workspace" tabIndex={-1} className="space-y-5">
            {user.role === 'ADMIN' ? <><div id="portal-appointments" tabIndex={-1} className="workspace-section"><AdminDoctors/></div><div className="workspace-section"><AccountInvitationForm/></div><div id="portal-journey" tabIndex={-1} className="workspace-section"><CatalogManager/></div><div className="workspace-section"><AuditPanel/></div></> : (
              <>
                <div id="portal-profile" tabIndex={-1} className="workspace-section"><ProfileEditor key={user.id} role={user.role}/></div>
                {user.role === 'DOCTOR' && !user.verifiedAt ? <p>{copy('Appointment and availability tools unlock after an admin verifies your credentials.')}</p> : (
                  <>
                    <div id="portal-appointments" tabIndex={-1} className="workspace-section"><Appointments role={user.role}/></div>
                    {user.role === 'DOCTOR' && <div className="workspace-section"><Availability/></div>}
                    <div id="portal-journey" tabIndex={-1} className="workspace-section"><TreatmentJourney role={user.role}/></div>
                  </>
                )}
              </>
            )}
            </div>
            <div id="portal-account" tabIndex={-1} className="session-controls"><div className="account-identity"><span className="account-avatar"><UserRound aria-hidden="true"/></span><div><strong>{hindi ? 'आपका खाता' : 'Your account'}</strong><p>{user.email}</p></div></div><div className="flex flex-wrap gap-4">
              {user.emailVerifiedAt ? <span>{hindi ? 'ईमेल सत्यापित है' : 'Email verified'}</span> :
                <a href="/account/verify" className="underline">{hindi ? 'ईमेल सत्यापित करें' : 'Verify email'}</a>}
              <button className="underline" disabled={busy} onClick={() => signOut('logout')}>{hindi ? 'साइन आउट करें' : 'Sign out'}</button>
              <button className="underline" disabled={busy} onClick={() => signOut('logout-all')}>{hindi ? 'सभी उपकरणों से साइन आउट करें' : 'Sign out on all devices'}</button>
            </div></div>
          </>
        ) : (
          <form id="auth-form" aria-busy={busy} onSubmit={submit} className="space-y-4" key={mode}>
            <span className="auth-lock"><LockKeyhole aria-hidden="true"/></span>
            <p className="eyebrow">{hindi ? 'आपकी देखभाल से जुड़ें' : 'WELCOME TO YOUR CARE SPACE'}</p>
            <h2 className="text-xl font-semibold">{hindi ? hindiFormTitle[mode] : formTitle[mode]}</h2>
            <p className="wellness-intro">{hindi ? 'अपनी देखभाल और उपचार यात्रा से जुड़ें।' : 'Your appointments, treatment journey, and care team. Together in one place.'}</p>
            <div className="wellness-role-guide" aria-label={hindi ? 'एक साझा सुरक्षित साइन इन' : 'One secure sign-in for every role'}>
              {([['PATIENT', UserRound, hindi ? 'रोगी' : 'Patient'], ['DOCTOR', Stethoscope, hindi ? 'चिकित्सक' : 'Doctor'], ['ADMIN', ShieldCheck, hindi ? 'व्यवस्थापक' : 'Admin']] as const).map(([role, Icon, label]) => <button key={role} type="button" aria-pressed={roleIntent === role} onClick={() => { setRoleIntent(role); if (mode === 'register' && role !== 'PATIENT') changeMode('login'); }}><Icon aria-hidden="true"/>{label}</button>)}
            </div>
            <p className="auth-role-note">{roleIntent === 'PATIENT' ? (hindi ? 'अपनी अपॉइंटमेंट और उपचार यात्रा से जुड़ें।' : 'Access your appointments and personal care journey.') : roleIntent === 'DOCTOR' ? (hindi ? 'अपने चिकित्सक खाते से साइन इन करें। नए खातों के लिए आमंत्रण आवश्यक है।' : 'Use your practitioner account. New practitioners join by invitation.') : (hindi ? 'अपने अधिकृत व्यवस्थापक खाते से साइन इन करें।' : 'Sign in with your authorized clinic administrator account.')}</p>
            {mode === 'invite' ? (
              <label className="block">{hindi ? 'आमंत्रण कोड' : 'Invitation code'}
                <input className="block border rounded p-2 w-full" required value={invitationCode} onChange={event => setInvitationCode(event.target.value)} autoComplete="off" spellCheck={false}/>
              </label>
            ) : (
              <label className="block">{hindi ? 'ईमेल' : 'Email'}
                <input className="block border rounded p-2 w-full" type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email"/>
              </label>
            )}
            <div className="block"><label htmlFor="account-password">{hindi ? 'पासवर्ड' : 'Password'}</label>
              <span className="password-field"><input id="account-password" className="block border rounded p-2 w-full" type={visiblePassword ? 'text' : 'password'} minLength={12} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/><button type="button" aria-label={hindi ? (visiblePassword ? 'अक्षर छिपाएँ' : 'अक्षर दिखाएँ') : (visiblePassword ? 'Conceal characters' : 'Reveal characters')} aria-pressed={visiblePassword} onClick={() => setVisiblePassword(!visiblePassword)}>{visiblePassword ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}</button></span>
            </div>
            <button disabled={busy} className="bg-emerald-700 text-white rounded p-3 w-full">{busy ? (hindi ? 'कृपया प्रतीक्षा करें…' : 'Please wait…') : hindi ? hindiFormTitle[mode] : formTitle[mode]}</button>
            {mode === 'login' ? (
              <div className="flex flex-wrap gap-4">
                <a href="/account/verify" className="underline">{hindi ? 'सत्यापन लिंक प्राप्त करें' : 'Get a verification link'}</a>
                <a href="/account/reset" className="underline">{hindi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}</a>
                <button disabled={busy} type="button" className="underline" onClick={() => changeMode('register')}>{hindi ? 'रोगी खाता बनाएँ' : 'Create patient account'}</button>
                <button disabled={busy} type="button" className="underline" onClick={() => changeMode('invite')}>{hindi ? 'मेरे पास आमंत्रण है' : 'I have an invitation'}</button>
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
