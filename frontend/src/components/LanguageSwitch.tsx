import { setLanguage, useLanguage, type Language } from '@/lib/language';

export default function LanguageSwitch({ onChange = setLanguage, disabled }: { onChange?: (value: Language) => void; disabled?: boolean } = {}) {
  const language = useLanguage();
  return <label className="flex items-center gap-2 text-sm">
    {language === 'hi' ? 'भाषा' : 'Language'}
    <select className="rounded border bg-background p-2 focus-visible:outline focus-visible:outline-2" disabled={disabled} value={language} onChange={(event) => onChange(event.target.value as Language)}>
      <option value="en" lang="en">English</option>
      <option value="hi" lang="hi">हिन्दी</option>
    </select>
  </label>;
}
