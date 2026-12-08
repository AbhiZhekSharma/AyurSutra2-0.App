import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/lib/language';
import { categories, learningApi, type Category, type Draft, type EditorialArticle } from '@/lib/learning';
import './learning.css';

const fields = [
  ['title', 'Title', 'शीर्षक', 140], ['summary', 'Summary', 'सारांश', 400],
  ['tradition', 'Traditional perspective', 'पारंपरिक दृष्टिकोण', 12000],
  ['evidence', 'Clinical evidence and limitations', 'नैदानिक साक्ष्य और सीमाएँ', 12000],
] as const;

export default function LearningEditorial({ reviewer, userId }: { reviewer: boolean; userId: string }) {
  const language = useLanguage();
  const t = (en: string, hi: string) => language === 'hi' ? hi : en;
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<EditorialArticle>();
  const [composing, setComposing] = useState(false);
  const [review, setReview] = useState<EditorialArticle>();
  const [checked, setChecked] = useState(false);
  const list = useQuery({
    queryKey: ['learning-editor', userId, page],
    queryFn: () => learningApi<{ articles: EditorialArticle[]; hasMore: boolean }>('editor?page=' + page),
    gcTime: 0,
  });
  const draftWrite = useMutation({
    mutationFn: (body: Draft) => draft
      ? learningApi('editor/' + draft.id, { ...body, version: draft.version }, 'PUT')
      : learningApi('editor', body, 'POST'),
    onSuccess: () => { setComposing(false); setDraft(undefined); setPage(1); void list.refetch(); },
  });
  const reviewWrite = useMutation({
    mutationFn: ({ id, approvedAt, version }: EditorialArticle) =>
      learningApi(`editor/${id}/${approvedAt ? 'withdraw' : 'approve'}`, { version }),
    onSuccess: () => { setReview(undefined); setChecked(false); void list.refetch(); },
  });
  const submitDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const take = (key: string) => String(form.get(key) ?? '').trim();
    draftWrite.mutate({
      category: take('category') as Category, titleEn: take('titleEn'), titleHi: take('titleHi'),
      summaryEn: take('summaryEn'), summaryHi: take('summaryHi'),
      traditionEn: take('traditionEn'), traditionHi: take('traditionHi'),
      evidenceEn: take('evidenceEn'), evidenceHi: take('evidenceHi'),
      sources: take('sources').split(/\r?\n/u).map(value => value.trim()).filter(Boolean),
    });
  };
  const openDraft = (item?: EditorialArticle) => {
    draftWrite.reset();
    setDraft(item);
    setComposing(true);
  };

  return <div className="learning-space">
    <header className="learning-hero">
      {reviewer ? <ShieldCheck className="learning-botanical" aria-hidden="true"/> : <BookOpen className="learning-botanical" aria-hidden="true"/>}
      <h3>{reviewer ? t('AyurGyan clinical review', 'AyurGyan नैदानिक समीक्षा') : t('AyurGyan editorial desk', 'AyurGyan संपादकीय कार्यक्षेत्र')}</h3>
      <p>{reviewer
        ? t('Review both languages, references, evidence limits and patient safety before publication.', 'प्रकाशन से पहले दोनों भाषाओं, संदर्भों, साक्ष्य की सीमाओं और रोगी सुरक्षा की समीक्षा करें।')
        : t('Create bilingual drafts and cite sources for a clinical reviewer.', 'दो भाषाओं में मसौदे बनाएँ और नैदानिक समीक्षक के लिए स्रोत जोड़ें।')}</p>
    </header>
    {!reviewer && !composing && <button className="learning-button" onClick={() => openDraft()}>{t('New article draft', 'नया लेख मसौदा')}</button>}
    {composing && <form className="learning-panel learning-editor" aria-label={t('Article draft', 'लेख मसौदा')} key={draft?.id ?? 'new'} onSubmit={submitDraft}>
      <label>{t('Category', 'विषय')}<select name="category" defaultValue={draft?.category ?? 'FUNDAMENTALS'}>
        {(Object.keys(categories) as Category[]).map(key => <option key={key} value={key}>{categories[key][language]}</option>)}
      </select></label>
      <div className="learning-editor-grid">{(['En', 'Hi'] as const).map(locale => <fieldset key={locale}>
        <legend>{locale === 'En' ? t('English', 'अंग्रेज़ी') : t('Hindi', 'हिन्दी')}</legend>
        {fields.map(([key, en, hi, maxLength]) => {
          const name = `${key}${locale}` as const;
          return <label key={name}>{t(en, hi)}
            {key === 'title'
              ? <input name={name} required maxLength={maxLength} defaultValue={draft?.[name]}/>
              : <textarea name={name} required maxLength={maxLength} rows={key === 'summary' ? 2 : 5} defaultValue={draft?.[name]}/>}
          </label>;
        })}
      </fieldset>)}</div>
      <label>{t('References (HTTPS links, one per line)', 'संदर्भ (प्रति पंक्ति एक HTTPS लिंक)')}
        <textarea name="sources" required maxLength={4008} rows={3} defaultValue={draft?.sources.join('\n')}/>
      </label>
      <div className="learning-actions">
        <button className="learning-button" type="submit" disabled={draftWrite.isPending}>{t('Save draft', 'मसौदा सहेजें')}</button>
        <button className="learning-button" type="button" disabled={draftWrite.isPending} onClick={() => { setComposing(false); draftWrite.reset(); }}>{t('Cancel', 'रद्द करें')}</button>
      </div>
      {draftWrite.isError && <p role="alert">{draftWrite.error.message === '409'
        ? t('This draft changed. Close the form and reload the latest revision.', 'मसौदा बदल गया। फ़ॉर्म बंद करके नवीनतम संस्करण खोलें।')
        : t('Draft could not be saved. Check both languages and the reference links.', 'मसौदा सहेजा नहीं गया। दोनों भाषाएँ और संदर्भ लिंक जाँचें।')}</p>}
    </form>}
    {draftWrite.isSuccess && <p role="status">{t('Draft saved for review.', 'मसौदा समीक्षा के लिए सहेजा गया।')}</p>}
    {reviewWrite.isSuccess && <p role="status">{t('Publication status updated.', 'प्रकाशन की स्थिति अपडेट हुई।')}</p>}
    {review && <section className="learning-panel learning-editor" aria-label={t('Review selected article', 'चुने हुए लेख की समीक्षा')}>
      <h4>{(language === 'hi' ? review.titleHi : review.titleEn)}</h4>
      <div className="learning-editor-grid">{(['En', 'Hi'] as const).map(locale => <div className="learning-space" key={locale} lang={locale.toLowerCase()}>
        <h5>{review[`title${locale}`]}</h5>
        {fields.slice(1).map(([key, en, hi]) => <section key={key}><h6>{t(en, hi)}</h6><p className="learning-prose">{review[`${key}${locale}`]}</p></section>)}
      </div>)}</div>
      <ul>{review.sources.map(url => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></li>)}</ul>
      {!review.approvedAt && <label className="learning-checkbox"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)}/>
        {t('I reviewed both versions and their sources for clinical accuracy and patient safety.', 'मैंने दोनों संस्करणों और उनके स्रोतों की नैदानिक सटीकता और रोगी सुरक्षा के लिए समीक्षा की है।')}
      </label>}
      <div className="learning-actions">
        <button className="learning-button" disabled={reviewWrite.isPending || (!review.approvedAt && !checked)} onClick={() => reviewWrite.mutate(review)}>
          {review.approvedAt ? t('Withdraw article', 'लेख वापस लें') : t('Approve and publish', 'स्वीकृत करके प्रकाशित करें')}
        </button>
        <button className="learning-button" disabled={reviewWrite.isPending} onClick={() => { setReview(undefined); reviewWrite.reset(); }}>{t('Close review', 'समीक्षा बंद करें')}</button>
      </div>
      {reviewWrite.isError && <p role="alert">{t('Review could not be saved. Reload the current revision.', 'समीक्षा सहेजी नहीं गई। वर्तमान संस्करण फिर से खोलें।')}</p>}
    </section>}
    <section className="learning-panel" aria-label={t('Editorial articles', 'संपादकीय लेख')}>
      <h4>{t('Editorial articles', 'संपादकीय लेख')}</h4>
      {list.isPending && <p role="status">{t('Loading articles…', 'लेख लोड हो रहे हैं…')}</p>}
      {list.isError && <div role="alert">{t('Articles could not be loaded.', 'लेख लोड नहीं हुए।')} <button className="learning-button" onClick={() => list.refetch()}>{t('Retry', 'फिर कोशिश करें')}</button></div>}
      {list.data?.articles.length === 0 && <p>{t('No drafts or published articles yet.', 'अभी कोई मसौदा या प्रकाशित लेख नहीं है।')}</p>}
      <ul className="learning-results">{list.data?.articles.map(item => <li className="learning-title-row" key={item.id}>
        <div><strong>{language === 'hi' ? item.titleHi : item.titleEn}</strong><p>{item.approvedAt ? t('Published', 'प्रकाशित') : t('Awaiting review', 'समीक्षा बाकी')}</p></div>
        {reviewer ? <button className="learning-button" onClick={() => { reviewWrite.reset(); setReview(item); setChecked(false); }}>{t('Review article', 'लेख की समीक्षा करें')}</button>
          : !item.approvedAt && <button className="learning-button" onClick={() => openDraft(item)}>{t('Edit draft', 'मसौदा संपादित करें')}</button>}
      </li>)}</ul>
      {(page > 1 || list.data?.hasMore) && <div className="learning-actions">
        <button className="learning-button" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('Previous', 'पिछला')}</button>
        <button className="learning-button" disabled={!list.data?.hasMore} onClick={() => setPage(page + 1)}>{t('Next', 'अगला')}</button>
      </div>}
    </section>
  </div>;
}
