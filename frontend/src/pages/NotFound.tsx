import { Link } from 'react-router-dom';
import { useLanguage } from '@/lib/language';

export default function NotFound() {
  const hindi = useLanguage() === 'hi';
  return <main className="flex min-h-screen items-center justify-center bg-background px-5 text-center">
    <div className="space-y-4">
      <h1 className="font-serif text-4xl font-semibold">{hindi ? 'पृष्ठ नहीं मिला' : 'Page not found'}</h1>
      <Link className="font-medium text-emerald-900 underline underline-offset-4" to="/">{hindi ? 'मुख्य पृष्ठ पर लौटें' : 'Return to home'}</Link>
    </div>
  </main>;
}
