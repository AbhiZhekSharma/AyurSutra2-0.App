import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Droplets, Smile } from 'lucide-react';
import { apiChangeEvent, apiFetch } from '@/lib/api';
import { useLanguage } from '@/lib/language';

const moods = {
  GREAT: ['Great', 'बहुत अच्छा'], GOOD: ['Good', 'अच्छा'], OKAY: ['Okay', 'ठीक'],
  TIRED: ['Tired', 'थका हुआ'], STRESSED: ['Stressed', 'तनाव में'],
} as const;
type Mood = keyof typeof moods;
type Summary = {
  today: string;
  restricted: boolean;
  moods: { day: string; mood: Mood }[];
  hydration: { day: string; amountMl: number }[];
};

export default function PatientWellness({ dayKey }: { dayKey: string }) {
  const language = useLanguage();
  const t = (en: string, hi: string) => language === 'hi' ? hi : en;
  const [data, setData] = useState<Summary>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skippedDay, setSkippedDay] = useState<string>();
  const [amount, setAmount] = useState('');
  const [feedback, setFeedback] = useState<'mood' | 'hydration' | 'restriction' | 'error'>();
  const inFlight = useRef(false);
  const pendingHydration = useRef<{ requestId: string; amountMl: number }>();
  const loadVersion = useRef(0);

  const refresh = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const response = await apiFetch('/api/v1/wellness');
      if (!response.ok) throw new Error();
      const result: Summary = await response.json();
      if (version === loadVersion.current) { setData(result); setLoadFailed(false); }
    } catch {
      if (version === loadVersion.current) setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    const version = loadVersion;
    const load = () => { if (!inFlight.current) void refresh(); };
    void refresh();
    window.addEventListener(apiChangeEvent, load);
    return () => { version.current++; window.removeEventListener(apiChangeEvent, load); };
  }, [refresh, dayKey]);

  async function save(kind: 'mood' | 'hydration', body: { mood: Mood } | { requestId: string; amountMl: number }) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await apiFetch(`/api/v1/wellness/${kind}`, body, kind === 'mood' ? 'PUT' : 'POST');
      if (kind === 'hydration' && response.status === 403) {
        setFeedback('restriction');
        await refresh();
        return;
      }
      if (!response.ok) throw new Error();
      if (kind === 'hydration') { setAmount(''); pendingHydration.current = undefined; }
      setFeedback(kind);
      await refresh();
    } catch { setFeedback('error'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  function addWater(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    const amountMl = Number(amount);
    if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 5000) return;
    if (pendingHydration.current?.amountMl !== amountMl) {
      pendingHydration.current = { requestId: crypto.randomUUID(), amountMl };
    }
    void save('hydration', pendingHydration.current);
  }

  const todayMood = data?.moods.find(entry => entry.day === data.today)?.mood;
  const todayWater = data?.hydration.find(entry => entry.day === data.today)?.amountMl;
  const historyDays = data ? [...new Set([...data.moods, ...data.hydration].map(entry => entry.day))].sort().reverse() : [];
  const moodName = (mood: Mood) => moods[mood][language === 'hi' ? 1 : 0];
  const ml = (value: number) => new Intl.NumberFormat(language, { style: 'unit', unit: 'milliliter' }).format(value);
  const feedbackCopy = {
    mood: t('Check-in saved.', 'आज की स्थिति सहेजी गई।'),
    hydration: t('Water entry saved.', 'जल सेवन दर्ज किया गया।'),
    restriction: t('Hydration logging is paused while your care plan has a restriction.', 'देखभाल योजना में प्रतिबंध के कारण जल सेवन दर्ज करना रुका है।'),
    error: t('Could not save. Try again.', 'सहेजा नहीं जा सका। फिर कोशिश करें।'),
  };

  return <section className="patient-wellness patient-card" aria-labelledby="patient-wellness-title">
    <h4 id="patient-wellness-title"><span className="patient-card-icon"><Smile size={19} aria-hidden="true"/></span>{t('Daily wellness', 'दैनिक कुशलक्षेम')}</h4>
    {loadFailed && <div role="alert">{t('Could not load your logs.', 'आपके रिकॉर्ड लोड नहीं हुए।')} <button className="patient-action" onClick={() => void refresh()}>{t('Retry', 'फिर कोशिश करें')}</button></div>}
    {!data && !loadFailed && <p role="status">{t('Loading wellness logs…', 'कुशलक्षेम रिकॉर्ड लोड हो रहे हैं…')}</p>}
    {data && <div className="wellness-log-grid">
      <section aria-labelledby="wellness-mood-heading">
        <h5 id="wellness-mood-heading">{t('How are you feeling today?', 'आज आप कैसा महसूस कर रहे हैं?')}</h5>
        {todayMood && <p>{t('Today’s check-in', 'आज की स्थिति')} · {moodName(todayMood)}</p>}
        {skippedDay !== data.today ? <div className="wellness-mood-actions">
          {(Object.keys(moods) as Mood[]).map(mood => <button type="button" key={mood} className="patient-action" aria-pressed={mood === todayMood} disabled={busy} onClick={() => void save('mood', { mood })}>{moodName(mood)}</button>)}
          {!todayMood && <button type="button" className="underline" onClick={() => setSkippedDay(data.today)}>{t('Skip', 'अभी छोड़ें')}</button>}
        </div> : <button type="button" className="patient-action" onClick={() => setSkippedDay(undefined)}>{t('Open check-in', 'अपनी स्थिति दर्ज करें')}</button>}
      </section>
      <section aria-labelledby="wellness-water-heading">
        <h5 id="wellness-water-heading"><Droplets size={18} aria-hidden="true"/>{t('Water logged today', 'आज दर्ज जल सेवन')}</h5>
        <p>{todayWater === undefined ? t('No water entries today.', 'आज कोई जल सेवन दर्ज नहीं है।') : ml(todayWater)}</p>
        {data.restricted
          ? <><p>{feedbackCopy.restriction}</p><a className="patient-action" href="#portal-journey">{t('Review your care plan', 'देखभाल योजना देखें')}</a></>
          : <form className="wellness-water-form" onSubmit={addWater}>
            <label>{t('Water consumed (mL)', 'पिया गया पानी (मिलीलीटर)')}<input className="block rounded border p-2" type="number" inputMode="numeric" min="1" max="5000" step="1" required value={amount} onChange={event => setAmount(event.target.value)}/></label>
            <button type="submit" className="patient-action" disabled={busy}>{t('Log water', 'जल सेवन दर्ज करें')}</button>
          </form>}
      </section>
    </div>}
    {feedback && <p role={feedback === 'restriction' || feedback === 'error' ? 'alert' : 'status'}>{feedbackCopy[feedback]}</p>}
    {data && historyDays.length > 0 && <details className="wellness-history">
      <summary>{t('Saved history · last 7 days', 'सहेजा गया इतिहास · पिछले 7 दिन')}</summary>
      <ul className="patient-care-list">{historyDays.map(day => {
        const mood = data.moods.find(entry => entry.day === day)?.mood;
        const water = data.hydration.find(entry => entry.day === day)?.amountMl;
        return <li key={day}><time dateTime={day.slice(0, 10)}>{new Date(day).toLocaleDateString(language, { timeZone: 'UTC', dateStyle: 'medium' })}</time>
          <span>{[mood && moodName(mood), water !== undefined && ml(water)].filter(Boolean).join(' · ')}</span></li>;
      })}</ul>
    </details>}
  </section>;
}
