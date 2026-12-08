import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLanguage, type Language } from '@/lib/language';
import LanguageSwitch from './LanguageSwitch';

type Signup = { displayName: string; email: string; password: string; privacyAcknowledged: true; timeZone: string; uiLanguage: Language };
type Field = 'displayName' | 'email' | 'password' | 'confirmation' | 'privacy';
const fields: Field[] = ['displayName', 'email', 'password', 'confirmation', 'privacy'];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function PatientSignup({ onSubmit, onCancel }: {
  onSubmit: (signup: Signup) => Promise<void>;
  onCancel: () => void;
}) {
  const hi = useLanguage() === 'hi';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [invalidSubmission, setInvalidSubmission] = useState(false);
  const title = hi ? 'रोगी खाता बनाएँ' : 'Create patient account';
  const errors: Partial<Record<Field, string>> = {
    displayName: !name.trim() || name.trim().length > 100 ? (hi ? 'अपना पूरा नाम भरें (100 अक्षरों तक)।' : 'Enter your full name, up to 100 characters.') : undefined,
    email: !emailPattern.test(email.trim()) || email.trim().length > 254 ? (hi ? 'सही ईमेल पता भरें।' : 'Enter a valid email address.') : undefined,
    password: password.length < 12 || password.length > 128 ? (hi ? '12 से 128 अक्षरों का पासवर्ड चुनें।' : 'Use 12 to 128 characters.') : undefined,
    confirmation: !confirmation || confirmation !== password ? (hi ? 'दोनों पासवर्ड एक जैसे होने चाहिए।' : 'Enter the same password again.') : undefined,
    privacy: !privacy ? (hi ? 'खाता बनाने से पहले जानकारी के उपयोग की पुष्टि करें।' : 'Acknowledge the account data notice to continue.') : undefined,
  };
  const strength = !password ? 0 : password.length < 12 ? 1 :
    password.length >= 16 && new Set(password).size >= 8 ? 4 : new Set(password).size >= 7 ? 3 : 2;
  const strengthText = (hi ? ['पासवर्ड भरें', 'बहुत छोटा', 'सुधार करें', 'ठीक', 'मज़बूत'] :
    ['Enter a password', 'Too short', 'Could be stronger', 'Fair', 'Strong'])[strength];

  function inputs(field: Field, help?: string) {
    const hasError = Boolean(touched[field] && errors[field]);
    return {
      id: 'signup-' + field, name: field, 'aria-invalid': hasError || undefined,
      'aria-describedby': [help, hasError ? 'signup-error-' + field : undefined].filter(Boolean).join(' ') || undefined,
      onBlur: () => setTouched(previous => ({ ...previous, [field]: true })),
    };
  }

  function error(field: Field) {
    return touched[field] && errors[field] ? <p id={'signup-error-' + field} className="signup-inline-error">{errors[field]}</p> : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const first = fields.find(field => errors[field]);
    if (first) {
      setInvalidSubmission(true);
      setTouched({ displayName: true, email: true, password: true, confirmation: true, privacy: true });
      const invalid = event.currentTarget.elements.namedItem(first);
      if (invalid instanceof HTMLElement) invalid.focus();
      return;
    }
    setBusy(true);
    setFailed(false);
    setInvalidSubmission(false);
    try {
      await onSubmit({ displayName: name.trim(), email: email.trim(), password, privacyAcknowledged: true,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', uiLanguage: hi ? 'hi' : 'en' });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <form id="auth-form" className="signup-form" onSubmit={submit} aria-busy={busy} tabIndex={-1} noValidate>
    <span className="auth-lock"><LockKeyhole aria-hidden="true"/></span>
    <h2>{title}</h2>
    <LanguageSwitch disabled={busy}/>
    <fieldset className="signup-fields" disabled={busy}>
      <div>
        <label htmlFor="signup-displayName">{hi ? 'पूरा नाम' : 'Full name'}</label>
        <input {...inputs('displayName')} value={name} onChange={event => setName(event.target.value)} autoComplete="name" required maxLength={100}/>
        {error('displayName')}
      </div>
      <div>
        <label htmlFor="signup-email">{hi ? 'ईमेल' : 'Email'}</label>
        <input {...inputs('email')} type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required maxLength={254}/>
        {error('email')}
      </div>
      <div>
        <label htmlFor="signup-password">{hi ? 'पासवर्ड' : 'Password'}</label>
        <span className="password-field">
          <input {...inputs('password', 'signup-password-help')} type={visible ? 'text' : 'password'} value={password}
            onChange={event => setPassword(event.target.value)} autoComplete="new-password" required minLength={12} maxLength={128}/>
          <button type="button" aria-pressed={visible} aria-label={visible ? (hi ? 'पासवर्ड छिपाएँ' : 'Hide passwords') : (hi ? 'पासवर्ड दिखाएँ' : 'Show passwords')}
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}</button>
        </span>
        <div className="signup-meter"><meter min={0} max={4} value={strength} aria-label={hi ? 'पासवर्ड की मज़बूती' : 'Password strength'}/><span>{strengthText}</span></div>
        <p id="signup-password-help">{hi ? 'कम से कम 12 अक्षर। एक लंबा, अनोखा पासफ़्रेज़ बेहतर है।' : 'At least 12 characters. A long, unique passphrase works well.'}</p>
        {error('password')}
      </div>
      <div>
        <label htmlFor="signup-confirmation">{hi ? 'पासवर्ड की पुष्टि करें' : 'Confirm password'}</label>
        <input {...inputs('confirmation')} type={visible ? 'text' : 'password'} value={confirmation}
          onChange={event => setConfirmation(event.target.value)} autoComplete="new-password" required maxLength={128}/>
        {error('confirmation')}
      </div>
      <div className="signup-privacy">
        <input {...inputs('privacy')} type="checkbox" checked={privacy} onChange={event => setPrivacy(event.target.checked)} required/>
        <label htmlFor="signup-privacy">{hi ? 'मैं समझता/समझती हूँ कि AyurSutra मेरे खाते और देखभाल के लिए मेरे नाम और ईमेल का उपयोग करता है।' : 'I understand that AyurSutra uses my name and email to manage my account and support my care.'}</label>
        {error('privacy')}
      </div>
    </fieldset>
    {invalidSubmission && fields.some(field => errors[field]) && <p className="workflow-feedback is-error" role="alert">{hi ? 'आगे बढ़ने से पहले चिह्नित फ़ील्ड ठीक करें।' : 'Check the highlighted fields before continuing.'}</p>}
    {failed && <p className="workflow-feedback is-error" role="alert">{hi ? 'अनुरोध पूरा नहीं हुआ। कुछ देर बाद फिर कोशिश करें।' : 'We could not process this request. Check your connection or try again in a few minutes.'}</p>}
    <button className="premium-button signup-submit" disabled={busy}>{busy ? (hi ? 'अनुरोध भेजा जा रहा है…' : 'Submitting…') : title}</button>
    <button type="button" className="underline" disabled={busy} onClick={onCancel}>{hi ? 'साइन इन पर लौटें' : 'Back to sign in'}</button>
  </form>;
}
