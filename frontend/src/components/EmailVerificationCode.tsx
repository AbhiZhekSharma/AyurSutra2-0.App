import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

export default function EmailVerificationCode({ onVerified }: { onVerified: () => void }) {
  const hi = useLanguage() === 'hi';
  const [requested, setRequested] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(confirm: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(confirm ? '/api/v1/auth/verify/code/confirm' : '/api/v1/auth/verify/code/request', confirm ? { code } : {});
      if (response.ok) {
        if (confirm) onVerified();
        else {
          setRequested(true);
          setNotice(hi ? 'कोड के लिए अपना ईमेल देखें। नया कोड भेजने से पहले एक मिनट प्रतीक्षा करें।' : 'Check your email for a code. Wait one minute before requesting another.');
        }
      } else if (response.status === 400 && confirm) {
        setError(hi ? 'कोड अमान्य है, समाप्त हो गया है या प्रयास सीमा पूरी हो गई है।' : 'The code is invalid, expired, or has reached its attempt limit.');
      } else {
        setError(hi ? 'अभी अनुरोध पूरा नहीं हो सका। कुछ देर बाद फिर कोशिश करें।' : 'The request could not be completed. Try again shortly.');
      }
    } catch {
      setError(hi ? 'कनेक्शन नहीं हो सका। फिर कोशिश करें।' : 'Could not connect. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmCode(event: FormEvent) {
    event.preventDefault();
    void submit(true);
  }

  return <details className="basis-full">
    <summary>{hi ? 'कोड से ईमेल सत्यापित करें' : 'Verify email with a code'}</summary>
    <div className="space-y-3 mt-3" aria-busy={busy}>
      <button type="button" className="underline" disabled={busy} onClick={() => void submit(false)}>
        {requested ? (hi ? 'कोड दोबारा भेजें' : 'Resend code') : (hi ? 'कोड भेजें' : 'Send code')}
      </button>
      {notice && <p role="status">{notice}</p>}
      {requested && <form onSubmit={confirmCode} className="space-y-2">
        <label className="block">{hi ? 'आठ अंकों का कोड' : 'Eight-digit code'}
          <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8}
            value={code} onChange={event => setCode(event.target.value)} className="block border rounded p-2 w-full"/>
        </label>
        <button type="submit" className="underline" disabled={busy}>{hi ? 'कोड सत्यापित करें' : 'Verify code'}</button>
      </form>}
      {error && <p role="alert" className="workflow-feedback is-error">{error}</p>}
    </div>
  </details>;
}
