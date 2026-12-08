import { Clock3 } from 'lucide-react';
import { useLanguage } from '@/lib/language';

const greetings = [
  ['Good morning', 'सुप्रभात'],
  ['Good afternoon', 'शुभ दोपहर'],
  ['Good evening', 'शुभ संध्या'],
  ['Good night', 'शुभ रात्रि'],
];
const thoughts = [
  ['A little progress every day adds up.', 'हर दिन की थोड़ी प्रगति मायने रखती है।'],
  ['Take a moment for yourself today.', 'आज अपने लिए थोड़ा समय निकालें।'],
  ['Small habits can create meaningful change.', 'छोटी आदतें बड़ा बदलाव ला सकती हैं।'],
];

export default function PatientClock({ name, timeZone, now }: { name?: string; timeZone?: string; now: Date }) {
  const language = useLanguage();
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const homeTime = new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', hourCycle: 'h23', day: 'numeric', month: 'numeric' });
  const parts = homeTime.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(item => item.type === type)?.value);
  const hour = part('hour');
  const greetingIndex = hour < 5 || hour >= 21 ? 3 : hour < 12 ? 0 : hour < 17 ? 1 : 2;
  const index = language === 'hi' ? 1 : 0;
  const greeting = greetings[greetingIndex][index];
  const thought = thoughts[(part('month') * 31 + part('day')) % thoughts.length][index];

  return <header className="patient-welcome patient-greeting">
    <div><h3>{name ? greeting + ', ' + name + '!' : greeting + '!'}</h3><p>{thought}</p></div>
    <time className="patient-local-clock" dateTime={now.toISOString()} data-timezone={timeZone}>
      <Clock3 size={18} aria-hidden="true"/>
      <span>{now.toLocaleTimeString(locale, { timeZone, hour: 'numeric', minute: '2-digit' })}
        <small>{now.toLocaleDateString(locale, { timeZone, weekday: 'short', day: 'numeric', month: 'short' })}</small></span>
    </time>
  </header>;
}
