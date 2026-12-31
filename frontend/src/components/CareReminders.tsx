import { useState, useEffect, type FormEvent } from 'react';
import { apiFetch, apiChangeEvent } from '@/lib/api';
import { useLanguage } from '@/lib/language';

import { names, careLabel } from '@/lib/care-labels';
export function ReminderHealth(){
  const hi=useLanguage()==='hi';
  const [summary,setSummary]=useState('');
  async function check(){
    try {
      const res=await apiFetch('/api/v1/notifications/care/health');
      if(!res.ok)throw Error();
      const data=await res.json();
      setSummary(hi?`अभी देय: ${data.due} · विफल: ${data.counts.FAILED??0}`:`Due now: ${data.due} · Failed: ${data.counts.FAILED??0}`);
    }catch{setSummary(hi?'स्थिति उपलब्ध नहीं है':'Queue status unavailable');}
  }
  return <section><button onClick={()=>void check()}>{hi?'अनुस्मारक कतार जाँचें':'Check reminder queue'}</button><p role="status">{summary}</p></section>;
}
type Prefs = { language:string; zone:string; quietStart:string; quietEnd:string; categories:string[] };
type Job = { id:string; planId:string|null; category:string; dueAt:string; status:string; attempts:number; patientInstructions:string|null };
type Data = {preferences:Prefs|null; upcoming:Job[]; history:Job[];todayActivities:{id:string;title:string;category:string;completedAt:string|null;skippedAt:string|null}[];
  therapies:{id:string;therapyName:string;reservation:{startsAt:string}}[];medications:{id:string;availableAt:string;prescription:{medication:string}|null}[]};
