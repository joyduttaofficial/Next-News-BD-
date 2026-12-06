import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Link2, RefreshCw, Search, Trash2, Upload, XCircle } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface SettingDef {
  key: string;
  group: string;
  labelBn: string;
  labelEn: string;
  type: 'text' | 'textarea';
  default: string;
  help?: string;
}

interface Audit {
  siteUrl: string;
  sitemaps: { sitemap: string; newsSitemap: string; rss: string; robots: string; sitemapUrlCount: number; newsSitemapUrlCount: number };
  content: { published: number; noSummary: number; noImage: number; longTitles: number; duplicateTitles: Array<{ title: string; n: number }> };
  publishers: Array<{ slug: string; name: string; name_bn: string; logo_url: string | null; website_url: string; article_count: number; has_override: number }>;
  overrides: { total: number; noindex: number };
  redirects: number;
  notFound: Array<{ path: string; hits: number; first_seen: string; last_seen: string; last_referrer: string | null }>;
  backlinks: { byStatus: Array<{ status: string; n: number }>; referringDomainsLive: number };
  checks: Array<{ id: string; ok: boolean; label: string }>;
  searchConsole: { connected: boolean; note: string };
}

interface Overview {
  indexNow?: { key: string; lastPublishedAt: string | null; lastStatus: string | null };
  audit: Audit;
  settingDefs: SettingDef[];
  settings: Record<string, string>;
  backlinkStatuses: string[];
  backlinkCategories: string[];
}

interface Preview {
  path: string;
  status: number;
  pageKind: string;
  title: string;
  titleLength: number;
  description: string;
  descriptionLength: number;
  canonical: string;
  noindex: boolean;
  image: string;
  imageAlt: string;
  keywords: string;
  jsonLdTypes: string[];
  headHtml: string;
  override: OverrideRow | null;
}

interface OverrideRow {
  path: string;
  title: string | null;
  description: string | null;
  keywords: string | null;
  h1: string | null;
  intro: string | null;
  canonical: string | null;
  og_image: string | null;
  image_alt: string | null;
  noindex: number;
  updated_at?: string;
  updated_by?: string | null;
}

interface Backlink {
  id: number;
  source_url: string;
  source_domain: string;
  target_url: string;
  anchor_text: string | null;
  category: string;
  status: string;
  link_rel: string;
  contact: string | null;
  notes: string | null;
  last_checked_at: string | null;
  last_check_result: string | null;
}

type SubTab = 'overview' | 'global' | 'pages' | 'articles' | 'technical' | 'backlinks';

const inputCls =
  'w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs focus:outline-none focus:border-[#C8102E]';
const cardCls = 'p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg';
const btnPrimary = 'px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded disabled:opacity-50';
const btnGhost =
  'inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded hover:border-[#C8102E] disabled:opacity-50';

const GROUP_LABELS: Record<string, [string, string]> = {
  brand: ['ব্র্যান্ড ও প্রতিষ্ঠান', 'Brand & Organization'],
  home: ['হোমপেজ SEO', 'Homepage SEO'],
  templates: ['স্বয়ংক্রিয় SEO টেমপ্লেট', 'Automatic SEO templates'],
  verification: ['Google ও অ্যানালিটিক্স সংযোগ', 'Google & analytics connections'],
  monetization: ['বিজ্ঞাপন ও আয় (AdSense)', 'Ads & revenue (AdSense)'],
  social: ['সোশ্যাল মিডিয়া', 'Social media'],
  technical: ['টেকনিক্যাল SEO', 'Technical SEO'],
};

const EMPTY_OVERRIDE: OverrideRow = {
  path: '',
  title: '',
  description: '',
  keywords: '',
  h1: '',
  intro: '',
  canonical: '',
  og_image: '',
  image_alt: '',
  noindex: 0,
};

function lengthHint(len: number, min: number, max: number): string {
  if (len < min) return 'text-amber-600';
  if (len > max) return 'text-rose-600';
  return 'text-emerald-600';
}

