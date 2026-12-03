import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Layout,
  Palette,
  Plus,
  Save,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  DEFAULT_HOMEPAGE_SECTIONS,
  parseHomepageSections,
  sanitizeHexColor,
  type HomepageSectionConfig,
} from '../../shared/platformHelpers';
import type { AboutSectionItem, FounderProfile, MediaAsset } from '../../types/news';

interface AdminWebsiteContentTabProps {
  token: string;
  canEditSettings: boolean;
  canEditAbout: boolean;
  onPublicDataChanged: () => void;
  notify: (msg: string) => void;
}

type ContentSubTab = 'general' | 'homepage' | 'header_footer' | 'branding' | 'about_founder' | 'maintenance';

export const CROP_PRESETS: Array<{ value: string; label: string; className: string }> = [
  { value: '50% 20%', label: 'Upper Center (Portrait Ideal)', className: 'object-[50%_20%]' },
  { value: '50% 0%', label: 'Top Edge', className: 'object-top' },
  { value: '50% 50%', label: 'Exact Center', className: 'object-center' },
  { value: '50% 80%', label: 'Lower Center', className: 'object-[50%_80%]' },
  { value: '25% 25%', label: 'Upper Left', className: 'object-[25%_25%]' },
  { value: '75% 25%', label: 'Upper Right', className: 'object-[75%_25%]' },
];

export function getCropClass(crop?: string | null): string {
  return CROP_PRESETS.find((p) => p.value === crop)?.className || 'object-[50%_20%]';
}

