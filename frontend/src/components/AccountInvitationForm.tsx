import { useWorkflowCopy } from '@/lib/workflow-copy';
import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

type Invitation = { token: string; expiresAt: string; role: 'DOCTOR' | 'ADMIN'; emailStatus?: 'accepted' | 'unavailable' };

export default function AccountInvitationForm() {
  const copy = useWorkflowCopy();
  const hindi = useLanguage() === 'hi';
  const [role, setRole] = useState<Invitation['role']>('DOCTOR');
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setInvitation(null);
    try {
      const response = await apiFetch('/api/v1/admin/invitations', { email: form.get('email'), role, sendEmail: form.has('sendEmail') });
      if (!response.ok) throw new Error(response.status === 409 ? 'An invitation cannot be issued for this account.' : 'Unable to issue an invitation. Try again.');
      setInvitation({ ...await response.json(), role });
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{copy("Invite a doctor or admin")}</h2>
      <form onSubmit={submit} className="space-y-2">
        <label className="block">{copy("Recipient email")}
          <input className="block w-full rounded border p-2" type="email" name="email" autoComplete="off" required maxLength={254}/>
        </label>
        <label className="block">{copy("Role")}
          <select className="block w-full rounded border p-2" name="role" value={role} disabled={busy} onChange={event => setRole(event.target.value as Invitation['role'])}>
            <option value="DOCTOR">{copy("Doctor")}</option>
            <option value="ADMIN">{copy("Admin")}</option>
          </select>
        </label>
        {role === 'DOCTOR' && <label className="flex items-center gap-2">
          <input type="checkbox" name="sendEmail" disabled={busy}/>
          {hindi ? 'चिकित्सक को आमंत्रण ईमेल भेजें' : 'Email the doctor invitation'}
        </label>}
        <button disabled={busy} className="rounded border p-2">{copy(busy ? 'Creating invitation…' : 'Create invitation')}</button>
      </form>
      {message && <p role="status">{copy(message)}</p>}
      {invitation && (
        <div className="space-y-2" aria-live="polite">
          {invitation.emailStatus === 'accepted' && <p>{hindi ? 'ईमेल सेवा ने आमंत्रण स्वीकार किया।' : 'The email service accepted the invitation.'}</p>}
          {invitation.emailStatus === 'unavailable' && <p>{hindi ? 'ईमेल भेजने की पुष्टि नहीं हो सकी। नीचे दिया गया कोड निजी रूप से साझा करें।' : 'Email delivery could not be confirmed. Share the code below privately.'}</p>}
          <label className="block">{copy("One-time invitation code")}
            <input className="block w-full rounded border p-2 font-mono" readOnly value={invitation.token} onFocus={event => event.target.select()}/>
          </label>
          <p>{copy('Share this code privately with the recipient.')} {copy('Expires')}: {new Date(invitation.expiresAt).toLocaleString(document.documentElement.lang)}.</p>
          {invitation.role === 'ADMIN' && <a className="underline" href="/portal?invitation=admin" target="_blank" rel="noopener noreferrer">{copy('Administrator invitation page')}</a>}
          <button type="button" className="underline" onClick={() => setInvitation(null)}>{copy("Hide code")}</button>
        </div>
      )}
    </section>
  );
}
