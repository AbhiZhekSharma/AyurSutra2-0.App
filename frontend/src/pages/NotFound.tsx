import { Link } from 'react-router-dom';
import { useLanguage } from '@/lib/language';

export default function NotFound() {
  const hindi = useLanguage() === 'hi';
  return <main className="account-shell">
    <section className="account-card">
      <h1>{hindi ? 'पृष्ठ नहीं मिला' : 'Page not found'}</h1>
      <Link className="premium-button" to="/">{hindi ? 'मुख्य पृष्ठ पर लौटें' : 'Return to home'}</Link>
    </section>
  </main>;
}
