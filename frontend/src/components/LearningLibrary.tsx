import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Bookmark, Check, Clock3, Leaf, Search } from 'lucide-react';
import { useLanguage } from '@/lib/language';
import { categories, learningApi, type Article, type ArticleSummary, type Category, type ReadingState } from '@/lib/learning';
import './learning.css';

export default function LearningLibrary({ patientId }: { patientId: string }) {
  const language = useLanguage();
  const hi = language === 'hi';
  const t = (en: string, hindi: string) => hi ? hindi : en;
  const [category, setCategory] = useState<Category>();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(false);
  const [page, setPage] = useState(1);
  const [articleId, setArticleId] = useState<string>();
  const [state, setState] = useState<ReadingState>();
  const library = useRef<HTMLHeadingElement>(null);
  const articleHeading = useRef<HTMLHeadingElement>(null);
  const params = new URLSearchParams({ page: String(page) });
  if (category) params.set('category', category);
  if (query) params.set('q', query);
  if (saved) params.set('view', 'saved');
  const list = useQuery({
    queryKey: ['learning', patientId, params.toString()],
    queryFn: () => learningApi<{ articles: ArticleSummary[]; hasMore: boolean }>('articles?' + params),
    gcTime: 0,
  });
  const detail = useQuery({
    queryKey: ['learning-article', patientId, articleId], enabled: Boolean(articleId),
    queryFn: () => learningApi<Article>('articles/' + articleId),
    gcTime: 0,
  });
  const update = useMutation({
    mutationFn: ({ action, value }: { action: 'bookmark' | 'progress'; value: Partial<ReadingState> }) =>
      learningApi<ReadingState>(`articles/${articleId}/${action}`, value, 'PUT'),
    onSuccess: (result) => { setState(result); void list.refetch(); },
  });
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setQuery(input.trim());
  };
  const minutes = (article: ArticleSummary) => t(`${article.minutesEn} min read`, `${article.minutesHi} मिनट का पाठ`);

  if (articleId) {
    const article = detail.isError ? undefined : detail.data;
    const ownState = state ?? article;
    return <div className="learning-space">
      <button className="learning-button" disabled={update.isPending} onClick={() => {
        setArticleId(undefined); setState(undefined); update.reset(); void list.refetch();
        requestAnimationFrame(() => library.current?.focus());
      }}><ArrowLeft size={17} aria-hidden="true"/>{t('Back to library', 'पुस्तकालय पर लौटें')}</button>
      <article className="learning-panel learning-article" aria-busy={detail.isPending}>
        <h3 ref={articleHeading} tabIndex={-1}>{article ? (hi ? article.titleHi : article.titleEn) : t('Article', 'लेख')}</h3>
        {detail.isPending && <p role="status">{t('Loading article…', 'लेख लोड हो रहा है…')}</p>}
        {detail.isError && <div role="alert"><p>{t('This article could not be loaded. It may no longer be available.', 'यह लेख लोड नहीं हुआ। शायद अब उपलब्ध नहीं है।')}</p>
          <button className="learning-button" onClick={() => detail.refetch()}>{t('Retry', 'फिर कोशिश करें')}</button></div>}
        {article && ownState && <>
          <p className="learning-meta"><Check size={16} aria-hidden="true"/>{t('Clinically reviewed', 'नैदानिक समीक्षा पूरी')} · {new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(article.approvedAt))} · {minutes(article)}</p>
          <p>{hi ? article.summaryHi : article.summaryEn}</p>
          <section><h4>{t('Traditional Ayurvedic perspective', 'पारंपरिक आयुर्वेदिक दृष्टिकोण')}</h4><p className="learning-prose">{hi ? article.traditionHi : article.traditionEn}</p></section>
          <section><h4>{t('Clinical evidence and its limits', 'नैदानिक साक्ष्य और उनकी सीमाएँ')}</h4><p className="learning-prose">{hi ? article.evidenceHi : article.evidenceEn}</p></section>
          <section><h4>{t('References', 'संदर्भ')}</h4><ul>{article.sources.map((url) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></li>)}</ul></section>
          <p>{t('For education. Discuss personal treatment decisions with your care team.', 'यह सामग्री शिक्षा के लिए है। व्यक्तिगत उपचार के निर्णय अपनी देखभाल टीम के साथ लें।')}</p>
          <div className="learning-actions">
            <button className="learning-button" aria-pressed={ownState.bookmarked} disabled={update.isPending}
              onClick={() => update.mutate({ action: 'bookmark', value: { bookmarked: !ownState.bookmarked } })}>
              <Bookmark size={17} aria-hidden="true"/>{ownState.bookmarked ? t('Bookmarked', 'बुकमार्क किया गया') : t('Bookmark', 'बुकमार्क करें')}
            </button>
            {ownState.progress === 0 && <button className="learning-button" disabled={update.isPending}
              onClick={() => update.mutate({ action: 'progress', value: { progress: 50 } })}>{t('Save as in progress', 'पढ़ना जारी रखने के लिए सहेजें')}</button>}
            {ownState.progress < 100 && <button className="learning-button" disabled={update.isPending}
              onClick={() => update.mutate({ action: 'progress', value: { progress: 100 } })}>{t('Mark as read', 'पढ़ा हुआ चिह्नित करें')}</button>}
          </div>
          <p role="status">{update.isPending ? t('Saving…', 'सहेजा जा रहा है…') :
            ownState.progress === 100 ? t('Read', 'पढ़ लिया') : ownState.progress ? t('In progress', 'पढ़ना जारी है') : ''}</p>
          {update.isError && <p role="alert">{t('Could not save. Try again.', 'सहेजा नहीं जा सका। फिर कोशिश करें।')}</p>}
        </>}
      </article>
    </div>;
  }

  return <div className="learning-space">
    <header className="learning-hero">
      <Leaf className="learning-botanical" aria-hidden="true"/>
      <h3 ref={library} tabIndex={-1}>AyurGyan</h3>
      <p>{t('Explore the traditions, evidence and history of Ayurveda.', 'आयुर्वेद की परंपराएँ, साक्ष्य और इतिहास जानें।')}</p>
    </header>
    <form className="learning-search" onSubmit={search}>
      <label htmlFor="learning-search">{t('Search articles', 'लेख खोजें')}</label>
      <div className="learning-actions">
        <input id="learning-search" type="search" maxLength={100} value={input} onChange={event => setInput(event.target.value)}/>
        <button className="learning-button" type="submit"><Search size={17} aria-hidden="true"/>{t('Search', 'खोजें')}</button>
        <button className="learning-button" type="button" aria-pressed={saved} onClick={() => { setSaved(!saved); setPage(1); }}>
          <Bookmark size={17} aria-hidden="true"/>{t('Bookmarks', 'बुकमार्क')}
        </button>
      </div>
    </form>
    <section aria-labelledby="learning-topics">
      <div className="learning-title-row"><h4 id="learning-topics">{t('Explore by topic', 'विषय के अनुसार देखें')}</h4>
        {category && <button className="learning-button" onClick={() => { setCategory(undefined); setPage(1); }}>{t('All topics', 'सभी विषय')}</button>}
      </div>
      <div className="learning-categories">
        {(Object.keys(categories) as Category[]).map(key => {
          const item = categories[key];
          return <button className="learning-topic" key={key} aria-pressed={category === key} onClick={() => { setCategory(key === category ? undefined : key); setPage(1); }}>
            <item.icon size={21} aria-hidden="true"/>{item[language]}
          </button>;
        })}
      </div>
    </section>
    <section className="learning-panel" aria-labelledby="learning-results" aria-busy={list.isPending}>
      <h4 id="learning-results">{saved ? t('Your bookmarks', 'आपके बुकमार्क') : t('Reviewed articles', 'समीक्षित लेख')}</h4>
      {list.isPending && <p role="status">{t('Loading library…', 'पुस्तकालय लोड हो रहा है…')}</p>}
      {list.isError && <div role="alert"><p>{t('Could not load the library.', 'पुस्तकालय लोड नहीं हुआ।')}</p>
        <button className="learning-button" onClick={() => list.refetch()}>{t('Retry', 'फिर कोशिश करें')}</button></div>}
      {list.data && !list.data.articles.length && <p className="learning-empty" role="status">{saved
        ? t('No bookmarks match this view.', 'इस सूची में कोई बुकमार्क नहीं है।')
        : query || category ? t('No reviewed articles match this view.', 'इस सूची में कोई समीक्षित लेख नहीं है।')
          : t('Articles will appear here after a clinician reviews and approves them.', 'चिकित्सक की समीक्षा और स्वीकृति के बाद लेख यहाँ दिखाई देंगे।')}</p>}
      <ul className="learning-results">{list.data?.articles.map(article => <li key={article.id}>
        <button className="learning-result" onClick={() => {
          setArticleId(article.id);
          requestAnimationFrame(() => { window.scrollTo(0, 0); articleHeading.current?.focus(); });
        }}>
          <BookOpen size={22} aria-hidden="true"/>
          <span><strong>{hi ? article.titleHi : article.titleEn}</strong>
            <span>{hi ? article.summaryHi : article.summaryEn}</span>
            <small className="learning-meta"><Clock3 size={14} aria-hidden="true"/>{minutes(article)}
              {article.progress === 100 ? t(' · Read', ' · पढ़ लिया') : article.progress ? t(' · In progress', ' · पढ़ना जारी है') : ''}
              {article.bookmarked && <Bookmark size={14} aria-label={t('Bookmarked', 'बुकमार्क किया गया')}/>}
            </small>
          </span>
        </button>
      </li>)}</ul>
      {(page > 1 || list.data?.hasMore) && <div className="learning-actions">
        <button className="learning-button" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('Previous', 'पिछला')}</button>
        <button className="learning-button" disabled={!list.data?.hasMore} onClick={() => setPage(page + 1)}>{t('Next', 'अगला')}</button>
      </div>}
    </section>
  </div>;
}