export function CareReminders({doctor=false,planId,sources=[]}:{doctor?:boolean; planId?:string; sources?:{category:string;id:string;label:string}[]}) {
  const hi = useLanguage() === 'hi';
  const t = (en:string,hindi:string)=>hi?hindi:en;
  const [data,setData]=useState<Data>();
  const [feedback,setFeedback]=useState('');
  const [busy,setBusy]=useState(false);
  const [open,setOpen]=useState(false);
  const [selectedSource, setSelectedSource] = useState('');
  const [version,refresh]=useState(0);
  useEffect(()=>{
    const sync=()=>refresh(n=>n+1);
    window.addEventListener(apiChangeEvent,sync);
    return ()=>window.removeEventListener(apiChangeEvent,sync);
  },[]);
  useEffect(()=>{
    let alive=true;
    if (!open) return;
    apiFetch(planId?`/api/v1/notifications/care?planId=${encodeURIComponent(planId)}`:'/api/v1/notifications/care').then(async response=>{
      if(!response.ok) throw Error();
      const result:Data=await response.json();
      if(alive)setData(result);
    }).catch(()=>{if(alive)setFeedback(hi?'लोड नहीं हुआ':'Unable to load reminder settings');});
    return ()=>{alive=false;};
  },[version,hi,open,planId]);
  async function save(path:`/api/v1/${string}`,body:unknown) {
    setBusy(true);
    try {
      const res=await apiFetch(path,body);
      if(!res.ok) throw Error();
      setFeedback(t('Saved.','सहेजा गया।'));
    }catch{setFeedback(t('Unable to save. Check consent, care record and time.','सहेज नहीं सके। सहमति, रिकॉर्ड और समय जाँचें।'));}
    finally{setBusy(false);}
  }
  const prefs=data?.preferences;
  const choices=doctor?sources:['MORNING','EVENING','CHECK_IN','HYDRATION'].map(category=>({category,id:'',label:careLabel(category,hi)}));
  const sourceKey = (source: {category: string; id: string}) => source.category + ':' + source.id;
  const selection = choices.find(choice => sourceKey(choice) === selectedSource) ?? choices[0];
  function schedule(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    if(selection)void save('/api/v1/notifications/care',{category:selection.category,source:selection.id||undefined,planId,days:Number(f.get('days')),at:new Date(String(f.get('time'))).toISOString(),
      ...(selection.category === 'CONDITION_CARE' ? { instructions: f.get('instructions') } : {})});
  }
  return <details onToggle={e=>setOpen(e.currentTarget.open)} className="space-y-3 rounded border p-3"><summary>{doctor?t('Plan reminders','योजना अनुस्मारक'):t('My daily care reminders','मेरे दैनिक देखभाल अनुस्मारक')}</summary>
    {prefs && data && <section><h3>{t("Today's activities","आज की गतिविधियाँ")}</h3>
      {data.todayActivities.length ? <><p>{data.todayActivities.filter(a=>a.completedAt).length} / {data.todayActivities.length} {t('completed','पूरी हुईं')}</p>
        <ul>{data.todayActivities.map(a=><li key={a.id}>{careLabel(a.category,hi)} · {a.title}</li>)}</ul></> : <p>{t('No activities assigned for today.','आज कोई गतिविधि निर्धारित नहीं है।')}</p>}</section>}
    {feedback && <p role="status">{feedback}</p>}
    {!data && <button onClick={()=>refresh(n=>n+1)}>{t('Reload settings','सेटिंग पुनः लोड करें')}</button>}
    {prefs && <form className="grid gap-2" onSubmit={e=>{
      e.preventDefault(); const f=new FormData(e.currentTarget);
      void save('/api/v1/notifications/care/preferences',{...Object.fromEntries(f),categories:f.getAll('categories')});
    }}>
      <label>{t('Reminder language','अनुस्मारक भाषा')} <select name="language" defaultValue={prefs.language}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>
      <label>{t('Time zone','समय क्षेत्र')} <input required name="zone" defaultValue={prefs.zone} list="care-zones"/></label>
      <datalist id="care-zones">{['Asia/Kolkata','Europe/London','America/New_York','UTC'].map(zone=><option key={zone}>{zone}</option>)}</datalist>
      <label>{t('Quiet from','शांत समय आरंभ')} <input required type="time" name="quietStart" defaultValue={prefs.quietStart}/></label>
      <label>{t('Quiet until','शांत समय समाप्त')} <input required type="time" name="quietEnd" defaultValue={prefs.quietEnd}/></label>
      <fieldset><legend>{t('Allow optional reminders','वैकल्पिक अनुस्मारक की अनुमति')}</legend>{Object.keys(names).map(k=><label className="mr-3 inline-block" key={k}><input type="checkbox" name="categories" value={k} defaultChecked={prefs.categories.includes(k)}/> {careLabel(k,hi)}</label>)}</fieldset>
      <button disabled={busy}>{t('Save preferences','पसंद सहेजें')}</button>
    </form>}
    {prefs && data && <ul>
      {data.therapies.map(s=><li key={s.id}>{s.therapyName} · {new Date(s.reservation.startsAt).toLocaleString(hi?'hi':'en',{timeZone:prefs.zone})}</li>)}
      {data.medications.map(m=><li key={m.id}>{m.prescription?.medication} · {new Date(m.availableAt).toLocaleString(hi?'hi':'en',{timeZone:prefs.zone})}</li>)}
    </ul>}
    {data && choices.length>0 && <form className="grid gap-2" onSubmit={schedule}>
      <label>{doctor?t('Approved care record','स्वीकृत देखभाल रिकॉर्ड'):t('Optional wellness message','वैकल्पिक कुशलक्षेम संदेश')}
        <select name="choice" value={selection ? sourceKey(selection) : ''} onChange={event => setSelectedSource(event.target.value)}>{choices.map(c=><option key={sourceKey(c)} value={sourceKey(c)}>{c.label}</option>)}</select>
      </label>
      {selection?.category === 'CONDITION_CARE' && <label>{t('Approved patient instructions', 'स्वीकृत रोगी निर्देश')}
        <textarea name="instructions" required maxLength={1000}/>
      </label>}
      <label>{t('First reminder (device time)','पहला अनुस्मारक (डिवाइस समय)')} <input required type="datetime-local" name="time"/></label>
      <label>{t('Number of daily reminders','दैनिक अनुस्मारकों की संख्या')} <input type="number" required min="1" max="14" defaultValue="1" name="days"/></label>
      <button disabled={busy}>{t('Schedule reminder','अनुस्मारक निर्धारित करें')}</button>
    </form>}
    {data && <ul>{[...data.upcoming,...data.history].filter(job=>!doctor||job.planId===planId).map(job=><li key={job.id}>
      {careLabel(job.category,hi)} · {new Date(job.dueAt).toLocaleString(hi?'hi':'en',{timeZone:prefs?.zone})} · {({PENDING:t('Scheduled','निर्धारित'),DELIVERED:t('In inbox','इनबॉक्स में'),FAILED:t('Failed','विफल'),CANCELLED:t('Cancelled','रद्द')} as Record<string,string>)[job.status]} · {t('Attempts','प्रयास')}: {job.attempts}
      {job.patientInstructions && <p>{job.patientInstructions}</p>}
      {job.status==='PENDING' && <>{!doctor && <button disabled={busy} onClick={()=>void save(`/api/v1/notifications/care/${job.id}/adjust`,{action:'SNOOZE'})}>{t('Postpone 30 minutes','30 मिनट टालें')}</button>}
      {doctor && <form onSubmit={e=>{e.preventDefault();void save(`/api/v1/notifications/care/${job.id}/adjust`,{action:'RESCHEDULE',at:new Date(String(new FormData(e.currentTarget).get('at'))).toISOString()});}}>
        <label>{t('New time','नया समय')}<input type="datetime-local" name="at" required/></label><button disabled={busy}>{t('Change reminder time','समय बदलें')}</button></form>}
      {doctor && <form onSubmit={e=>{e.preventDefault();void save(`/api/v1/notifications/care/${job.id}/instructions`,{instructions:new FormData(e.currentTarget).get('instructions')});}}>
        <label>{t('Patient reminder instructions','रोगी के लिए अनुस्मारक निर्देश')}<textarea required name="instructions" maxLength={1000} defaultValue={job.patientInstructions??''}/></label>
        <button disabled={busy}>{t('Save reminder instructions','अनुस्मारक निर्देश सहेजें')}</button></form>}
      <button disabled={busy} onClick={()=>void save(`/api/v1/notifications/care/${job.id}/adjust`,{action:'CANCEL'})}>{t('Cancel scheduled message','निर्धारित संदेश रद्द करें')}</button></>}
    </li>)}</ul>}
  </details>;
}
