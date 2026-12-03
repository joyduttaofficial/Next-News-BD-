import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Languages, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { AdminUser } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: AdminUser) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onAuthenticated }) => {
  const { lang, setLang, t } = useLanguage();
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [requires2FA, setRequires2FA] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = t('সুপার এডমিন লগইন | NEXT NEWS BD', 'Super Admin Login | NEXT NEWS BD');
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((j) => {
        setNeedsSetup(Boolean(j.needsSetup));
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = needsSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const body = needsSetup
        ? { fullName, email, password }
        : { email, password, twoFactorCode: requires2FA ? twoFactorCode : undefined };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || t('লগইন সফল হয়নি', 'Authentication failed'));
      }

      if (json.requires2FA) {
        setRequires2FA(true);
        setSubmitting(false);
        return;
      }

      onAuthenticated(json.token, json.user);
      navigateTo('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('লগইনে সমস্যা হয়েছে', 'Login error'));
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#070E1A] flex items-center justify-center text-slate-300">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#070E1A] via-[#0B192C] to-[#111827] text-slate-100 flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      {/* Subtle ambient editorial grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(200,16,46,0.28), transparent 45%), radial-gradient(circle at 80% 80%, rgba(56,189,248,0.16), transparent 45%)',
        }}
      />

      {/* Top right language converter on Login Page */}
      <div className="w-full max-w-md flex items-center justify-between mb-4 relative z-10">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t('নিউজ পোর্টালে ফিরে যান', 'Back to News Portal')}</span>
        </button>

        <div className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900/90 p-0.5">
          <Languages className="w-3.5 h-3.5 text-slate-400 mx-1.5" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`px-2 py-1 text-xs font-semibold rounded transition-colors ${
              lang === 'bn' ? 'bg-[#C8102E] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2 py-1 text-xs font-semibold rounded transition-colors ${
              lang === 'en' ? 'bg-[#C8102E] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Main Super Admin Login Card */}
      <div className="w-full max-w-md bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-2xl shadow-2xl overflow-hidden relative z-10">
        {/* Top Crimson & Navy Masthead Crest with Bespoke NEXT NEWS BD Emblem */}
        <div className="bg-gradient-to-r from-[#0B192C] via-[#13294B] to-[#0B192C] px-8 pt-8 pb-6 border-b border-slate-800 text-center">
          <div className="inline-flex items-center justify-center mb-4">
            <div className="relative p-1 rounded-2xl bg-gradient-to-br from-[#C8102E] via-rose-500 to-amber-500 shadow-lg shadow-[#C8102E]/20">
              <div className="bg-[#0B192C] rounded-[13px] p-3 flex items-center justify-center">
                <svg
                  width="54"
                  height="54"
                  viewBox="0 0 80 80"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="NEXT NEWS BD Crest Logo"
                >
                  <rect width="80" height="80" rx="14" fill="#0B192C" />
                  <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
                  <path
                    d="M20 56V24H28.5L44.5 43.5V24H53V56H44.5L28.5 36.5V56H20Z"
                    fill="#FFFFFF"
                  />
                  <rect x="55" y="24" width="7" height="13" rx="1.5" fill="#C8102E" />
                  <circle cx="58.5" cy="48" r="4" fill="#10B981" />
                </svg>
              </div>
            </div>
          </div>

          <div className="font-display text-2xl font-extrabold tracking-tight text-white">
            NEXT NEWS <span className="text-[#C8102E]">BD</span>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {t(
              'ন্যাশনাল নিউজ এগ্রিগেশন ও ইন্টেলিজেন্স কমান্ড সেন্টার',
              'National News Aggregation & Intelligence Command Center'
            )}
          </p>

          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#C8102E]/15 border border-[#C8102E]/40 text-xs font-semibold text-rose-200">
            <Lock className="w-3.5 h-3.5 text-[#C8102E]" aria-hidden="true" />
            <span>{t('সুপার এডমিন ও অনুমোদিত স্টাফ পোর্টাল', 'Super Admin & Role-Based Staff Access')}</span>
          </div>
        </div>

        <div className="p-8">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h1 className="text-xl font-bold text-white">
                {needsSetup
                  ? t('প্রাথমিক সুপার এডমিন সেটআপ', 'Initial Super Admin Setup')
                  : t('এডমিন কমান্ড সেন্টার সাইন ইন', 'Admin Command Center Sign In')}
              </h1>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {needsSetup
                  ? t(
                      'এখনো কোনো সুপার এডমিন অ্যাকাউন্ট তৈরি করা হয়নি। প্ল্যাটফর্ম নিয়ন্ত্রণ ও নিউজ সংগ্রহের সময়সূচি দেখতে প্রথম সুপার এডমিন অ্যাকাউন্ট তৈরি করুন।',
                      'No Super Admin account has been claimed yet. Create the initial Super Admin credentials to unlock the command console.'
                    )
                  : t(
                      'অনুমোদিত সুপার এডমিন অথবা রোল-ভিত্তিক স্টাফ ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।',
                      'Sign in with an authorized Super Admin or role-based staff account.'
                    )}
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 text-xs text-rose-200 bg-rose-950/60 border border-rose-800 rounded-md"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <div>
                <label htmlFor="admin-fullname" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {t('পূর্ণ নাম', 'Full Name')}
                </label>
                <input
                  id="admin-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('যেমন: তারিকুল ইসলাম', 'e.g. Tariqul Islam')}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {t('অফিশিয়াল এডমিন ইমেইল', 'Official Admin Email')}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@nextnewsbd.example"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {needsSetup
                  ? t('শক্তিশালী পাসওয়ার্ড তৈরি করুন (ন্যূনতম ৮ অক্ষর)', 'Create Strong Password (min 8 chars)')
                  : t('পাসওয়ার্ড', 'Password')}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
              />
            </div>

            {requires2FA && (
              <div>
                <label htmlFor="admin-2fa" className="block text-xs font-semibold text-amber-300 mb-1.5">
                  {t('টু-ফ্যাক্টর প্রমাণীকরণ কোড (TOTP)', 'Two-Factor Authenticator Code (TOTP)')}
                </label>
                <input
                  id="admin-2fa"
                  type="text"
                  inputMode="numeric"
                  required
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder={t('অথেন্টিকেটর অ্যাপ থেকে ৬ সংখ্যার কোড দিন', 'Enter 6-digit code from Authenticator app')}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-amber-600 rounded-md text-white focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#C8102E] hover:bg-rose-700 disabled:opacity-50 rounded-md transition-colors shadow-md shadow-[#C8102E]/25"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              <span>
                {needsSetup
                  ? t('সুপার এডমিন তৈরি ও ড্যাশবোর্ডে প্রবেশ করুন', 'Claim Super Admin & Enter Console')
                  : t('এডমিন ড্যাশবোর্ডে প্রবেশ করুন', 'Sign In to Admin Console')}
              </span>
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('RBAC রোল-ভিত্তিক অনুমোদন সচল', 'RBAC Role Enforcement Active')}</span>
            <span>{t('সেশন সুরক্ষিত', 'Session Protected')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
