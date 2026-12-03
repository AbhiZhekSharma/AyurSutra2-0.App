import { AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/lib/language';

export function SosBar() {
  const hindi = useLanguage() === 'hi';
  return <details className="max-w-xs rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
    <summary className="cursor-pointer font-medium"><AlertTriangle aria-hidden="true" className="mr-2 inline-block size-4"/>
      {hindi ? 'आपातकालीन सहायता' : 'Emergency help'}
    </summary>
    <p className="mt-2">{hindi ? 'आपात स्थिति में अपनी स्थानीय आपातकालीन सेवा से संपर्क करें। आयुर्सूत्र कोई अलर्ट नहीं भेजता।' : 'In an emergency, contact your local emergency service. AyurSutra does not send an alert.'}</p>
  </details>;
}
