import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

type Answer = {
  message: string;
  entries: { source: string; text: string }[];
  action?: 'portal-notices' | 'portal-appointments';
  emergency?: boolean;
  reference?: string;
  hosted?: boolean;
  unavailable?: boolean;
  recordOnly?: boolean;
  topic?: string;
};
type Message = { text: string; sentAt: string };
type Turn = { patient: Message; assistant: Answer; answeredAt: string };
const prompts = [
  ['My active prescriptions', 'मेरे सक्रिय पर्चे'], ['My medication schedule', 'मेरी दवा का समय'],
  ['My treatment stages', 'मेरे उपचार चरण'], ['My care instructions', 'मेरे देखभाल निर्देश'],
  ['Upcoming appointments', 'आगामी अपॉइंटमेंट'], ['My daily activities', 'मेरी दैनिक गतिविधियाँ'],
];
const educationPrompts = [
  ['What is Ayurveda?', 'आयुर्वेद क्या है?'], ['Herbal safety', 'जड़ी-बूटी सुरक्षा'],
];

export default function AyurAi({ open, onClose, navigate }: { open: boolean; onClose: () => void; navigate: (section: string) => void }) {
  const language = useLanguage();
  const t = (en: string, hi: string) => language === 'hi' ? hi : en;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [outgoing, setOutgoing] = useState<Message>();
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [access, setAccess] = useState<{ allowed: boolean; recordOnly: boolean }>();
  const [accessFailed, setAccessFailed] = useState(false);
  const [accessAttempt, setAccessAttempt] = useState(0);
  const panel = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const requestRunning = useRef(false);

  useEffect(() => {
    const dialog = panel.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    apiFetch('/api/v1/ayurai/access').then(async response => {
      if (!response.ok) throw new Error();
      const result: { allowed: boolean; recordOnly: boolean } = await response.json();
      if (current) { setAccess(result); setAccessFailed(false); }
    }).catch(() => { if (current) setAccessFailed(true); });
    return () => { current = false; };
  }, [open, accessAttempt]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, state, open]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = panel.current;
    if (!open || !viewport || !dialog) return;
    const fit = () => {
      dialog.style.setProperty('--chat-viewport-height', viewport.height + 'px');
      dialog.style.setProperty('--chat-keyboard-inset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [open]);

  async function send(message: Message) {
    if (requestRunning.current) return;
    requestRunning.current = true;
    setOutgoing(message);
    setState('sending');
    const previousTopic = [...turns].reverse().find(turn => turn.assistant.topic)?.assistant.topic;
    try {
      const response = await apiFetch('/api/v1/ayurai/ask', { question: message.text, language, previousTopic });
      if (response.status === 403) {
        setAccess({ allowed: false, recordOnly: true });
        setTurns([]);
        setOutgoing(undefined);
        setState('idle');
        return;
      }
      if (!response.ok) throw new Error();
      const assistant: Answer = await response.json();
      setTurns(history => [...history.slice(-49), { patient: message, assistant, answeredAt: new Date().toISOString() }]);
      setOutgoing(undefined);
      setState('idle');
    } catch {
      setState('failed');
    } finally {
      requestRunning.current = false;
    }
  }

  function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || !access?.allowed || requestRunning.current) return;
    setDraft('');
    void send({ text: trimmed, sentAt: new Date().toISOString() });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask(draft);
  }

  function timestamp(value: string) {
    return <time dateTime={value}>{new Date(value).toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })}</time>;
  }

  function patientMessage(message: Message) {
    return <div className="ayurai-bubble ayurai-outgoing">
      <span className="sr-only">{t('You', 'आप')}</span>
      <p>{message.text}</p>{timestamp(message.sentAt)}
    </div>;
  }

  const sending = state === 'sending';

  return <dialog ref={panel} id="portal-ayurai" aria-labelledby="ayurai-heading" onClose={onClose} className="patient-chat">
    <header className="patient-chat-header">
      <span className="ayurai-avatar"><Sparkles size={20} aria-hidden="true"/></span>
      <div><h3 id="ayurai-heading">{t('AyurAI care assistant', 'आयुरएआई देखभाल सहायक')}</h3><p>{t('Appointments, records and care', 'अपॉइंटमेंट, रिकॉर्ड और देखभाल')}</p></div>
      <button autoFocus type="button" onClick={onClose} aria-label={t('Close AyurAI', 'आयुरएआई बंद करें')}><X aria-hidden="true" size={20}/></button>
    </header>
    <div className="patient-chat-body" ref={log}>
      {!access && !accessFailed && <p role="status">{t('Checking AyurAI access…', 'आयुरएआई की पहुँच जाँची जा रही है…')}</p>}
      {accessFailed && <div role="alert" className="ayurai-bubble">{t('Could not check AyurAI access.', 'आयुरएआई की पहुँच जाँची नहीं जा सकी।')} <button type="button" onClick={() => { setAccessFailed(false); setAccessAttempt(value => value + 1); }}>{t('Retry', 'फिर प्रयास करें')}</button></div>}
      {access?.allowed === false && <p className="ayurai-bubble">{t('AyurAI is available to enrolled synthetic demo accounts.', 'आयुरएआई नामांकित कृत्रिम डेमो खातों के लिए उपलब्ध है।')}</p>}
      {access?.allowed && <>
      <div className="ayurai-bubble"><strong>{t('Namaste. How can I help?', 'नमस्ते। मैं आपकी कैसे मदद करूँ?')}</strong>
        <p>{access.recordOnly ? t('This demo can show your saved appointments and care records.', 'यह डेमो आपके सहेजे गए अपॉइंटमेंट और देखभाल रिकॉर्ड दिखा सकता है।') : t('Ask about appointments, prescriptions, or your care plan.', 'अपॉइंटमेंट, पर्चे या अपनी देखभाल योजना के बारे में पूछें।')}</p></div>
      <details className="ayurai-prompts" open={turns.length === 0 && !outgoing}>
        <summary>{t('Suggested questions', 'सुझाए गए प्रश्न')}</summary>
        <div>{(access.recordOnly ? prompts : [...prompts, ...educationPrompts]).map(([en, hi]) => <button type="button" key={en} disabled={sending} onClick={() => { ask(t(en, hi)); composer.current?.focus(); }}>{t(en, hi)}</button>)}</div>
      </details>
      <div role="log" aria-label={t('Conversation', 'बातचीत')} aria-live="polite" aria-relevant="additions text" className="ayurai-conversation">
        {turns.map(({ patient, assistant, answeredAt }, index) => {
          const destination = assistant.action === 'portal-notices' ? 'portal-care-reminders' : 'portal-appointments';
          return <div className="ayurai-turn" key={patient.sentAt + index}>
            {patientMessage(patient)}
            <div className="ayurai-bubble">
              <span className="ayurai-speaker">AyurAI</span>
              <p>{assistant.message}</p>
              {assistant.emergency && <a href="tel:112">{t('Call 112 in India', 'भारत में 112 पर कॉल करें')}</a>}
              {assistant.unavailable && <small>{t('The conversational model is unavailable.', 'संवाद मॉडल अभी उपलब्ध नहीं है।')}</small>}
              {assistant.hosted && <small>{t('Hosted demo reply', 'होस्टेड डेमो उत्तर')}</small>}
              {assistant.recordOnly && <small>{t('Saved-record mode is active.', 'दर्ज रिकॉर्ड मोड सक्रिय है।')}</small>}
              {assistant.entries.length > 0 && <ul className="ayurai-sources">{assistant.entries.map((item, itemIndex) => <li key={itemIndex}>
                <p>{item.text}</p><small>{t('Source', 'स्रोत')} · {item.source}</small>
              </li>)}</ul>}
              {assistant.reference && <a href={assistant.reference} target="_blank" rel="noreferrer">{t('Read the NCCIH source', 'NCCIH स्रोत पढ़ें')}</a>}
              {assistant.action && <a href={'#' + destination} onClick={() => navigate(destination)}>{t('Review and confirm in the portal', 'पोर्टल में जाँचें और पुष्टि करें')}</a>}
              {timestamp(answeredAt)}
            </div>
          </div>;
        })}
        {outgoing && patientMessage(outgoing)}
        {sending && <div className="ayurai-bubble ayurai-typing" role="status"><span aria-hidden="true">•••</span>{t('AyurAI is replying…', 'आयुरएआई जवाब दे रहा है…')}</div>}
        {state === 'failed' && outgoing && <div className="ayurai-bubble" role="alert">{t('The reply could not be loaded.', 'उत्तर लोड नहीं हुआ।')} <button type="button" onClick={() => void send(outgoing)}>{t('Retry', 'फिर प्रयास करें')}</button></div>}
      </div>
      </>}
    </div>
    {access?.allowed && <footer className="ayurai-footer">
      <form onSubmit={submit} className="patient-chat-form">
        <label className="sr-only" htmlFor="ayurai-composer">{t('Your question', 'आपका प्रश्न')}</label>
        <textarea ref={composer} id="ayurai-composer" rows={2} value={draft} placeholder={t('Message AyurAI…', 'आयुरएआई को संदेश लिखें…')} onChange={event => setDraft(event.target.value)} maxLength={600}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            ask(draft);
          }}/>
        <button type="submit" disabled={sending || !draft.trim()} aria-label={t('Ask AyurAI', 'आयुरएआई से पूछें')}><Send size={19} aria-hidden="true"/></button>
      </form>
      {turns.length > 0 && <button type="button" className="ayurai-clear" disabled={sending} onClick={() => { setTurns([]); setOutgoing(undefined); setDraft(''); setState('idle'); composer.current?.focus(); }}>{t('Clear conversation', 'बातचीत साफ़ करें')}</button>}
    </footer>}
  </dialog>;
}