export const SeoPanel: React.FC<{ token: string; canWrite: boolean; notify: (msg: string) => void }> = ({ token, canWrite, notify }) => {
  const { t, lang } = useLanguage();
  const [sub, setSub] = useState<SubTab>('overview');
  const [data, setData] = useState<Overview | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const headers = useCallback(() => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }), [token]);

  const api = useCallback(
    async <T,>(url: string, init?: RequestInit): Promise<T> => {
      const res = await fetch(url, { ...init, headers: { ...headers(), ...(init?.headers || {}) } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as { error?: string }).error || `HTTP ${res.status}`);
      return body as T;
    },
    [headers]
  );

  const load = useCallback(async () => {
    try {
      const j = await api<Overview>('/api/admin/seo/overview');
      setData(j);
      setForm(j.settings);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>, okMsg?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (okMsg) notify(okMsg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const subTabs: Array<{ id: SubTab; label: string }> = [
    { id: 'overview', label: t('SEO অবস্থা', 'SEO health') },
    { id: 'global', label: t('গ্লোবাল সেটিংস', 'Global settings') },
    { id: 'pages', label: t('পেজ ও সংবাদমাধ্যম', 'Pages & publishers') },
    { id: 'articles', label: t('সংবাদ SEO', 'Article SEO') },
    { id: 'technical', label: t('টেকনিক্যাল', 'Technical') },
    { id: 'backlinks', label: t('ব্যাকলিংক', 'Backlinks') },
  ];

  if (!data) {
    return (
      <div className={cardCls}>
        {error ? <p className="text-xs text-rose-600">{error}</p> : <p className="text-xs text-slate-500">{t('লোড হচ্ছে…', 'Loading…')}</p>}
      </div>
    );
  }

  const a = data.audit;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {subTabs.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSub(s.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded border ${
              sub === s.id ? 'bg-[#0B192C] text-white border-[#0B192C]' : 'border-slate-300 dark:border-slate-700 hover:border-[#C8102E]'
            }`}
          >
            {s.label}
          </button>
        ))}
        <button type="button" onClick={() => void load()} className={`${btnGhost} ml-auto`} disabled={busy}>
          <RefreshCw className="w-3.5 h-3.5" />
          {t('রিফ্রেশ', 'Refresh')}
        </button>
      </div>

      {error && (
        <div className="p-3 text-xs rounded border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">{error}</div>
      )}
      {!canWrite && (
        <div className="p-3 text-xs rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
          {t('শুধু সুপার এডমিন SEO পরিবর্তন করতে পারেন। আপনি শুধু দেখতে পারবেন।', 'Only a Super Admin can change SEO. You have read-only access.')}
        </div>
      )}

      {sub === 'overview' && <OverviewView audit={a} t={t} />}
      {sub === 'overview' && data.indexNow && (
        <div className={cardCls}>
          <h3 className="text-sm font-bold mb-2">IndexNow (Bing, Yandex, Seznam)</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t(
              'নতুন সংবাদ প্রতি ১০ মিনিটে স্বয়ংক্রিয়ভাবে সার্চ ইঞ্জিনে পাঠানো হয়।',
              'New articles are sent to search engines automatically every 10 minutes.'
            )}
          </p>
          <p className="text-xs mt-2 font-mono">
            {t('সর্বশেষ অবস্থা', 'Last status')}: {data.indexNow.lastStatus || t('এখনো পাঠানো হয়নি', 'not sent yet')}
          </p>
        </div>
      )}

      {sub === 'global' && (
        <div className="space-y-5">
          {Object.keys(GROUP_LABELS).map((g) => (
            <div key={g} className={cardCls}>
              <h3 className="text-sm font-bold mb-3">{lang === 'en' ? GROUP_LABELS[g][1] : GROUP_LABELS[g][0]}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.settingDefs
                  .filter((d) => d.group === g)
                  .map((d) => (
                    <div key={d.key} className={d.type === 'textarea' ? 'md:col-span-2' : ''}>
                      <label htmlFor={`seo-${d.key}`} className="block text-xs font-semibold mb-1">
                        {lang === 'en' ? d.labelEn : d.labelBn}
                        {(d.key === 'home_title' || d.key === 'home_description') && (
                          <span className={`ml-2 font-mono ${lengthHint((form[d.key] || '').length, d.key === 'home_title' ? 30 : 70, d.key === 'home_title' ? 70 : 170)}`}>
                            {(form[d.key] || '').length}
                          </span>
                        )}
                      </label>
                      {d.type === 'textarea' ? (
                        <textarea
                          id={`seo-${d.key}`}
                          rows={d.key === 'home_intro' ? 6 : 3}
                          value={form[d.key] ?? ''}
                          disabled={!canWrite}
                          onChange={(e) => setForm({ ...form, [d.key]: e.target.value })}
                          className={inputCls}
                        />
                      ) : (
                        <input
                          id={`seo-${d.key}`}
                          value={form[d.key] ?? ''}
                          disabled={!canWrite}
                          onChange={(e) => setForm({ ...form, [d.key]: e.target.value })}
                          className={inputCls}
                        />
                      )}
                      {d.help && <p className="mt-1 text-[11px] text-slate-500">{d.help}</p>}
                    </div>
                  ))}
              </div>
            </div>
          ))}
          {canWrite && (
            <button
              type="button"
              disabled={busy}
              className={btnPrimary}
              onClick={() =>
                run(async () => {
                  await api('/api/admin/seo/settings', { method: 'PUT', body: JSON.stringify({ settings: form }) });
                  await load();
                }, t('SEO সেটিংস সংরক্ষিত হয়েছে', 'SEO settings saved'))
              }
            >
              {t('SEO সেটিংস সংরক্ষণ করুন', 'Save SEO settings')}
            </button>
          )}
        </div>
      )}

      {sub === 'pages' && <PagesView audit={a} api={api} run={run} busy={busy} canWrite={canWrite} t={t} reload={load} />}
      {sub === 'articles' && <ArticlesView api={api} run={run} busy={busy} canWrite={canWrite} t={t} />}
      {sub === 'technical' && <TechnicalView audit={a} api={api} run={run} busy={busy} canWrite={canWrite} t={t} reload={load} />}
      {sub === 'backlinks' && (
        <BacklinksView
          api={api}
          run={run}
          busy={busy}
          canWrite={canWrite}
          t={t}
          token={token}
          statuses={data.backlinkStatuses}
          categories={data.backlinkCategories}
          siteUrl={a.siteUrl}
        />
      )}
    </div>
  );
};

type T = (bn: string, en: string) => string;
type Api = <R>(url: string, init?: RequestInit) => Promise<R>;
type Run = (fn: () => Promise<void>, okMsg?: string) => Promise<void>;

const OverviewView: React.FC<{ audit: Audit; t: T }> = ({ audit: a, t }) => (
  <div className="space-y-5">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        [t('সাইটম্যাপে URL', 'URLs in sitemap'), a.sitemaps.sitemapUrlCount],
        [t('নিউজ সাইটম্যাপে (৪৮ ঘণ্টা)', 'In news sitemap (48h)'), a.sitemaps.newsSitemapUrlCount],
        [t('প্রকাশিত সংবাদ', 'Published articles'), a.content.published],
        [t('সংবাদমাধ্যম পেজ', 'Publisher pages'), a.publishers.length],
        [t('ম্যানুয়াল SEO ওভাররাইড', 'Manual SEO overrides'), a.overrides.total],
        [t('রিডাইরেক্ট', 'Redirects'), a.redirects],
        [t('৪০৪ URL (লগ)', '404 URLs logged'), a.notFound.length],
        [t('লাইভ রেফারিং ডোমেইন', 'Live referring domains'), a.backlinks.referringDomainsLive],
      ].map(([label, value]) => (
        <div key={String(label)} className={cardCls}>
          <div className="text-[11px] text-slate-500">{label}</div>
          <div className="text-xl font-bold mt-1">{value}</div>
        </div>
      ))}
    </div>

    <div className={cardCls}>
      <h3 className="text-sm font-bold mb-3">{t('সেটআপ চেকলিস্ট', 'Setup checklist')}</h3>
      <ul className="space-y-2 text-xs">
        {a.checks.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            {c.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-500" />}
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
    </div>

    <div className={cardCls}>
      <h3 className="text-sm font-bold mb-3">{t('কনটেন্ট মান', 'Content quality')}</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div>
          {t('সারাংশ ছাড়া সংবাদ', 'Articles without summary')}: <b>{a.content.noSummary}</b>
        </div>
        <div>
          {t('ছবি ছাড়া সংবাদ', 'Articles without image')}: <b>{a.content.noImage}</b>
        </div>
        <div>
          {t('১১০ অক্ষরের বেশি শিরোনাম', 'Titles over 110 chars')}: <b>{a.content.longTitles}</b>
        </div>
      </div>
      {a.content.duplicateTitles.length > 0 && (
        <div className="mt-4">
          <div className="text-xs font-semibold mb-1">{t('একই শিরোনামের একাধিক সংবাদ', 'Duplicate titles')}</div>
          <ul className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
            {a.content.duplicateTitles.map((d) => (
              <li key={d.title}>
                ×{d.n} — {d.title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>

    <div className={cardCls}>
      <h3 className="text-sm font-bold mb-2">Google Search Console</h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 flex gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
        <span>{a.searchConsole.note}</span>
      </p>
      <a
        href="https://search.google.com/search-console"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 mt-3 text-xs text-[#C8102E] hover:underline"
      >
        {t('Search Console খুলুন', 'Open Search Console')}
        <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  </div>
);

const OverrideEditor: React.FC<{
  path: string;
  api: Api;
  run: Run;
  busy: boolean;
  canWrite: boolean;
  t: T;
  onSaved?: () => void;
}> = ({ path, api, run, busy, canWrite, t, onSaved }) => {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [o, setO] = useState<OverrideRow>({ ...EMPTY_OVERRIDE, path });
  const [showHead, setShowHead] = useState(false);

  const loadPreview = useCallback(async () => {
    const p = await api<Preview>(`/api/admin/seo/preview?path=${encodeURIComponent(path)}`);
    setPreview(p);
    setO(p.override ? { ...EMPTY_OVERRIDE, ...p.override } : { ...EMPTY_OVERRIDE, path: p.path });
  }, [api, path]);

  useEffect(() => {
    void loadPreview().catch(() => setPreview(null));
  }, [loadPreview]);

  if (!preview) return <p className="text-xs text-slate-500">{t('লোড হচ্ছে…', 'Loading…')}</p>;

  const field = (key: keyof OverrideRow, label: string, textarea = false, placeholder = '') => (
    <div className={textarea ? 'md:col-span-2' : ''}>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      {textarea ? (
        <textarea
          rows={3}
          value={(o[key] as string) || ''}
          placeholder={placeholder}
          disabled={!canWrite}
          onChange={(e) => setO({ ...o, [key]: e.target.value })}
          className={inputCls}
        />
      ) : (
        <input
          value={(o[key] as string) || ''}
          placeholder={placeholder}
          disabled={!canWrite}
          onChange={(e) => setO({ ...o, [key]: e.target.value })}
          className={inputCls}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="p-4 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
        <div className="text-[11px] text-slate-500 mb-1">
          {t('Google-এ যেমন দেখাতে পারে', 'How it may look on Google')} · HTTP {preview.status} · {preview.pageKind}
          {preview.noindex && <span className="ml-2 font-bold text-rose-600">NOINDEX</span>}
        </div>
        <div className="text-[13px] text-emerald-700 dark:text-emerald-400 truncate">{preview.canonical}</div>
        <div className="text-base text-[#1a0dab] dark:text-sky-400 font-medium leading-snug">{preview.title}</div>
        <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">{preview.description}</div>
        <div className="mt-2 text-[11px] text-slate-500 space-x-3">
          <span className={lengthHint(preview.titleLength, 30, 70)}>
            {t('টাইটেল', 'Title')}: {preview.titleLength}
          </span>
          <span className={lengthHint(preview.descriptionLength, 70, 170)}>
            {t('ডেসক্রিপশন', 'Description')}: {preview.descriptionLength}
          </span>
          <span>Schema: {preview.jsonLdTypes.join(', ') || '—'}</span>
        </div>
        <button type="button" className="mt-2 text-[11px] text-[#C8102E] hover:underline" onClick={() => setShowHead(!showHead)}>
          {showHead ? t('HTML লুকান', 'Hide HTML') : t('ক্রলার যে <head> পায় তা দেখুন', 'Show the <head> crawlers receive')}
        </button>
        {showHead && (
          <pre className="mt-2 max-h-72 overflow-auto text-[10px] p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded whitespace-pre-wrap break-all">
            {preview.headHtml}
          </pre>
        )}
      </div>

      {preview.status === 200 && preview.pageKind !== 'admin' && (
        <>
          <p className="text-[11px] text-slate-500">
            {t(
              'খালি ঘর স্বয়ংক্রিয় মান ব্যবহার করবে। শুধু যা বদলাতে চান তা লিখুন।',
              'Empty fields use the automatic value. Fill only what you want to change.'
            )}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {field('title', t('SEO টাইটেল', 'SEO title'))}
            {field('keywords', t('কীওয়ার্ড', 'Keywords'))}
            {field('description', t('মেটা ডেসক্রিপশন', 'Meta description'), true)}
            {field('h1', 'H1')}
            {field('canonical', t('Canonical URL (ঐচ্ছিক)', 'Canonical URL (optional)'), false, preview.canonical)}
            {field('intro', t('পেজের পরিচিতি লেখা (প্রতি অনুচ্ছেদের মাঝে খালি লাইন)', 'Page introduction text (blank line between paragraphs)'), true)}
            {field('og_image', t('শেয়ার ছবি URL', 'Share image URL'))}
            {field('image_alt', t('ছবির ALT লেখা', 'Image ALT text'))}
          </div>
          <label className="inline-flex items-center gap-2 text-xs">
            <input type="checkbox" checked={Boolean(o.noindex)} disabled={!canWrite} onChange={(e) => setO({ ...o, noindex: e.target.checked ? 1 : 0 })} />
            {t('এই পেজটি Google-এ দেখাবে না (noindex) এবং সাইটম্যাপ থেকে বাদ যাবে', 'Hide this page from Google (noindex) and remove it from the sitemap')}
          </label>
          {canWrite && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                className={btnPrimary}
                onClick={() =>
                  run(async () => {
                    await api('/api/admin/seo/overrides', { method: 'PUT', body: JSON.stringify({ ...o, path: preview.path }) });
                    await loadPreview();
                    onSaved?.();
                  }, t('পেজের SEO সংরক্ষিত হয়েছে', 'Page SEO saved'))
                }
              >
                {t('সংরক্ষণ করুন', 'Save')}
              </button>
              {preview.override && (
                <button
                  type="button"
                  disabled={busy}
                  className={btnGhost}
                  onClick={() =>
                    run(async () => {
                      await api(`/api/admin/seo/overrides?path=${encodeURIComponent(preview.path)}`, { method: 'DELETE' });
                      await loadPreview();
                      onSaved?.();
                    }, t('স্বয়ংক্রিয় SEO-তে ফেরত গেছে', 'Reverted to automatic SEO'))
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t('স্বয়ংক্রিয়তে ফেরত যান', 'Revert to automatic')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

const PagesView: React.FC<{ audit: Audit; api: Api; run: Run; busy: boolean; canWrite: boolean; t: T; reload: () => Promise<void> }> = ({
  audit,
  api,
  run,
  busy,
  canWrite,
  t,
  reload,
}) => {
  const [path, setPath] = useState('/');
  const [custom, setCustom] = useState('');
  const pages: Array<[string, string]> = [
    ['/', t('হোমপেজ', 'Homepage')],
    ['/latest-news', t('সর্বশেষ সংবাদ', 'Latest news')],
    ['/sources', t('সংবাদমাধ্যমের তালিকা', 'Publisher list')],
    ['/districts', t('৬৪ জেলা', '64 districts')],
    ['/category/bangladesh', t('বাংলাদেশ', 'Bangladesh')],
    ['/category/politics', t('রাজনীতি', 'Politics')],
    ['/category/economy', t('অর্থনীতি', 'Economy')],
    ['/category/international', t('আন্তর্জাতিক', 'International')],
    ['/category/sports', t('খেলাধুলা', 'Sports')],
    ['/category/technology', t('প্রযুক্তি', 'Technology')],
    ['/category/education', t('শিক্ষা', 'Education')],
    ['/about', t('আমাদের সম্পর্কে', 'About')],
    ['/contact', t('যোগাযোগ', 'Contact')],
    ['/editorial-policy', t('সম্পাদকীয় নীতি', 'Editorial policy')],
    ['/privacy', t('গোপনীয়তা', 'Privacy')],
    ['/terms', t('শর্তাবলি', 'Terms')],
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className={`${cardCls} lg:col-span-4 space-y-4 max-h-[75vh] overflow-auto`}>
        <div>
          <div className="text-xs font-bold mb-2">{t('স্থায়ী পেজ', 'Site pages')}</div>
          <div className="flex flex-wrap gap-1.5">
            {pages.map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => setPath(p)}
                className={`px-2 py-1 text-[11px] rounded border ${path === p ? 'bg-[#0B192C] text-white border-[#0B192C]' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-xs font-bold mb-2">
            {t('সংবাদমাধ্যম পেজ', 'Publisher pages')} ({audit.publishers.length})
          </div>
          <ul className="space-y-1">
            {audit.publishers.map((p) => (
              <li key={p.slug}>
                <button
                  type="button"
                  onClick={() => setPath(`/publishers/${p.slug}`)}
                  className={`w-full text-left px-2 py-1.5 text-xs rounded flex justify-between gap-2 ${
                    path === `/publishers/${p.slug}` ? 'bg-slate-100 dark:bg-slate-800 font-semibold' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate">
                    {p.name_bn} <span className="text-slate-500">({p.name})</span>
                  </span>
                  <span className="shrink-0 text-slate-500">
                    {p.article_count}
                    {p.has_override ? ' ✎' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">
            {t(
              'নতুন সংবাদমাধ্যম (যেমন সমকাল, মানবজমিন) যোগ করতে "সংবাদমাধ্যম ও সময়সূচি" ট্যাবে তাদের RSS ফিড যুক্ত করুন — তারপর এখানে পেজ স্বয়ংক্রিয়ভাবে তৈরি হবে।',
              'To add new publishers (e.g. Samakal, Manabzamin), connect their RSS feed in the "Publishers & Schedule" tab; their page appears here automatically.'
            )}
          </p>
        </div>
        <div>
          <div className="text-xs font-bold mb-2">{t('অন্য যেকোনো URL', 'Any other URL')}</div>
          <div className="flex gap-2">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="/article/… " className={inputCls} />
            <button type="button" className={btnGhost} onClick={() => custom && setPath(custom)}>
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
      <div className={`${cardCls} lg:col-span-8`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold font-mono">{path}</h3>
          <a href={path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[#C8102E] hover:underline">
            {t('পেজ খুলুন', 'Open page')}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <OverrideEditor key={path} path={path} api={api} run={run} busy={busy} canWrite={canWrite} t={t} onSaved={() => void reload()} />
      </div>
    </div>
  );
};

const ArticlesView: React.FC<{ api: Api; run: Run; busy: boolean; canWrite: boolean; t: T }> = ({ api, run, busy, canWrite, t }) => {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<
    Array<{ id: string; title: string; publisher_name: string; published_at: string; has_summary: number; has_image: number; seo_title: string | null; seo_noindex: number | null }>
  >([]);
  const [selected, setSelected] = useState<string | null>(null);

  const search = useCallback(async () => {
    const j = await api<{ articles: typeof rows }>(`/api/admin/seo/articles?q=${encodeURIComponent(q)}`);
    setRows(j.articles);
  }, [api, q]);

  useEffect(() => {
    void search().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className={`${cardCls} lg:col-span-5 space-y-3`}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('শিরোনাম, আইডি বা সংবাদমাধ্যম', 'Title, ID or publisher')} className={inputCls} />
          <button type="submit" className={btnGhost}>
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
        <ul className="space-y-1 max-h-[65vh] overflow-auto">
          {rows.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setSelected(r.id)}
                className={`w-full text-left px-2 py-2 rounded text-xs ${selected === r.id ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
              >
                <div className="font-semibold line-clamp-2">{r.seo_title || r.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 space-x-2">
                  <span>{r.publisher_name}</span>
                  <span>{r.published_at.slice(0, 10)}</span>
                  {!r.has_summary && <span className="text-amber-600">{t('সারাংশ নেই', 'no summary')}</span>}
                  {!r.has_image && <span className="text-amber-600">{t('ছবি নেই', 'no image')}</span>}
                  {r.seo_title && <span className="text-sky-600">✎ SEO</span>}
                  {r.seo_noindex ? <span className="text-rose-600">noindex</span> : null}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={`${cardCls} lg:col-span-7`}>
        {selected ? (
          <OverrideEditor key={selected} path={`/article/${selected}`} api={api} run={run} busy={busy} canWrite={canWrite} t={t} onSaved={() => void search()} />
        ) : (
          <p className="text-xs text-slate-500">
            {t(
              'প্রতিটি সংবাদের SEO স্বয়ংক্রিয়ভাবে তৈরি হয় (টাইটেল, ডেসক্রিপশন, canonical, NewsArticle schema, মূল সূত্র)। ম্যানুয়ালি বদলাতে বাম পাশ থেকে একটি সংবাদ বেছে নিন।',
              'Every article gets automatic SEO (title, description, canonical, NewsArticle schema, source attribution). Pick an article on the left to edit it manually.'
            )}
          </p>
        )}
      </div>
    </div>
  );
};

const TechnicalView: React.FC<{ audit: Audit; api: Api; run: Run; busy: boolean; canWrite: boolean; t: T; reload: () => Promise<void> }> = ({
  audit,
  api,
  run,
  busy,
  canWrite,
  t,
  reload,
}) => {
  const [redirects, setRedirects] = useState<Array<{ id: number; from_path: string; to_url: string; status_code: number; hits: number; last_hit_at: string | null }>>([]);
  const [nr, setNr] = useState({ from_path: '', to_url: '', status_code: 301 });

  const loadRedirects = useCallback(async () => {
    const j = await api<{ redirects: typeof redirects }>('/api/admin/seo/redirects');
    setRedirects(j.redirects);
  }, [api]);

  useEffect(() => {
    void loadRedirects().catch(() => {});
  }, [loadRedirects]);

  const links: Array<[string, string, number | null]> = [
    ['sitemap.xml', audit.sitemaps.sitemap, audit.sitemaps.sitemapUrlCount],
    ['news-sitemap.xml', audit.sitemaps.newsSitemap, audit.sitemaps.newsSitemapUrlCount],
    ['rss.xml', audit.sitemaps.rss, null],
    ['robots.txt', audit.sitemaps.robots, null],
  ];

  return (
    <div className="space-y-5">
      <div className={cardCls}>
        <h3 className="text-sm font-bold mb-3">{t('সাইটম্যাপ, ফিড ও robots.txt', 'Sitemaps, feeds & robots.txt')}</h3>
        <ul className="text-xs space-y-1.5">
          {links.map(([label, url, count]) => (
            <li key={label} className="flex items-center gap-2">
              <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#C8102E] hover:underline font-mono">
                {url}
                <ExternalLink className="w-3 h-3" />
              </a>
              {count !== null && <span className="text-slate-500">({count} URL)</span>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-slate-500">
          {t(
            'সাইটম্যাপ প্রতিটি অনুরোধে ডাটাবেস থেকে তৈরি হয়, তাই নতুন সংবাদ সাথে সাথে যুক্ত হয়। robots.txt-এর অতিরিক্ত নিয়ম "গ্লোবাল সেটিংস" → টেকনিক্যাল অংশে বদলান। Search Console-এ sitemap.xml ও news-sitemap.xml দুটোই জমা দিন।',
            'Sitemaps are generated from the database on every request, so new articles appear immediately. Edit extra robots.txt rules under Global settings → Technical. Submit both sitemap.xml and news-sitemap.xml in Search Console.'
          )}
        </p>
      </div>

      <div className={cardCls}>
        <h3 className="text-sm font-bold mb-3">{t('রিডাইরেক্ট ম্যানেজার', 'Redirect manager')}</h3>
        {canWrite && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 mb-4">
            <input className={`${inputCls} md:col-span-4`} placeholder="/old-path" value={nr.from_path} onChange={(e) => setNr({ ...nr, from_path: e.target.value })} />
            <input className={`${inputCls} md:col-span-5`} placeholder="/new-path or https://…" value={nr.to_url} onChange={(e) => setNr({ ...nr, to_url: e.target.value })} />
            <select className={`${inputCls} md:col-span-1`} value={nr.status_code} onChange={(e) => setNr({ ...nr, status_code: Number(e.target.value) })}>
              <option value={301}>301</option>
              <option value={302}>302</option>
            </select>
            <button
              type="button"
              disabled={busy}
              className={`${btnPrimary} md:col-span-2`}
              onClick={() =>
                run(async () => {
                  await api('/api/admin/seo/redirects', { method: 'POST', body: JSON.stringify(nr) });
                  setNr({ from_path: '', to_url: '', status_code: 301 });
                  await loadRedirects();
                  await reload();
                }, t('রিডাইরেক্ট যোগ হয়েছে', 'Redirect added'))
              }
            >
              {t('যোগ করুন', 'Add')}
            </button>
          </div>
        )}
        {redirects.length === 0 ? (
          <p className="text-xs text-slate-500">{t('কোনো রিডাইরেক্ট নেই।', 'No redirects yet.')}</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">From</th>
                <th>To</th>
                <th>Code</th>
                <th>Hits</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {redirects.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 font-mono">{r.from_path}</td>
                  <td className="font-mono break-all">{r.to_url}</td>
                  <td>{r.status_code}</td>
                  <td>{r.hits}</td>
                  <td className="text-right">
                    {canWrite && (
                      <button
                        type="button"
                        className="text-rose-600"
                        onClick={() =>
                          run(async () => {
                            await api(`/api/admin/seo/redirects/${r.id}`, { method: 'DELETE' });
                            await loadRedirects();
                          })
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className={cardCls}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">{t('৪০৪ এরর মনিটর', '404 error monitor')}</h3>
          {canWrite && audit.notFound.length > 0 && (
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                run(async () => {
                  await api('/api/admin/seo/not-found', { method: 'DELETE' });
                  await reload();
                })
              }
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('সব মুছুন', 'Clear all')}
            </button>
          )}
        </div>
        {audit.notFound.length === 0 ? (
          <p className="text-xs text-slate-500">{t('এখনো কোনো ৪০৪ লগ হয়নি।', 'No 404s logged yet.')}</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">Path</th>
                <th>Hits</th>
                <th>{t('সর্বশেষ', 'Last seen')}</th>
                <th>Referrer</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {audit.notFound.map((n) => (
                <tr key={n.path} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 font-mono break-all">{n.path}</td>
                  <td>{n.hits}</td>
                  <td>{n.last_seen.slice(0, 16).replace('T', ' ')}</td>
                  <td className="break-all text-slate-500">{n.last_referrer || '—'}</td>
                  <td className="text-right">
                    {canWrite && (
                      <button
                        type="button"
                        className="text-[11px] text-[#C8102E] hover:underline whitespace-nowrap"
                        onClick={() => setNr({ from_path: n.path, to_url: '', status_code: 301 })}
                      >
                        {t('রিডাইরেক্ট করুন', 'Redirect')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const EMPTY_BACKLINK = { source_url: '', target_url: '', anchor_text: '', category: 'tech_blog', status: 'planned', contact: '', notes: '' };

const BacklinksView: React.FC<{
  api: Api;
  run: Run;
  busy: boolean;
  canWrite: boolean;
  t: T;
  token: string;
  statuses: string[];
  categories: string[];
  siteUrl: string;
}> = ({ api, run, busy, canWrite, t, token, statuses, categories, siteUrl }) => {
  const [rows, setRows] = useState<Backlink[]>([]);
  const [editing, setEditing] = useState<(typeof EMPTY_BACKLINK & { id?: number }) | null>(null);
  const [filter, setFilter] = useState('all');
  const [csv, setCsv] = useState('');

  const loadRows = useCallback(async () => {
    const j = await api<{ backlinks: Backlink[] }>('/api/admin/seo/backlinks');
    setRows(j.backlinks);
  }, [api]);

  useEffect(() => {
    void loadRows().catch(() => {});
  }, [loadRows]);

  const visible = rows.filter((r) => filter === 'all' || r.status === filter);
  const domains = new Set(rows.filter((r) => r.status === 'live' || r.status === 'nofollow').map((r) => r.source_domain));
  const anchors = rows
    .filter((r) => r.anchor_text && (r.status === 'live' || r.status === 'nofollow'))
    .reduce<Record<string, number>>((acc, r) => {
      acc[r.anchor_text as string] = (acc[r.anchor_text as string] || 0) + 1;
      return acc;
    }, {});

  const exportCsv = async () => {
    const res = await fetch('/api/admin/seo/backlinks/export.csv', { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nextnews-backlinks.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="p-3 text-xs rounded border border-sky-200 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300">
        {t(
          'এখানে শুধু বাস্তব, সম্পাদকীয় বা প্রাসঙ্গিক ব্যাকলিংক ট্র্যাক করুন: টেক ব্লগ রিভিউ, বিজনেস/স্টার্টআপ ডিরেক্টরি, অংশীদার সাইট, গেস্ট আর্টিকেল। কেনা ডু-ফলো লিংক, PBN বা অটোমেটিক লিংক সফটওয়্যার Google-এর স্প্যাম নীতি ভঙ্গ করে।',
          'Track only genuine editorial or relevant backlinks here: tech blog reviews, business/startup directories, partners, guest articles. Paid dofollow links, PBNs and automated link software violate Google spam policies.'
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={cardCls}>
          <div className="text-[11px] text-slate-500">{t('মোট রেকর্ড', 'Total records')}</div>
          <div className="text-xl font-bold">{rows.length}</div>
        </div>
        <div className={cardCls}>
          <div className="text-[11px] text-slate-500">{t('যাচাইকৃত লাইভ ডোমেইন', 'Verified live domains')}</div>
          <div className="text-xl font-bold">{domains.size}</div>
        </div>
        <div className={cardCls}>
          <div className="text-[11px] text-slate-500">{t('আউটরিচ চলছে', 'In outreach')}</div>
          <div className="text-xl font-bold">{rows.filter((r) => r.status === 'outreach').length}</div>
        </div>
        <div className={cardCls}>
          <div className="text-[11px] text-slate-500">{t('হারানো/ভাঙা', 'Lost / broken')}</div>
          <div className="text-xl font-bold text-rose-600">{rows.filter((r) => r.status === 'lost' || r.status === 'broken').length}</div>
        </div>
      </div>

      <div className={cardCls}>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select className={`${inputCls} w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">{t('সব স্ট্যাটাস', 'All statuses')}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {canWrite && (
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing({ ...EMPTY_BACKLINK, target_url: `${siteUrl}/` })}>
                <Link2 className="w-3.5 h-3.5" />
                {t('নতুন ব্যাকলিংক', 'New backlink')}
              </button>
              <button
                type="button"
                className={btnGhost}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await api<{ checked: number }>('/api/admin/seo/backlinks/check-all', { method: 'POST' });
                    await loadRows();
                    if (r.checked === 0) throw new Error(t('যাচাই করার মতো কোনো লিংক নেই (planned বাদে)', 'Nothing to check (planned links are skipped)'));
                  }, t('লিংক যাচাই শেষ', 'Link check finished'))
                }
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('সব লিংক যাচাই', 'Check all links')}
              </button>
            </>
          )}
          <button type="button" className={btnGhost} onClick={() => void exportCsv()}>
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>

        {editing && (
          <div className="p-4 mb-4 rounded border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3">
            <input className={inputCls} placeholder={t('সোর্স পেজ URL (যেখানে লিংক আছে)', 'Source page URL (where the link is)')} value={editing.source_url} onChange={(e) => setEditing({ ...editing, source_url: e.target.value })} />
            <input className={inputCls} placeholder={t('টার্গেট URL (আপনার সাইটের)', 'Target URL (on your site)')} value={editing.target_url} onChange={(e) => setEditing({ ...editing, target_url: e.target.value })} />
            <input className={inputCls} placeholder="Anchor text" value={editing.anchor_text} onChange={(e) => setEditing({ ...editing, anchor_text: e.target.value })} />
            <input className={inputCls} placeholder={t('যোগাযোগ (নাম/ইমেইল)', 'Contact (name/email)')} value={editing.contact} onChange={(e) => setEditing({ ...editing, contact: e.target.value })} />
            <select className={inputCls} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select className={inputCls} value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <textarea className={`${inputCls} md:col-span-2`} rows={2} placeholder={t('নোট', 'Notes')} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api(editing.id ? `/api/admin/seo/backlinks/${editing.id}` : '/api/admin/seo/backlinks', {
                      method: editing.id ? 'PUT' : 'POST',
                      body: JSON.stringify(editing),
                    });
                    setEditing(null);
                    await loadRows();
                  }, t('সংরক্ষিত হয়েছে', 'Saved'))
                }
              >
                {t('সংরক্ষণ', 'Save')}
              </button>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                {t('বাতিল', 'Cancel')}
              </button>
            </div>
          </div>
        )}

        {visible.length === 0 ? (
          <p className="text-xs text-slate-500">{t('কোনো রেকর্ড নেই।', 'No records.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">{t('ডোমেইন', 'Domain')}</th>
                  <th>Anchor</th>
                  <th>{t('ধরন', 'Category')}</th>
                  <th>Status</th>
                  <th>Rel</th>
                  <th>{t('সর্বশেষ যাচাই', 'Last check')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800 align-top">
                    <td className="py-1.5">
                      <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-[#C8102E] hover:underline">
                        {r.source_domain}
                      </a>
                    </td>
                    <td>{r.anchor_text || '—'}</td>
                    <td>{r.category}</td>
                    <td>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          r.status === 'live'
                            ? 'bg-emerald-100 text-emerald-700'
                            : r.status === 'lost' || r.status === 'broken'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td>{r.link_rel}</td>
                    <td title={r.last_check_result || ''}>{r.last_checked_at ? r.last_checked_at.slice(0, 16).replace('T', ' ') : '—'}</td>
                    <td className="text-right whitespace-nowrap space-x-2">
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            className="text-[11px] text-[#C8102E] hover:underline"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await api(`/api/admin/seo/backlinks/${r.id}/check`, { method: 'POST' });
                                await loadRows();
                              }, t('যাচাই হয়েছে', 'Checked'))
                            }
                          >
                            {t('যাচাই', 'Check')}
                          </button>
                          <button
                            type="button"
                            className="text-[11px] hover:underline"
                            onClick={() =>
                              setEditing({
                                id: r.id,
                                source_url: r.source_url,
                                target_url: r.target_url,
                                anchor_text: r.anchor_text || '',
                                category: r.category,
                                status: r.status,
                                contact: r.contact || '',
                                notes: r.notes || '',
                              })
                            }
                          >
                            {t('এডিট', 'Edit')}
                          </button>
                          <button
                            type="button"
                            className="text-rose-600"
                            onClick={() =>
                              run(async () => {
                                await api(`/api/admin/seo/backlinks/${r.id}`, { method: 'DELETE' });
                                await loadRows();
                              })
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {Object.keys(anchors).length > 0 && (
        <div className={cardCls}>
          <h3 className="text-sm font-bold mb-2">{t('অ্যাঙ্কর টেক্সট বণ্টন (লাইভ লিংক)', 'Anchor text distribution (live links)')}</h3>
          <ul className="text-xs space-y-1">
            {Object.entries(anchors)
              .sort((x, y) => y[1] - x[1])
              .map(([anchor, n]) => (
                <li key={anchor}>
                  {anchor} — <b>{n}</b>
                </li>
              ))}
          </ul>
        </div>
      )}

      {canWrite && (
        <div className={cardCls}>
          <h3 className="text-sm font-bold mb-2">{t('CSV ইমপোর্ট', 'CSV import')}</h3>
          <p className="text-[11px] text-slate-500 mb-2">
            {t('কলাম', 'Columns')}: source_url, target_url, anchor_text, category, status, contact, notes
          </p>
          <textarea className={inputCls} rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="source_url,anchor_text,category,status" />
          <div className="flex gap-2 mt-2">
            <label className={`${btnGhost} cursor-pointer`}>
              <Upload className="w-3.5 h-3.5" />
              {t('ফাইল বাছুন', 'Choose file')}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setCsv(await f.text());
                }}
              />
            </label>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !csv.trim()}
              onClick={() =>
                run(async () => {
                  const r = await api<{ imported: number; errors: string[] }>('/api/admin/seo/backlinks/import', { method: 'POST', body: JSON.stringify({ csv }) });
                  setCsv('');
                  await loadRows();
                  if (r.errors.length) throw new Error(`${r.imported} imported; ${r.errors.join('; ')}`);
                }, t('ইমপোর্ট সম্পন্ন', 'Import complete'))
              }
            >
              {t('ইমপোর্ট', 'Import')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
