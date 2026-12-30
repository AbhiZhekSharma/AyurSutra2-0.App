import { useEffect, useState, type FormEvent } from 'react';
import { Phone, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';

type Contact = { name: string; phone: string };
type Copy = (english: string, hindi: string) => string;
const endpoint = '/api/v1/profiles/patient/emergency-contacts';

export default function EmergencyContacts({ t }: { t: Copy }) {
  const [saved, setSaved] = useState<Contact[]>();
  const [draft, setDraft] = useState<Contact[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<'saved' | 'invalid' | 'failed'>();

  useEffect(() => {
    let active = true;
    apiFetch(endpoint).then(async response => {
      if (!response.ok) throw new Error();
      const data: { contacts: Contact[] } = await response.json();
      if (active) setSaved(data.contacts);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setSaveResult(undefined);
    try {
      const response = await apiFetch(endpoint, { contacts: draft }, 'PUT');
      if (response.status === 400) { setSaveResult('invalid'); return; }
      if (!response.ok) throw new Error();
      const data: { contacts: Contact[] } = await response.json();
      setSaved(data.contacts);
      setDraft(undefined);
      setSaveResult('saved');
    } catch {
      setSaveResult('failed');
    } finally {
      setSaving(false);
    }
  }

  function change(index: number, patch: Partial<Contact>) {
    setDraft(current => current?.map((contact, row) => row === index ? { ...contact, ...patch } : contact));
  }

  return <section className="patient-sos-location" aria-labelledby="emergency-contacts-heading">
    <h3 id="emergency-contacts-heading"><Users size={18} aria-hidden="true"/>{t('Emergency contacts', 'आपातकालीन संपर्क')}</h3>
    {!saved && !loadFailed && <p>{t('Loading contacts…', 'संपर्क लोड हो रहे हैं…')}</p>}
    {loadFailed && <>
      <p role="alert">{t('Could not load your contacts. You can still call 112 in India.', 'संपर्क लोड नहीं हुए। भारत में आप फिर भी 112 पर कॉल कर सकते हैं।')}</p>
      <button type="button" className="patient-action" onClick={() => { setLoadFailed(false); setAttempt(value => value + 1); }}>{t('Retry contacts', 'संपर्क फिर लोड करें')}</button>
    </>}
    {saved && !draft && <>
      {saved.length > 0 ? <ul className="patient-sos-contact-list">{saved.map(contact => <li key={contact.phone}>
        <a className="patient-action" href={'tel:' + contact.phone}><Phone size={16} aria-hidden="true"/>{t('Call', 'कॉल करें')}{' '}{contact.name}</a>
      </li>)}</ul> : <p>{t('No emergency contacts saved.', 'कोई आपातकालीन संपर्क सहेजा नहीं गया है।')}</p>}
      <button className="patient-action" type="button" onClick={() => {
        setSaveResult(undefined);
        setDraft(saved.length ? saved : [{ name: '', phone: '' }]);
      }}>{saved.length ? t('Edit emergency contacts', 'आपातकालीन संपर्क संपादित करें') : t('Add emergency contacts', 'आपातकालीन संपर्क जोड़ें')}</button>
    </>}
    {draft && <form className="patient-sos-contact-form" onSubmit={save}>
      <p>{t('Save up to three people you can call. AyurSutra does not notify them.', 'कॉल करने के लिए अधिकतम तीन संपर्क सहेजें। आयुर्सूत्र उन्हें सूचना नहीं भेजता।')}</p>
      <fieldset className="patient-sos-contact-form" disabled={saving}>
        {draft.map((contact, index) => <fieldset key={index} className="patient-sos-contact-form">
          <legend>{t('Contact', 'संपर्क')} {index + 1}</legend>
          <label>{t('Name', 'नाम')}<input value={contact.name} required maxLength={80} onChange={event => change(index, { name: event.target.value })}/></label>
          <label>{t('Phone with country code', 'देश कोड के साथ फ़ोन नंबर')}<input value={contact.phone} type="tel" required maxLength={30} placeholder="+12025550119" onChange={event => change(index, { phone: event.target.value })}/></label>
          <button className="patient-action" type="button" onClick={() => setDraft(draft.filter((_, row) => row !== index))}>{t('Remove contact', 'संपर्क हटाएँ')}</button>
        </fieldset>)}
        <div className="patient-sos-options">
          {draft.length < 3 && <button className="patient-action" type="button" onClick={() => setDraft([...draft, { name: '', phone: '' }])}>{t('Add another contact', 'एक और संपर्क जोड़ें')}</button>}
          <button className="patient-action" type="submit">{saving ? t('Saving…', 'सहेज रहे हैं…') : t('Save contacts', 'संपर्क सहेजें')}</button>
          <button className="patient-action" type="button" onClick={() => { setDraft(undefined); setSaveResult(undefined); }}>{t('Cancel editing', 'संपादन रद्द करें')}</button>
        </div>
      </fieldset>
    </form>}
    {saveResult === 'saved' && <p role="status">{t('Contacts saved.', 'संपर्क सहेजे गए।')}</p>}
    {saveResult === 'invalid' && <p role="alert">{t('Enter a name and a different phone number with country code for each contact.', 'हर संपर्क के लिए नाम और देश कोड सहित अलग फ़ोन नंबर दर्ज करें।')}</p>}
    {saveResult === 'failed' && <p role="alert">{t('Could not confirm the save. Reconnect and reload emergency help to check your contacts.', 'सहेजने की पुष्टि नहीं हुई। कनेक्शन लौटने पर आपातकालीन सहायता फिर खोलकर संपर्क जाँचें।')}</p>}
  </section>;
}
