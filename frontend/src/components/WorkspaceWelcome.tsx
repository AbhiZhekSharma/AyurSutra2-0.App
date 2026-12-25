import { ArrowUpRight, CalendarDays, Clock3, FileKey2, Settings2, ShieldCheck, Stethoscope } from 'lucide-react';
import { useLanguage } from '@/lib/language';

const actionSets = {
  DOCTOR: [
    { id: 'portal-availability', Icon: Clock3, label: ['Set availability', 'उपलब्धता तय करें'] },
    { id: 'portal-journey', Icon: Stethoscope, label: ['Manage treatment plans', 'उपचार योजनाएँ प्रबंधित करें'] },
  ],
  PENDING: [
    { id: 'portal-account', Icon: ShieldCheck, label: ['Account and security', 'खाता और सुरक्षा'] },
  ],
  ADMIN: [
    { id: 'portal-invitations', Icon: FileKey2, label: ['Invite a staff member', 'सदस्य को आमंत्रित करें'] },
    { id: 'portal-audit', Icon: ShieldCheck, label: ['Review security events', 'सुरक्षा घटनाएँ देखें'] },
    { id: 'portal-journey', Icon: Settings2, label: ['Clinic and therapy settings', 'क्लिनिक और चिकित्सा सेटिंग'] },
  ],
} as const;

const headlines = {
  DOCTOR: ['Manage your practice', 'अपना चिकित्सकीय कार्य प्रबंधित करें'],
  ADMIN: ['Manage your clinic', 'अपना क्लिनिक प्रबंधित करें'],
  PENDING: ['Practitioner verification pending', 'चिकित्सक सत्यापन लंबित है'],
} as const;

const descriptions = {
  DOCTOR: ['Review upcoming visits and follow your patients’ treatment plans.', 'आगामी परामर्श और अपने रोगियों की उपचार योजनाएँ देखें।'],
  ADMIN: ['Manage practitioner access, clinic resources and therapy settings.', 'चिकित्सक पहुँच, क्लिनिक संसाधन और चिकित्सा सेटिंग प्रबंधित करें।'],
  PENDING: ['Check your account while your credentials are under review.', 'सत्यापन के दौरान अपने खाते की जानकारी देखें।'],
} as const;

export default function WorkspaceWelcome({ role, pending, displayName, onNavigate }: {
  role: 'DOCTOR' | 'ADMIN';
  pending: boolean;
  displayName?: string;
  onNavigate: (id: string) => void;
}) {
  const hi = useLanguage() === 'hi';
  const language = hi ? 1 : 0;
  const workspace = pending ? 'PENDING' : role;
  const target = pending ? 'portal-profile' : 'portal-appointments';
  const primary = pending ? (hi ? 'प्रोफ़ाइल देखें' : 'Review your profile') :
    role === 'ADMIN' ? (hi ? 'चिकित्सकों का प्रबंधन' : 'Manage practitioners') :
      (hi ? 'अपॉइंटमेंट देखें' : 'View appointments');

  return <section className="workspace-hub" aria-labelledby="workspace-title">
    <div className="workspace-intro">
      <span className="workspace-intro-icon">{role === 'ADMIN' ? <ShieldCheck aria-hidden="true"/> : <CalendarDays aria-hidden="true"/>}</span>
      <h1 id="workspace-title">{displayName && !pending ? (hi ? `${displayName} जी, स्वागत है` : `Welcome, ${displayName}`) : headlines[workspace][language]}</h1>
      <p>{descriptions[workspace][language]}</p>
      <a href={'#' + target} onClick={() => onNavigate(target)} className="workspace-primary">{primary}<ArrowUpRight aria-hidden="true" size={16}/></a>
    </div>
    <div className="workspace-quick">
      <h2>{hi ? 'सीधे जाएँ' : 'Quick actions'}</h2>
      {actionSets[workspace].map(({ id, Icon, label }) => <a href={'#' + id} key={id} onClick={() => onNavigate(id)}>
        <span className="quick-icon"><Icon size={17} aria-hidden="true"/></span>
        <span>{label[language]}</span><ArrowUpRight aria-hidden="true" size={15}/>
      </a>)}
    </div>
  </section>;
}
