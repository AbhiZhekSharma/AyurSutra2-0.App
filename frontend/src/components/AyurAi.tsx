import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

type Answer = {message:string;entries:{source:string;text:string}[];action?:'portal-notices'|'portal-appointments';reference?:string;unavailable?:boolean};
type Turn = {question:string;answer:Answer};
const prompts = [
  ['My active prescriptions','मेरे सक्रिय पर्चे'],['My medication schedule','मेरी दवा का समय'],
  ['My treatment stages','मेरे उपचार चरण'],['My care instructions','मेरे देखभाल निर्देश'],
  ['Upcoming appointments','आगामी अपॉइंटमेंट'],['My daily activities','मेरी दैनिक गतिविधियाँ'],
  ['What is Ayurveda?','आयुर्वेद क्या है?'],['Herbal safety','जड़ी-बूटी सुरक्षा'],
];
export default function AyurAi({open,onClose,navigate}:{open:boolean;onClose:()=>void;navigate:(section:string)=>void}) {
  const hi=useLanguage()==='hi';
  const t=(en:string,hindi:string)=>hi?hindi:en;
  const [turns,setTurns]=useState<Turn[]>([]);
  const [question,setQuestion]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = panel.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [turns]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = panel.current;
    if (!open || !viewport || !dialog) return;
    const fit = () => {
      dialog.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
      dialog.style.setProperty('--chat-keyboard-inset', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [open]);
  async function ask(value:string){
    const prompt=value.trim();
    if(!prompt||busy)return;
    setBusy(true); setError(false);
    try{
      const response=await apiFetch('/api/v1/ayurai/ask',{question:prompt,language:hi?'hi':'en'});
      if(!response.ok)throw Error();
      const answer:Answer=await response.json();
      setTurns(previous=>[...previous.slice(-7),{question:prompt,answer}]);
      setQuestion('');
    }catch{setError(true);setQuestion(prompt);}finally{setBusy(false);}
  }
  function submit(event:FormEvent){event.preventDefault();void ask(question);}
  return <dialog ref={panel} id="portal-ayurai" aria-labelledby="ayurai-heading" onClose={onClose} className="patient-chat">
    <div className="patient-chat-header"><h3 id="ayurai-heading">{t('AyurAI care assistant','आयुरएआई देखभाल सहायक')}</h3><button autoFocus type="button" onClick={onClose} aria-label={t('Close AyurAI','आयुरएआई बंद करें')}><X aria-hidden="true" size={20}/></button></div>
    <div className="patient-chat-body" ref={log}>
      <p>{t('Ask about your saved care plan or explore Ayurveda.','अपनी दर्ज देखभाल योजना के बारे में पूछें या आयुर्वेद को समझें।')}</p>
      <div className="flex flex-wrap gap-2">{prompts.map(([en,hindi])=><button className="min-h-11 rounded border px-3" key={en} disabled={busy} onClick={()=>void ask(t(en,hindi))}>{t(en,hindi)}</button>)}</div>
      <div role="log" aria-label={t('Conversation','बातचीत')} aria-live="polite" aria-relevant="additions" className="space-y-3">
        {turns.map(({question:asked,answer},i)=><article key={i+'-'+asked} className="my-3 break-words rounded border p-3">
          <h3 className="font-semibold">{asked}</h3><p>{answer.message}</p>
          {answer.unavailable && <p>{t('Using the saved-record assistant.','दर्ज रिकॉर्ड वाला सहायक उपयोग में है।')}</p>}
          <ul>{answer.entries.map((item,index)=><li className="my-2" key={index}><p className="whitespace-pre-wrap">{item.text}</p><small>{t('Source','स्रोत')} · {item.source}</small></li>)}</ul>
          {answer.reference && <a href={answer.reference} target="_blank" rel="noreferrer">NCCIH · {t('Ayurvedic Medicine: In Depth','आयुर्वेद पर शैक्षिक जानकारी')}</a>}
          {answer.action && <a href={answer.action==='portal-notices'?'#portal-care-reminders':'#portal-appointments'} onClick={()=>navigate(answer.action==='portal-notices'?'portal-care-reminders':'portal-appointments')}>{t('Review and confirm in the portal','पोर्टल में जाँचें और पुष्टि करें')}</a>}
        </article>)}
      </div>
    </div>
      <form onSubmit={submit} className="patient-chat-form grid gap-2"><label>{t('Your question','आपका प्रश्न')}<textarea rows={2} className="block w-full rounded border p-2" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={600} required disabled={busy}/></label>
        <button className="min-h-11" disabled={busy||!question.trim()}>{t('Ask AyurAI','आयुरएआई से पूछें')}</button></form>
      {busy && <p role="status">{t('Looking up your answer…','उत्तर खोज रहे हैं…')}</p>}
      {error && <p role="alert">{t('Unable to retrieve the answer.','उत्तर प्राप्त नहीं हुआ।')} <button onClick={()=>void ask(question)}>{t('Retry','फिर प्रयास करें')}</button></p>}
      {turns.length>0 && <button disabled={busy} onClick={()=>setTurns([])}>{t('Clear conversation','बातचीत साफ़ करें')}</button>}
  </dialog>;
}