export const AdminWebsiteContentTab: React.FC<AdminWebsiteContentTabProps> = ({
  token,
  canEditSettings,
  canEditAbout,
  onPublicDataChanged,
  notify,
}) => {
  const { t } = useLanguage();
  const [subTab, setSubTab] = useState<ContentSubTab>(canEditSettings ? 'general' : 'about_founder');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [sectionsOrder, setSectionsOrder] = useState<HomepageSectionConfig[]>(DEFAULT_HOMEPAGE_SECTIONS);

  const [founders, setFounders] = useState<FounderProfile[]>([]);
  const [activeFounder, setActiveFounder] = useState<FounderProfile | null>(null);
  const [aboutSections, setAboutSections] = useState<AboutSectionItem[]>([]);
  const [newSection, setNewSection] = useState({ title_bn: '', title_en: '', body_bn: '', body_en: '' });
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [uploadingPortrait, setUploadingPortrait] = useState(false);
  const [uploadingBrandImg, setUploadingBrandImg] = useState<string | null>(null);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, aboutRes, mediaRes] = await Promise.all([
        fetch('/api/admin/settings', { headers: authHeaders() }).catch(() => null),
        fetch('/api/admin/about', { headers: authHeaders() }).catch(() => null),
        fetch('/api/admin/media', { headers: authHeaders() }).catch(() => null),
      ]);

      if (setRes && setRes.ok) {
        const sj = await setRes.json();
        const map: Record<string, string> = {};
        for (const row of sj.settings || []) map[row.key] = row.value;
        setSettings(map);
        setSectionsOrder(parseHomepageSections(map.homepage_sections_json));
      }

      if (aboutRes && aboutRes.ok) {
        const aj = await aboutRes.json();
        const list = (aj.founders || []) as FounderProfile[];
        setFounders(list);
        if (list.length > 0) setActiveFounder(list[0]);
        setAboutSections((aj.sections || []) as AboutSectionItem[]);
      }

      if (mediaRes && mediaRes.ok) {
        const mj = await mediaRes.json();
        setMediaAssets((mj.assets || []) as MediaAsset[]);
      }
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const saveSettingKeys = async (subset: Record<string, string>, successMsg: string) => {
    if (!canEditSettings) {
      notify('Only Super Admin can update global site settings.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ settings: subset }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || 'Failed to save settings');
      }
      notify(successMsg);
      onPublicDataChanged();
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save error');
    } finally {
      setSaving(false);
    }
  };

  const uploadImageAsset = async (file: File, category: string, cropPosition = '50% 20%') => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 400 });
      img.onerror = () => resolve({ width: 400, height: 400 });
      img.src = dataUrl;
    });

    const res = await fetch('/api/admin/media', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type || 'image/png',
        dataBase64: dataUrl,
        width: dims.width,
        height: dims.height,
        category,
        alt_text: file.name.replace(/\.[^.]+$/, ''),
        crop_position: cropPosition,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Upload failed');
    return json as MediaAsset;
  };

  const handleSaveFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFounder) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/about/founder/${activeFounder.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(activeFounder),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Failed to save founder profile');
      notify(t('প্রতিষ্ঠাতা প্রোফাইল ও ছবি আপডেট হয়েছে', 'Founder profile & portrait saved'));
      onPublicDataChanged();
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update error');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveSection = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sectionsOrder.length) return;
    const copy = [...sectionsOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setSectionsOrder(copy);
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        {t('ওয়েবসাইট কনটেন্ট ও লেআউট লোড হচ্ছে...', 'Loading website content & layout studio...')}
      </div>
    );
  }

  const subTabs: Array<{ id: ContentSubTab; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: 'general', label: t('সাধারণ ও SEO', 'General & SEO'), icon: <Globe className="w-3.5 h-3.5" />, show: canEditSettings },
    { id: 'homepage', label: t('হোমপেজ লেআউট', 'Homepage Layout'), icon: <Layout className="w-3.5 h-3.5" />, show: canEditSettings },
    { id: 'header_footer', label: t('হেডার ও ফুটার', 'Header & Footer'), icon: <FileText className="w-3.5 h-3.5" />, show: canEditSettings },
    { id: 'branding', label: t('লোগো, রঙ ও ফন্ট', 'Branding & Fonts'), icon: <Palette className="w-3.5 h-3.5" />, show: canEditSettings },
    { id: 'about_founder', label: t('আমাদের সম্পর্কে ও প্রতিষ্ঠাতা', 'About Us & Founder'), icon: <UserCheck className="w-3.5 h-3.5" />, show: canEditAbout },
    { id: 'maintenance', label: t('মেইনটেন্যান্স মোড', 'Maintenance Mode'), icon: <AlertTriangle className="w-3.5 h-3.5" />, show: canEditSettings },
  ];

  const frameClass =
    activeFounder?.frame_style === 'circle'
      ? 'rounded-full'
      : activeFounder?.frame_style === 'square'
        ? 'rounded-none'
        : 'rounded-2xl';

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap gap-2 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {subTabs
          .filter((item) => item.show)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                subTab === item.id
                  ? 'bg-[#0B192C] text-white dark:bg-[#C8102E]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
      </div>

      {/* 1. GENERAL & SEO */}
      {subTab === 'general' && canEditSettings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveSettingKeys(
              {
                site_name: settings.site_name || 'NEXT NEWS BD',
                tagline_bn: settings.tagline_bn || '',
                tagline_en: settings.tagline_en || '',
                seo_title_template: settings.seo_title_template || '{title} | NEXT NEWS BD',
                seo_description: settings.seo_description || '',
                site_url: settings.site_url || '',
                contact_email: settings.contact_email || '',
                contact_phone: settings.contact_phone || '',
                office_address_bn: settings.office_address_bn || '',
                office_address_en: settings.office_address_en || '',
                social_facebook: settings.social_facebook || '',
                social_x: settings.social_x || '',
                social_youtube: settings.social_youtube || '',
                analytics_retention_days: settings.analytics_retention_days || '90',
              },
              t('সাধারণ ও SEO সেটিংস সংরক্ষিত হয়েছে', 'General & SEO settings saved')
            );
          }}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold">{t('সাধারণ ওয়েবসাইট ও SEO মেটাডেটা', 'General Website & SEO Metadata')}</h2>
              <p className="text-xs text-slate-500">Controls global site branding, canonical SEO metadata, contact desk, and social links.</p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? t('সংরক্ষণ হচ্ছে...', 'Saving...') : t('সংরক্ষণ করুন', 'Save General Settings')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              { key: 'site_name', label: 'Site Name (Wordmark)' },
              { key: 'site_url', label: 'Canonical Public Site URL (for sitemap & og:url)' },
              { key: 'tagline_bn', label: 'Tagline (Bengali)' },
              { key: 'tagline_en', label: 'Tagline (English)' },
              { key: 'seo_title_template', label: 'SEO Title Template' },
              { key: 'analytics_retention_days', label: 'Analytics Data Retention (Days)' },
              { key: 'contact_email', label: 'Public Contact Email' },
              { key: 'contact_phone', label: 'Public Contact Phone' },
              { key: 'office_address_bn', label: 'Office Address (Bengali)' },
              { key: 'office_address_en', label: 'Office Address (English)' },
              { key: 'social_facebook', label: 'Facebook Page URL' },
              { key: 'social_x', label: 'X / Twitter Profile URL' },
              { key: 'social_youtube', label: 'YouTube Channel URL' },
            ].map((f) => (
              <div key={f.key}>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{f.label}</label>
                <input
                  value={settings[f.key] || ''}
                  onChange={(e) => setSettings({ ...settings, [f.key]: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
            ))}
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Global SEO Meta Description</label>
              <textarea
                rows={2}
                value={settings.seo_description || ''}
                onChange={(e) => setSettings({ ...settings, seo_description: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
          </div>
        </form>
      )}

      {/* 2. HOMEPAGE LAYOUT & SECTION ORDER */}
      {subTab === 'homepage' && canEditSettings && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold">{t('হোমপেজ সেকশন ক্রম ও দৃশ্যমানতা', 'Homepage Section Order & Visibility')}</h2>
                <p className="text-xs text-slate-500">Reorder homepage blocks, toggle sections on/off, and configure feed density.</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void saveSettingKeys(
                    {
                      homepage_sections_json: JSON.stringify(sectionsOrder),
                      articles_per_page: settings.articles_per_page || '12',
                      breaking_ticker_enabled: sectionsOrder.find((s) => s.id === 'breaking_ticker')?.enabled !== false ? 'true' : 'false',
                      logo_slider_enabled: sectionsOrder.find((s) => s.id === 'logo_slider')?.enabled !== false ? 'true' : 'false',
                    },
                    t('হোমপেজ লেআউট প্রকাশিত হয়েছে', 'Homepage layout published live')
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t('লেআউট সেভ ও প্রকাশ করুন', 'Publish Layout')}</span>
              </button>
            </div>

            <div className="space-y-2">
              {sectionsOrder.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded bg-[#0B192C] text-white text-xs font-mono-tabular flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{sec.labelEn}</div>
                      <div className="text-[11px] text-slate-500 truncate">{sec.labelBn}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveSection(idx, -1)}
                      aria-label={`Move ${sec.labelEn} up`}
                      className="p-1.5 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sectionsOrder.length - 1}
                      onClick={() => handleMoveSection(idx, 1)}
                      aria-label={`Move ${sec.labelEn} down`}
                      className="p-1.5 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionsOrder((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, enabled: !item.enabled } : item))
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded ${
                        sec.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600'
                      }`}
                    >
                      {sec.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{sec.enabled ? 'Visible' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
              <div>
                <label className="block font-semibold mb-1">Articles Per Load / Section Batch</label>
                <input
                  type="number"
                  min={6}
                  max={36}
                  value={settings.articles_per_page || '12'}
                  onChange={(e) => setSettings({ ...settings, articles_per_page: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setSectionsOrder(DEFAULT_HOMEPAGE_SECTIONS)}
                  className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded font-semibold hover:border-[#C8102E]"
                >
                  Reset to Recommended Order
                </button>
              </div>
            </div>
          </div>

          {/* Live Homepage Structure Preview */}
          <div className="lg:col-span-4 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Live Wireframe Preview</h3>
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg p-3 bg-slate-50 dark:bg-slate-950 space-y-2">
              <div className="h-5 rounded bg-[#0B192C] text-[10px] text-white px-2 flex items-center justify-between">
                <span>{settings.site_name || 'NEXT NEWS BD'}</span>
                <span>HEADER</span>
              </div>
              {sectionsOrder
                .filter((s) => s.enabled)
                .map((s, i) => (
                  <div
                    key={s.id}
                    className="px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] flex items-center justify-between"
                  >
                    <span className="font-semibold truncate">{s.labelEn}</span>
                    <span className="text-[10px] font-mono text-slate-400">#{i + 1}</span>
                  </div>
                ))}
              <div className="h-5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] px-2 flex items-center justify-center text-slate-600 dark:text-slate-400">
                FOOTER
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. HEADER & FOOTER CONTROLS */}
      {subTab === 'header_footer' && canEditSettings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveSettingKeys(
              {
                header_show_clock: settings.header_show_clock || 'true',
                header_show_search: settings.header_show_search || 'true',
                header_show_lang_toggle: settings.header_show_lang_toggle || 'true',
                header_show_theme_toggle: settings.header_show_theme_toggle || 'true',
                footer_show_publishers_link: settings.footer_show_publishers_link || 'true',
                footer_show_powered_by: settings.footer_show_powered_by || 'true',
                footer_copyright_bn: settings.footer_copyright_bn || '',
                footer_copyright_en: settings.footer_copyright_en || '',
              },
              t('হেডার ও ফুটার সেটিংস আপডেট হয়েছে', 'Header & Footer configuration saved')
            );
          }}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold">{t('হেডার ও ফুটার কন্ট্রোল', 'Header & Footer Elements Control')}</h2>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] rounded">
              <Save className="w-3.5 h-3.5" />
              <span>{t('সেভ করুন', 'Save Header & Footer')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { key: 'header_show_clock', label: 'Show Live Asia/Dhaka Date & Clock in Header' },
              { key: 'header_show_search', label: 'Show Search Button in Header' },
              { key: 'header_show_lang_toggle', label: 'Show Bangla / English Language Switcher' },
              { key: 'header_show_theme_toggle', label: 'Show Dark / Light Theme Switcher' },
              { key: 'footer_show_publishers_link', label: 'Show Publisher Directory Link in Footer' },
              { key: 'footer_show_powered_by', label: 'Show Powered By Modern Innovix Attribution' },
            ].map((tog) => (
              <label key={tog.key} className="flex items-center gap-2.5 p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[tog.key] !== 'false'}
                  onChange={(e) => setSettings({ ...settings, [tog.key]: e.target.checked ? 'true' : 'false' })}
                  className="accent-[#C8102E]"
                />
                <span className="font-semibold">{tog.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Footer Copyright Text (Bengali)</label>
              <input
                value={settings.footer_copyright_bn || ''}
                onChange={(e) => setSettings({ ...settings, footer_copyright_bn: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Footer Copyright Text (English)</label>
              <input
                value={settings.footer_copyright_en || ''}
                onChange={(e) => setSettings({ ...settings, footer_copyright_en: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
          </div>
        </form>
      )}

      {/* 4. BRANDING, LOGOS, COLORS & TYPOGRAPHY */}
      {subTab === 'branding' && canEditSettings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveSettingKeys(
              {
                brand_logo_url: settings.brand_logo_url || '',
                favicon_url: settings.favicon_url || '',
                brand_primary_color: sanitizeHexColor(settings.brand_primary_color, '#0B192C'),
                brand_accent_color: sanitizeHexColor(settings.brand_accent_color, '#C8102E'),
                font_bn_preset: settings.font_bn_preset || 'Hind Siliguri',
                font_en_preset: settings.font_en_preset || 'Plus Jakarta Sans',
                base_font_size_px: settings.base_font_size_px || '16',
              },
              t('ব্র্যান্ডিং, রঙ ও ফন্ট সংরক্ষিত হয়েছে', 'Branding, colors & typography saved')
            );
          }}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold">{t('লোগো, ফ্যাভিকন, রঙ ও টাইপোগ্রাফি', 'Site Logo, Favicon, Brand Colors & Typography')}</h2>
              <p className="text-xs text-slate-500">Changes apply dynamically across the live public portal.</p>
            </div>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] rounded">
              <Save className="w-3.5 h-3.5" />
              <span>{t('ব্র্যান্ডিং সেভ করুন', 'Save Branding')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* Brand Logo Upload */}
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
              <div className="font-bold">Header Brand Logo (Optional Override)</div>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded border border-slate-300 dark:border-slate-700 bg-white flex items-center justify-center overflow-hidden p-1">
                  {settings.brand_logo_url ? (
                    <img src={settings.brand_logo_url} alt="Site Logo" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[10px] text-slate-400">Default SVG</span>
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    placeholder="/api/media/... or https://..."
                    value={settings.brand_logo_url || ''}
                    onChange={(e) => setSettings({ ...settings, brand_logo_url: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B192C] text-white rounded cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingBrandImg === 'logo' ? 'Uploading...' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        className="sr-only"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingBrandImg('logo');
                          try {
                            const asset = await uploadImageAsset(f, 'logo', '50% 50%');
                            setSettings((prev) => ({ ...prev, brand_logo_url: asset.url }));
                            notify('Logo uploaded to Media Library');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Upload failed');
                          } finally {
                            setUploadingBrandImg(null);
                          }
                        }}
                      />
                    </label>
                    {settings.brand_logo_url && (
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, brand_logo_url: '' })}
                        className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Favicon Upload */}
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
              <div className="font-bold">Site Favicon</div>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded border border-slate-300 dark:border-slate-700 bg-white flex items-center justify-center overflow-hidden p-1">
                  {settings.favicon_url ? (
                    <img src={settings.favicon_url} alt="Favicon" className="w-full h-full object-contain" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    placeholder="/api/media/... or empty for default"
                    value={settings.favicon_url || ''}
                    onChange={(e) => setSettings({ ...settings, favicon_url: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B192C] text-white rounded cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingBrandImg === 'favicon' ? 'Uploading...' : 'Upload Favicon PNG'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        setUploadingBrandImg('favicon');
                        try {
                          const asset = await uploadImageAsset(f, 'logo', '50% 50%');
                          setSettings((prev) => ({ ...prev, favicon_url: asset.url }));
                          notify('Favicon uploaded');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Upload failed');
                        } finally {
                          setUploadingBrandImg(null);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Primary Navy Color (Hex)</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={sanitizeHexColor(settings.brand_primary_color, '#0B192C')}
                  onChange={(e) => setSettings({ ...settings, brand_primary_color: e.target.value })}
                  className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  value={settings.brand_primary_color || '#0B192C'}
                  onChange={(e) => setSettings({ ...settings, brand_primary_color: e.target.value })}
                  className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Brand Accent Color (Hex)</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={sanitizeHexColor(settings.brand_accent_color, '#C8102E')}
                  onChange={(e) => setSettings({ ...settings, brand_accent_color: e.target.value })}
                  className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  value={settings.brand_accent_color || '#C8102E'}
                  onChange={(e) => setSettings({ ...settings, brand_accent_color: e.target.value })}
                  className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Bengali Typography Preset</label>
              <select
                value={settings.font_bn_preset || 'Hind Siliguri'}
                onChange={(e) => setSettings({ ...settings, font_bn_preset: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                <option value="Hind Siliguri">Hind Siliguri (Recommended Editorial)</option>
                <option value="Noto Sans Bengali">Noto Sans Bengali (Clean Neutral)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">English Display Font Preset</label>
              <select
                value={settings.font_en_preset || 'Plus Jakarta Sans'}
                onChange={(e) => setSettings({ ...settings, font_en_preset: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Inter">Inter / System Sans</option>
                <option value="Georgia">Editorial Serif (Georgia)</option>
              </select>
            </div>
          </div>
        </form>
      )}

      {/* 5. ABOUT US & FOUNDER PROFILE STUDIO */}
      {subTab === 'about_founder' && canEditAbout && (
        <div className="space-y-6">
          {/* Founder Profile Editor */}
          {activeFounder && (
            <form
              onSubmit={handleSaveFounder}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#C8102E]" />
                    <span>{t('প্রতিষ্ঠাতা প্রোফাইল ও ছবি ম্যানেজার (About Us → Founder Profile)', 'Founder Profile & Portrait Manager')}</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upload a real portrait, adjust crop focal position & frame style, and manage bilingual founder details.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeFounder.is_enabled}
                      onChange={(e) => setActiveFounder({ ...activeFounder, is_enabled: e.target.checked })}
                      className="accent-[#C8102E]"
                    />
                    <span>{t('পাবলিক পেজে দেখান', 'Show on About Page')}</span>
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : t('প্রতিষ্ঠাতা তথ্য সেভ করুন', 'Save Founder Profile')}</span>
                  </button>
                </div>
              </div>

              {/* Portrait Upload + Live Cropped Frame Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="lg:col-span-4 flex flex-col items-center justify-center gap-3 text-center">
                  <div className={`w-36 h-36 overflow-hidden border-2 border-[#C8102E]/40 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center ${frameClass}`}>
                    {activeFounder.image_url ? (
                      <img
                        src={activeFounder.image_url}
                        alt={activeFounder.image_alt || activeFounder.full_name}
                        className={`w-full h-full object-cover ${getCropClass(activeFounder.crop_position)}`}
                      />
                    ) : (
                      <div className="text-2xl font-extrabold text-[#0B192C] dark:text-white">
                        {activeFounder.full_name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingPortrait ? 'Uploading...' : t('নতুন ছবি আপলোড', 'Upload Portrait')}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        className="sr-only"
                        disabled={uploadingPortrait}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingPortrait(true);
                          try {
                            const asset = await uploadImageAsset(file, 'founder', activeFounder.crop_position);
                            setActiveFounder((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    image_url: asset.url,
                                    image_alt: `${prev.full_name} — ${prev.designation}`,
                                  }
                                : prev
                            );
                            notify('Founder portrait uploaded & attached. Click Save Founder Profile to publish.');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Upload failed');
                          } finally {
                            setUploadingPortrait(false);
                          }
                        }}
                      />
                    </label>
                    {activeFounder.image_url && (
                      <button
                        type="button"
                        onClick={() => setActiveFounder({ ...activeFounder, image_url: null })}
                        className="px-2.5 py-1.5 text-xs border border-rose-300 text-rose-600 rounded hover:bg-rose-50"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">JPG, PNG, WebP, GIF, AVIF · Saved in Media Library</span>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Frame Style</label>
                    <select
                      value={activeFounder.frame_style}
                      onChange={(e) =>
                        setActiveFounder({
                          ...activeFounder,
                          frame_style: e.target.value as FounderProfile['frame_style'],
                        })
                      }
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      <option value="rounded">Rounded Editorial Card</option>
                      <option value="circle">Circular Portrait</option>
                      <option value="square">Sharp Square Frame</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Portrait Focal Crop Position</label>
                    <select
                      value={activeFounder.crop_position || '50% 20%'}
                      onChange={(e) => setActiveFounder({ ...activeFounder, crop_position: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {CROP_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Pick Existing Media Asset</label>
                    <select
                      value={activeFounder.image_url || ''}
                      onChange={(e) => setActiveFounder({ ...activeFounder, image_url: e.target.value || null })}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      <option value="">-- Monogram Badge (No Photo) --</option>
                      {mediaAssets.map((a) => (
                        <option key={a.id} value={a.url}>
                          [{a.category}] {a.filename} ({a.width}x{a.height})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Image Alt Description</label>
                    <input
                      value={activeFounder.image_alt || ''}
                      onChange={(e) => setActiveFounder({ ...activeFounder, image_alt: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Display Order</label>
                    <input
                      type="number"
                      min={1}
                      value={activeFounder.display_order || 1}
                      onChange={(e) => setActiveFounder({ ...activeFounder, display_order: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>
              </div>

              {/* Bilingual Founder Bio Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Founder Full Name (English)</label>
                  <input
                    required
                    value={activeFounder.full_name}
                    onChange={(e) => setActiveFounder({ ...activeFounder, full_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">প্রতিষ্ঠাতার নাম (বাংলা)</label>
                  <input
                    required
                    value={activeFounder.full_name_bn}
                    onChange={(e) => setActiveFounder({ ...activeFounder, full_name_bn: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Title / Designation (English)</label>
                  <input
                    value={activeFounder.designation}
                    onChange={(e) => setActiveFounder({ ...activeFounder, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">পদবি (বাংলা)</label>
                  <input
                    value={activeFounder.designation_bn}
                    onChange={(e) => setActiveFounder({ ...activeFounder, designation_bn: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Short Summary Bio (English)</label>
                  <textarea
                    rows={3}
                    value={activeFounder.short_bio}
                    onChange={(e) => setActiveFounder({ ...activeFounder, short_bio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">সংক্ষিপ্ত পরিচিতি (বাংলা)</label>
                  <textarea
                    rows={3}
                    value={activeFounder.short_bio_bn}
                    onChange={(e) => setActiveFounder({ ...activeFounder, short_bio_bn: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Detailed Bio & Background (English)</label>
                  <textarea
                    rows={3}
                    value={activeFounder.detailed_bio}
                    onChange={(e) => setActiveFounder({ ...activeFounder, detailed_bio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">বিস্তারিত পরিচিতি (বাংলা)</label>
                  <textarea
                    rows={3}
                    value={activeFounder.detailed_bio_bn}
                    onChange={(e) => setActiveFounder({ ...activeFounder, detailed_bio_bn: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vision Statement (English)</label>
                  <input
                    value={activeFounder.vision}
                    onChange={(e) => setActiveFounder({ ...activeFounder, vision: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ভিশন বার্তা (বাংলা)</label>
                  <input
                    value={activeFounder.vision_bn}
                    onChange={(e) => setActiveFounder({ ...activeFounder, vision_bn: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">LinkedIn URL</label>
                  <input
                    value={activeFounder.social_links?.linkedin || ''}
                    onChange={(e) =>
                      setActiveFounder({
                        ...activeFounder,
                        social_links: { ...activeFounder.social_links, linkedin: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Website / Portfolio URL</label>
                  <input
                    value={activeFounder.social_links?.website || ''}
                    onChange={(e) =>
                      setActiveFounder({
                        ...activeFounder,
                        social_links: { ...activeFounder.social_links, website: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
              </div>
            </form>
          )}

          {/* About Page Editable Sections */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
            <h2 className="text-sm font-bold">{t('আমাদের সম্পর্কে পাতার সেকশনসমূহ', 'About Page Editable Sections')}</h2>
            <div className="space-y-4">
              {aboutSections.map((sec) => (
                <div key={sec.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#C8102E] uppercase">{sec.section_key}</span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={sec.is_visible}
                          onChange={(e) =>
                            setAboutSections((prev) =>
                              prev.map((x) => (x.id === sec.id ? { ...x, is_visible: e.target.checked } : x))
                            )
                          }
                        />
                        <span>Visible</span>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/about/sections/${sec.id}`, {
                            method: 'PUT',
                            headers: authHeaders(),
                            body: JSON.stringify(sec),
                          });
                          if (res.ok) {
                            notify(`Section "${sec.section_key}" saved`);
                            onPublicDataChanged();
                          }
                        }}
                        className="px-3 py-1.5 bg-[#0B192C] hover:bg-[#C8102E] text-white font-semibold rounded"
                      >
                        Save Section
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      placeholder="Title (BN)"
                      value={sec.title_bn}
                      onChange={(e) =>
                        setAboutSections((prev) =>
                          prev.map((x) => (x.id === sec.id ? { ...x, title_bn: e.target.value } : x))
                        )
                      }
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      placeholder="Title (EN)"
                      value={sec.title_en}
                      onChange={(e) =>
                        setAboutSections((prev) =>
                          prev.map((x) => (x.id === sec.id ? { ...x, title_en: e.target.value } : x))
                        )
                      }
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <textarea
                      rows={2}
                      placeholder="Body (BN)"
                      value={sec.body_bn}
                      onChange={(e) =>
                        setAboutSections((prev) =>
                          prev.map((x) => (x.id === sec.id ? { ...x, body_bn: e.target.value } : x))
                        )
                      }
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <textarea
                      rows={2}
                      placeholder="Body (EN)"
                      value={sec.body_en}
                      onChange={(e) =>
                        setAboutSections((prev) =>
                          prev.map((x) => (x.id === sec.id ? { ...x, body_en: e.target.value } : x))
                        )
                      }
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Section */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/about/sections', {
                  method: 'POST',
                  headers: authHeaders(),
                  body: JSON.stringify(newSection),
                });
                if (res.ok) {
                  notify('Custom About section added');
                  setNewSection({ title_bn: '', title_en: '', body_bn: '', body_en: '' });
                  onPublicDataChanged();
                  await loadAll();
                }
              }}
              className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 space-y-3 text-xs"
            >
              <div className="font-bold flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#C8102E]" />
                <span>Add Custom Section to About Page</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Title (BN)"
                  value={newSection.title_bn}
                  onChange={(e) => setNewSection({ ...newSection, title_bn: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  placeholder="Title (EN)"
                  value={newSection.title_en}
                  onChange={(e) => setNewSection({ ...newSection, title_en: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
                <textarea
                  required
                  rows={2}
                  placeholder="Content (BN)"
                  value={newSection.body_bn}
                  onChange={(e) => setNewSection({ ...newSection, body_bn: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
                <textarea
                  rows={2}
                  placeholder="Content (EN)"
                  value={newSection.body_en}
                  onChange={(e) => setNewSection({ ...newSection, body_en: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <button type="submit" className="px-4 py-2 bg-[#0B192C] text-white font-semibold rounded">
                Add About Section
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 6. MAINTENANCE MODE */}
      {subTab === 'maintenance' && canEditSettings && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>{t('মেইনটেন্যান্স মোড ও পাবলিক নোটিশ', 'Public Maintenance Mode Control')}</span>
              </h2>
              <p className="text-xs text-slate-500">
                When enabled, public routes display a maintenance notice while /admin and /admin/login remain accessible.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded text-xs font-bold ${
                settings.maintenance_mode === 'true'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              {settings.maintenance_mode === 'true' ? 'MAINTENANCE ON' : 'SITE LIVE'}
            </span>
          </div>

          <label className="flex items-center gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={settings.maintenance_mode === 'true'}
              onChange={(e) => setSettings({ ...settings, maintenance_mode: e.target.checked ? 'true' : 'false' })}
              className="accent-[#C8102E] w-4 h-4"
            />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">Enable Maintenance Mode on Public Portal</div>
              <div className="text-slate-500">Readers will see the scheduled maintenance notice until switched back off.</div>
            </div>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Maintenance Message (Bengali)</label>
              <textarea
                rows={3}
                value={settings.maintenance_message_bn || ''}
                onChange={(e) => setSettings({ ...settings, maintenance_message_bn: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Maintenance Message (English)</label>
              <textarea
                rows={3}
                value={settings.maintenance_message_en || ''}
                onChange={(e) => setSettings({ ...settings, maintenance_message_en: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void saveSettingKeys(
                {
                  maintenance_mode: settings.maintenance_mode === 'true' ? 'true' : 'false',
                  maintenance_message_bn: settings.maintenance_message_bn || '',
                  maintenance_message_en: settings.maintenance_message_en || '',
                },
                settings.maintenance_mode === 'true'
                  ? 'Maintenance Mode enabled on public portal'
                  : 'Public portal restored to Live Mode'
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Save Maintenance Configuration</span>
          </button>
        </div>
      )}
    </div>
  );
};
