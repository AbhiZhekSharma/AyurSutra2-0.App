import { useRef, useState } from 'react';
import { AlertTriangle, LocateFixed, Phone, X } from 'lucide-react';
import { useLanguage } from '@/lib/language';

type LocationState = 'idle' | 'confirm' | 'loading' | 'denied' | 'unavailable' | 'timeout';

export default function PatientEmergency() {
  const language = useLanguage();
  const t = (en: string, hi: string) => language === 'hi' ? hi : en;
  const dialog = useRef<HTMLDialogElement>(null);
  const attempt = useRef(0);
  const [locationState, setLocationState] = useState<LocationState>('idle');
  const [coordinates, setCoordinates] = useState<string>();
  const heading = t('Emergency help', 'आपातकालीन सहायता');
  const label = {
    denied: t('Location permission was denied. Tell emergency services your address or a nearby landmark.', 'स्थान की अनुमति नहीं मिली। आपातकालीन सेवा को अपना पता या पास का कोई पहचान-स्थल बताएं।'),
    unavailable: t('Your device could not determine a location. Tell emergency services your address or a nearby landmark.', 'डिवाइस आपका स्थान नहीं बता सका। आपातकालीन सेवा को अपना पता या पास का कोई पहचान-स्थल बताएं।'),
    timeout: t('Location lookup timed out. Tell emergency services your address or a nearby landmark.', 'स्थान खोजने में समय समाप्त हो गया। आपातकालीन सेवा को अपना पता या पास का कोई पहचान-स्थल बताएं।'),
  };

  function reset() {
    attempt.current++;
    setLocationState('idle');
    setCoordinates(undefined);
  }

  function locate() {
    if (!navigator.geolocation) { setLocationState('unavailable'); return; }
    const request = ++attempt.current;
    setLocationState('loading');
    const active = () => request === attempt.current && dialog.current?.open;
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (!active()) return;
        setCoordinates(coords.latitude.toFixed(5) + ', ' + coords.longitude.toFixed(5));
        setLocationState('idle');
      }, error => {
        if (!active()) return;
        setLocationState(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable');
      }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 });
    } catch { if (active()) setLocationState('unavailable'); }
  }

  const failure = locationState === 'denied' || locationState === 'unavailable' || locationState === 'timeout';
  return <>
    <button type="button" className="patient-sos-trigger" aria-label={'SOS · ' + heading} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <AlertTriangle size={17} aria-hidden="true"/> <span>SOS</span>
    </button>
    <dialog ref={dialog} className="patient-sos-dialog" aria-labelledby="patient-sos-heading" onClose={reset}>
      <header>
        <h2 id="patient-sos-heading"><AlertTriangle size={23} aria-hidden="true"/>{heading}</h2>
        <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label={t('Close emergency help', 'आपातकालीन सहायता बंद करें')}><X size={22} aria-hidden="true"/></button>
      </header>
      <div className="patient-sos-content">
        <p>{t('If you need urgent help in India, call 112. Outside India, contact your local emergency service.', 'भारत में तत्काल सहायता के लिए 112 पर कॉल करें। भारत के बाहर अपनी स्थानीय आपातकालीन सेवा से संपर्क करें।')}</p>
        <a className="patient-sos-call" href="tel:112"><Phone size={20} aria-hidden="true"/>{t('Call 112 in India', 'भारत में 112 पर कॉल करें')}</a>
        <p>{t('If the call link fails or the device has no phone service, use another phone. AyurSutra does not dispatch alerts.', 'यदि कॉल लिंक काम न करे या डिवाइस पर फ़ोन सेवा न हो, तो दूसरे फ़ोन का उपयोग करें। आयुर्सूत्र अलर्ट नहीं भेजता।')}</p>
        <section className="patient-sos-location" aria-labelledby="patient-sos-location-title">
          <h3 id="patient-sos-location-title"><LocateFixed size={18} aria-hidden="true"/>{t('Optional location lookup', 'वैकल्पिक स्थान खोज')}</h3>
          {locationState === 'confirm' ? <>
            <p>{t('Allow this device to look up and display your approximate location here? It will stay in this dialog.', 'क्या डिवाइस आपका अनुमानित स्थान खोजकर यहाँ दिखाए? स्थान केवल इसी संवाद में रहेगा।')}</p>
            <div className="patient-sos-options">
              <button type="button" className="patient-action" onClick={locate}>{t('Confirm location lookup', 'स्थान खोजने की पुष्टि करें')}</button>
              <button type="button" className="patient-action" onClick={reset}>{t('Cancel', 'रद्द करें')}</button>
            </div>
          </> : locationState === 'loading' ?
            <p role="status">{t('Looking up your location…', 'आपका स्थान खोज रहे हैं…')}</p>
            : coordinates ? <p role="status">{t('Approximate coordinates', 'अनुमानित निर्देशांक')} · <bdi>{coordinates}</bdi></p>
            : <>
              {failure && <p role="alert">{label[locationState]}</p>}
              <button type="button" className="patient-action" onClick={() => setLocationState('confirm')}>{t('Show my location', 'मेरा स्थान दिखाएँ')}</button>
            </>}
        </section>
      </div>
    </dialog>
  </>;
}
