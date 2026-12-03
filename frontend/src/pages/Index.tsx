import { Link } from 'react-router-dom';
import { SosBar } from '@/components/medical/SosBar';
import LanguageSwitch from '@/components/LanguageSwitch';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/lib/language';
import { ArrowRight, ArrowUpRight, CalendarDays, ClipboardList, ShieldCheck, Leaf, Sprout, HeartPulse, Stethoscope, Check } from 'lucide-react';

export default function Index() {
  const hi = useLanguage() === 'hi';
  const narrow = useIsMobile(640);
  const phases = hi ? [
    ['पूर्वकर्म', 'सोच-समझकर तैयारी', 'आपके चिकित्सक द्वारा तय की गई तैयारी और शुरुआती देखभाल।'],
    ['प्रधानकर्म', 'हर सत्र में देखभाल', 'समन्वित चिकित्सा सत्र और चिकित्सक के साथ नियमित संवाद।'],
    ['पश्चात्कर्म', 'आगे की देखभाल', 'उपचार के पड़ाव, साझा निर्देश और निरंतर देखभाल।'],
  ] : [
    ['Purvakarma', 'Prepare with intention', 'Preparation and initial care, guided by your practitioner.'],
    ['Pradhanakarma', 'Care in every session', 'Coordinated therapies and a continuing conversation with your care team.'],
    ['Paschatkarma', 'Carry wellness forward', 'Milestones, shared instructions, and thoughtful follow-up care.'],
  ];
  return <main className="premium-landing">
    <a href="#main-content" className="skip-link">{hi ? 'मुख्य सामग्री पर जाएँ' : 'Skip to content'}</a>
    <header className="public-header page-container">
      <Link to="/" className="wellness-brand"><span className="wellness-brand-icon"><Leaf aria-hidden="true"/></span><span>AyurSutra<small>{hi ? 'आयुर्वेद · देखभाल · जुड़ाव' : 'AYURVEDA · CARE · CONNECTION'}</small></span></Link>
      <nav aria-label={hi ? 'मुख्य नेविगेशन' : 'Main navigation'} className="public-nav"><a href="#care">{hi ? 'देखभाल' : 'Our approach'}</a><a href="#journey">{hi ? 'पंचकर्म' : 'Panchakarma'}</a><Link to="/portal">{hi ? 'साइन इन' : 'Sign in'}<ArrowUpRight aria-hidden="true" size={15}/></Link></nav><LanguageSwitch/>
    </header>
    <section id="main-content" tabIndex={-1} className="landing-hero page-container">
      <div className="hero-copy">
        <p className="eyebrow"><span/>{hi ? 'प्राचीन ज्ञान। जुड़ी हुई देखभाल।' : 'ANCIENT WISDOM. CONNECTED CARE.'}</p>
        <h1>{hi ? 'पंचकर्म अपॉइंटमेंट' : <>Rooted in nature.<br/><em>Centered on you.</em></>}</h1>
        <p className="hero-description">{hi ? 'सत्यापित चिकित्सकों, व्यक्तिगत उपचार योजनाओं और सरल समय निर्धारण के साथ अपनी आयुर्वेदिक देखभाल से जुड़ें।' : 'A calmer way to navigate your Ayurveda journey. Connect with verified practitioners, manage your appointments, and keep your care in one thoughtful space.'}</p>
        <div className="hero-actions"><Link to="/portal" className="premium-button">{hi ? 'पोर्टल खोलें' : 'Open portal'}<ArrowRight aria-hidden="true" size={18}/></Link><a href="#journey" className="text-link">{hi ? 'अपनी यात्रा समझें' : 'Explore the journey'}<ArrowUpRight aria-hidden="true" size={17}/></a></div>
        <div className="hero-assurances"><span><ShieldCheck aria-hidden="true"/>{hi ? 'सत्यापित चिकित्सक' : 'Verified practitioners'}</span><span><Check aria-hidden="true"/>{hi ? 'अपने देखभाल रिकॉर्ड' : 'Your own care records'}</span></div>
      </div>
      <div className="hero-garden">
        <img className="hero-still-life" src="/ayursutra-still-life-960.webp"
          srcSet="/ayursutra-still-life-560.webp 560w, /ayursutra-still-life-960.webp 960w"
          sizes="(max-width: 800px) 90vw, 46vw" width={960} height={1200}
          fetchPriority="high" alt=""/><div className="garden-note"><span className="icon-tile"><Sprout aria-hidden="true"/></span><div><strong>{hi ? 'हर पड़ाव पर साथ' : 'Care, at every stage'}</strong><p>{hi ? 'तैयारी से आगे की देखभाल तक' : 'From preparation to follow-up'}</p></div></div></div>
    </section>
    <section id="care" className="care-values page-container" aria-label={hi ? 'देखभाल की सुविधाएँ' : 'Care features'}>
      {([
        [CalendarDays, hi ? 'आपके समय का सम्मान' : 'Make time for your care', hi ? 'वास्तविक उपलब्धता देखें। अपॉइंटमेंट बुक करें और समय बदलें।' : 'Real availability. Clear scheduling. Appointments that fit your day.'],
        [ClipboardList, hi ? 'एक जुड़ी हुई उपचार यात्रा' : 'One connected journey', hi ? 'उपचार योजनाएँ, लक्षण, प्रिस्क्रिप्शन और रिमाइंडर साथ में।' : 'Treatment plans, symptoms, prescriptions, and reminders, together.'],
        [ShieldCheck, hi ? 'सोच-समझकर दी गई पहुँच' : 'Thoughtful by design', hi ? 'रोगी, चिकित्सक और व्यवस्थापक की स्पष्ट जिम्मेदारियाँ।' : 'Clear boundaries for patients, practitioners, and clinic teams.'],
      ] as const).map(([Icon,title,description]) => <article key={title}><Icon aria-hidden="true"/><h2>{title}</h2><p>{description}</p></article>)}
    </section>
    <section id="journey" className="journey-story page-container">
      <div className="section-intro"><div><p className="eyebrow">{hi ? 'पंचकर्म की तीन अवस्थाएँ' : 'THE PANCHAKARMA JOURNEY'}</p><h2 id="journey-title">{hi ? 'हर चरण में देखभाल।' : <>A thoughtful path.<br/><em>One step at a time.</em></>}</h2></div><p>{hi ? 'आपकी योजना आपके चिकित्सक बनाते हैं। AyurSutra हर चरण को व्यवस्थित और स्पष्ट रखता है।' : 'Your practitioner shapes your treatment. AyurSutra keeps every stage organized, visible, and connected.'}</p></div>
      <ol className="phase-cards" tabIndex={narrow ? 0 : undefined} aria-labelledby="journey-title">{phases.map(([name,title,text],i) => <li key={name}><span className="phase-number">0{i+1}</span>{[<Sprout key="a" aria-hidden="true"/>,<HeartPulse key="b" aria-hidden="true"/>,<Leaf key="c" aria-hidden="true"/>][i]}<p className="eyebrow">{name}</p><h3>{title}</h3><p>{text}</p></li>)}</ol>
    </section>
    <section className="care-invitation page-container"><div><Stethoscope aria-hidden="true"/><p className="eyebrow">{hi ? 'आपकी देखभाल, एक ही जगह' : 'YOUR CARE, IN ONE PLACE'}</p><h2>{hi ? 'अपनी अगली शुरुआत करें।' : 'Make space for feeling better.'}</h2><p>{hi ? 'रोगी, चिकित्सक और क्लिनिक टीम के लिए एक साझा पोर्टल।' : 'A shared space for patients, practitioners, and the people behind every clinic.'}</p></div><Link to="/portal" className="premium-button light">{hi ? 'शुरू करें' : 'Start your journey'}<ArrowRight aria-hidden="true" size={18}/></Link></section>
    <footer className="public-footer page-container"><div><strong>AyurSutra</strong><p>{hi ? 'प्राचीन आयुर्वेदिक ज्ञान और आधुनिक तकनीक को जोड़ता है।' : 'Bridging ancient Ayurvedic wisdom with modern technology.'}</p></div><div><Link to="/portal">{hi ? 'देखभाल पोर्टल' : 'Care portal'}</Link><SosBar/></div><p className="footer-note">{hi ? 'उपचार संबंधी निर्णय योग्य चिकित्सक लेते हैं।' : 'Clinical decisions belong to qualified practitioners.'}</p></footer>
  </main>;
}
