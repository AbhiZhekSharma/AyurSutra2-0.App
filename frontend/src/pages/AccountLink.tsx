import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Leaf, LoaderCircle, LockKeyhole, MailCheck } from 'lucide-react';
import LanguageSwitch from '@/components/LanguageSwitch';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

export default function AccountLink({ purpose }: { purpose: 'reset' | 'verify' }) {
  const verification = purpose === 'verify';
  const hi = useLanguage() === 'hi';
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<'invalid' | 'limit' | 'offline' | 'failed'>();
  useEffect(() => {
    function openLink() {
      if (!window.location.hash) return;
      setToken(window.location.hash.slice(1));
      setDone(false);
      setError(undefined);
      setPassword('');
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => window.removeEventListener('hashchange', openLink);
  }, []);
  const verifyTitle = hi ? 'ईमेल सत्यापित करें' : 'Verify email';
  const title = verification ? verifyTitle : token ? (hi ? 'नया पासवर्ड चुनें' : 'Choose a new password') : (hi ? 'पासवर्ड रीसेट करें' : 'Reset password');
  const sent = hi ? 'यदि खाता उपलब्ध है, तो अपने ईमेल में नया लिंक देखें।' : 'If your account is eligible, check your email for a new link.';
  const verified = hi ? 'आपका ईमेल सत्यापित हो गया है।' : 'Your email is verified.';
  const complete = verification ? verified : hi ? 'पासवर्ड बदल गया है। नए पासवर्ड से साइन इन करें।' : 'Your password has changed. Sign in with your new password.';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const response = token ? await apiFetch(`/api/v1/auth/${purpose}/confirm`, verification ? { token } : { token, password }) :
        await apiFetch(`/api/v1/auth/${purpose}/request`, { email });
      if (!response.ok) {
        setError(response.status === 429 ? 'limit' : response.status === 503 ? 'offline' : response.status === 400 && token ? 'invalid' : 'failed');
        return;
      }
      setPassword('');
      setDone(true);
    } catch { setError('failed'); }
    finally { setBusy(false); }
  }
  return <main className="account-shell">
    <header className="account-header">
      <Link to="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span>AyurSutra</Link>
      <LanguageSwitch/>
    </header>
    <section className="account-card" aria-labelledby="account-title">
    <span className="auth-lock">{verification ? <MailCheck aria-hidden="true"/> : <LockKeyhole aria-hidden="true"/>}</span>
    <h1 id="account-title">{title}</h1>
    {done ? <p className="workflow-feedback" role="status">{token ? complete : sent}</p> :
      <form onSubmit={submit} aria-busy={busy} className="space-y-4">
        {token && verification && <p>{hi ? 'अपने ईमेल पते की पुष्टि करने के लिए नीचे बटन दबाएँ।' : 'Select the button below to confirm your email address.'}</p>}
        {token && !verification && <label className="block">{hi ? 'नया पासवर्ड (12–128 अक्षर)' : 'New password (12–128 characters)'}
          <input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} className="block border rounded p-2 w-full"/></label>}
        {!token && <label className="block">{hi ? 'ईमेल' : 'Email'}<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} className="block border rounded p-2 w-full"/></label>}
        <button disabled={busy} className="premium-button">{busy && <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true"/>}{token ? (verification ? verifyTitle : hi ? 'पासवर्ड बदलें' : 'Change password') : (hi ? 'लिंक भेजें' : 'Send link')}</button>
      </form>}
    {error && <p className="workflow-feedback is-error" role="alert">{error === 'offline' ? (hi ? 'ईमेल सेवा अभी उपलब्ध नहीं है। कुछ देर बाद फिर कोशिश करें।' : 'Email delivery is temporarily unavailable. Please try again later.') : error === 'limit' ? (hi ? 'कुछ देर बाद फिर कोशिश करें।' : 'Too many requests. Please try again later.') :
      error === 'invalid' ? (hi ? 'यह लिंक अमान्य है या इसकी अवधि समाप्त हो गई है।' : 'This link is invalid or has expired.') :
      (hi ? 'अनुरोध पूरा नहीं हुआ। फिर कोशिश करें।' : 'Request failed. Please try again.')}</p>}
    {((token && error) || (done && !token)) && <button className="underline" onClick={() => { setToken(''); setDone(false); setError(undefined); setPassword(''); }}>{hi ? 'नया लिंक अनुरोध करें' : 'Request another link'}</button>}
    <Link to="/portal" className="wellness-back"><ArrowLeft aria-hidden="true"/>{hi ? 'साइन इन पर लौटें' : 'Back to sign in'}</Link>
    </section>
  </main>;
}
