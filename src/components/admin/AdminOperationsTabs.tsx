import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FolderKanban,
  HardDrive,
  HeartPulse,
  ImagePlus,
  Inbox,
  KeyRound,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { ALL_SUBTOPICS } from '../../shared/platformHelpers';
import type { MediaAsset } from '../../types/news';

interface SharedAdminProps {
  token: string;
  isSuperAdmin: boolean;
  onPublicDataChanged: () => void;
  notify: (msg: string) => void;
}

/* ============================================================================
 * 1. DAILY OPERATIONAL REPORT PANEL
 * ========================================================================== */
export const DailyReportPanel: React.FC<SharedAdminProps> = ({ token, notify }) => {
  const { t, num, formatTime } = useLanguage();
  const [preset, setPreset] = useState<'today' | 'yesterday' | 'weekly' | 'monthly' | 'custom'>('today');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<{
    period: { preset: string; label: string; startIso: string; endIso: string };
    generatedAt: string;
    news: Record<string, number>;
    traffic: Record<string, number>;
    ads: Record<string, number>;
    operations: Record<string, number>;
    byPublisher: Array<{ id: string; name_bn: string; name: string; connection_health: string; new_articles: number; with_images: number }>;
    byCategory: Array<{ category_id: string; count: number }>;
    recentErrors: Array<{ level: string; module: string; message: string; created_at: string }>;
  } | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ preset });
      if (preset === 'custom' && fromDate && toDate) {
        qs.set('from', fromDate);
        qs.set('to', toDate);
      }
      const res = await fetch(`/api/admin/reports/daily?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setReport(await res.json());
    } finally {
      setLoading(false);
    }
  }, [preset, fromDate, toDate, token]);

  useEffect(() => {
    if (preset !== 'custom' || (fromDate && toDate)) {
      void loadReport();
    }
  }, [loadReport, preset, fromDate, toDate]);

  const downloadCsv = async () => {
    const qs = new URLSearchParams({ preset });
    if (preset === 'custom' && fromDate && toDate) {
      qs.set('from', fromDate);
      qs.set('to', toDate);
    }
    const res = await fetch(`/api/admin/reports/daily.csv?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      notify('Failed to export CSV report');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nextnewsbd-report-${preset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">{t('দৈনিক অপারেশনাল ও সংবাদ প্রতিবেদন', 'Daily Operational & News Report')}</h2>
            <p className="text-xs text-slate-500">
              {report ? `${report.period.label} · Generated ${formatTime(report.generatedAt, 'full')}` : 'Asia/Dhaka timezone metrics'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {(['today', 'yesterday', 'weekly', 'monthly', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`px-3 py-1.5 text-xs font-semibold rounded capitalize ${
                  preset === p ? 'bg-[#C8102E] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void downloadCsv()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B192C] rounded"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs print:hidden">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
            <span>to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
            <button type="button" onClick={() => void loadReport()} className="px-3 py-1.5 bg-[#0B192C] text-white rounded font-semibold">
              Apply Range
            </button>
          </div>
        )}

        {loading || !report ? (
          <div className="py-8 text-center text-xs text-slate-500">Generating real-time report...</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'New Articles', val: num(report.news.newArticles) },
                { label: 'Published', val: num(report.news.publishedInWindow) },
                { label: 'Pending Review', val: num(report.news.reviewQueueCount) },
                { label: 'Missing Image', val: num(report.news.missingImagesCount) },
                { label: 'Multi-Source Clusters', val: num(report.news.clusteredDuplicates) },
                { label: 'Unique Visitors', val: num(report.traffic.uniqueVisitors) },
                { label: 'Pageviews', val: num(report.traffic.pageviews) },
                { label: 'Outbound Clicks', val: num(report.traffic.outboundClicks) },
                { label: 'Ad Revenue (BDT)', val: num(report.ads.revenueBdt) },
                { label: 'Ad Inquiries', val: num(report.ads.newInquiries) },
                { label: 'Contact Messages', val: num(report.operations.newContacts) },
                { label: 'Failed Logins', val: num(report.operations.failedLogins) },
              ].map((card) => (
                <div key={card.label} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-[11px] text-slate-500">{card.label}</div>
                  <div className="text-lg font-bold font-mono-tabular">{card.val}</div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <h3 className="text-xs font-bold mb-2 uppercase tracking-wider text-slate-500">Publisher Output Breakdown</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5">Publisher</th>
                    <th className="p-2.5">Feed Health</th>
                    <th className="p-2.5 text-right">New Articles</th>
                    <th className="p-2.5 text-right">With Original Images</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.byPublisher.slice(0, 25).map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-semibold">{p.name_bn} ({p.name})</td>
                      <td className="p-2.5">{p.connection_health}</td>
                      <td className="p-2.5 text-right font-mono-tabular">{num(p.new_articles)}</td>
                      <td className="p-2.5 text-right font-mono-tabular">{num(p.with_images || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. REAL SYSTEM HEALTH MONITOR
 * ========================================================================== */
export const SystemHealthPanel: React.FC<SharedAdminProps> = ({ token }) => {
  const { t, formatTime } = useLanguage();
  const [health, setHealth] = useState<{
    overallStatus: 'healthy' | 'degraded' | 'critical';
    warnings: string[];
    checkedAt: string;
    checks: {
      database: { ok: boolean; latencyMs: number; sizeBytes: number };
      storage: { backupDirWritable: boolean; uploadDirWritable: boolean; mediaAssetsStored: number };
      rssWorker: {
        running: boolean;
        startedAt: string | null;
        lastHeartbeatAt: string | null;
        lastBulkSyncAt: string | null;
        stale: boolean;
      };
      feeds: { activePublishers: number; failedOrDegradedPublishers: number };
      images: { totalPublished: number; brokenImages: number; brokenImageRatePct: number };
      api: { recent5xxErrors: number; uptimeSeconds: number; httpsActive: boolean };
    };
    recentJobHistory: Array<{
      id: number;
      trigger_type: string;
      publishers_checked: number;
      items_inserted: number;
      errors_count: number;
      duration_ms: number;
      summary: string | null;
      created_at: string;
    }>;
    recentSystemErrors: Array<{
      id: number;
      level: string;
      module: string;
      message: string;
      created_at: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/health', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErrorMsg(j.error || `Health probe failed (${res.status})`);
        return;
      }
      setHealth(await res.json());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach health probe endpoint');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  if (loading) {
    return <div className="p-6 text-xs text-slate-500">Checking live database, storage, and worker diagnostics...</div>;
  }

  if (errorMsg || !health || !health.checks) {
    return (
      <div className="p-6 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-lg text-xs space-y-3">
        <div className="font-bold text-rose-600">{errorMsg || 'Health check response unavailable.'}</div>
        <button
          type="button"
          onClick={() => void loadHealth()}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0B192C] text-white rounded"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Health Check</span>
        </button>
      </div>
    );
  }

  const badgeClass =
    health.overallStatus === 'healthy'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
      : health.overallStatus === 'degraded'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';

  const { database, storage, rssWorker, feeds, images, api } = health.checks;
  const warnings = Array.isArray(health.warnings) ? health.warnings : [];
  const recentJobs = Array.isArray(health.recentJobHistory) ? health.recentJobHistory : [];

  return (
    <div className="space-y-5">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HeartPulse className="w-5 h-5 text-[#C8102E]" />
            <div>
              <h2 className="text-base font-bold">{t('রিয়েল-টাইম সিস্টেম হেলথ মনিটর', 'Real-Time System Health Monitor')}</h2>
              <p className="text-xs text-slate-500">
                {t('লাইভ সার্ভার ডায়াগনস্টিকস ও ডাটাবেজ অবস্থা', 'Live runtime probes')} · {t('যাচাই', 'Checked')} {formatTime(health.checkedAt, 'full')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded text-xs font-bold uppercase ${badgeClass}`}>{health.overallStatus}</span>
            <button
              type="button"
              onClick={() => void loadHealth()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0B192C] text-white rounded"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-check</span>
            </button>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-bold">Active Warnings:</div>
            <ul className="list-disc list-inside">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Database className="w-4 h-4 text-[#C8102E]" />
              <span>Database & Integrity</span>
            </div>
            <div>Status: <strong>{database.ok ? 'Connected' : 'Error'}</strong></div>
            <div>Latency: <strong className="font-mono-tabular">{database.latencyMs} ms</strong></div>
            <div>Size: <strong className="font-mono-tabular">{(database.sizeBytes / (1024 * 1024)).toFixed(2)} MB</strong></div>
            <div>Media Blobs Stored: <strong className="font-mono-tabular">{storage.mediaAssetsStored}</strong></div>
          </div>

          <div className="p-4 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#C8102E]" />
              <span>RSS Worker & Feeds</span>
            </div>
            <div>Active Feeds: <strong>{feeds.activePublishers}</strong> ({feeds.failedOrDegradedPublishers} degraded)</div>
            <div>Worker Stale: <strong>{rssWorker.stale ? 'Yes' : 'No'}</strong> ({rssWorker.running ? 'Collecting' : 'Idle'})</div>
            <div>
              Broken Image Rate: <strong className="font-mono-tabular">{images.brokenImageRatePct}%</strong> ({images.brokenImages}/{images.totalPublished})
            </div>
            <div>
              Last Sync:{' '}
              <span className="font-mono">
                {rssWorker.lastBulkSyncAt ? formatTime(rssWorker.lastBulkSyncAt, 'short') : 'Pending'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-[#C8102E]" />
              <span>Storage & Runtime</span>
            </div>
            <div>Backups Writable: <strong>{storage.backupDirWritable ? 'Yes' : 'No'}</strong></div>
            <div>Uploads Writable: <strong>{storage.uploadDirWritable ? 'Yes' : 'No'}</strong></div>
            <div>HTTP 5xx Errors: <strong className="font-mono-tabular">{api.recent5xxErrors}</strong></div>
            <div>Process Uptime: <strong className="font-mono-tabular">{api.uptimeSeconds}s</strong></div>
          </div>
        </div>
      </div>

      {recentJobs.length > 0 && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Recent RSS Collection Runs</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2">Trigger</th>
                  <th className="py-2 text-right">Checked</th>
                  <th className="py-2 text-right">Inserted</th>
                  <th className="py-2 text-right">Errors</th>
                  <th className="py-2 text-right">Duration</th>
                  <th className="py-2 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentJobs.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2 font-mono">{j.trigger_type}</td>
                    <td className="py-2 text-right font-mono-tabular">{j.publishers_checked}</td>
                    <td className="py-2 text-right font-mono-tabular text-emerald-600">{j.items_inserted}</td>
                    <td className="py-2 text-right font-mono-tabular text-rose-600">{j.errors_count}</td>
                    <td className="py-2 text-right font-mono-tabular">{j.duration_ms}ms</td>
                    <td className="py-2 text-right font-mono-tabular text-slate-500">{formatTime(j.created_at, 'short')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. VERIFIED SQLITE BACKUP & RECOVERY CONSOLE
 * ========================================================================== */
export const BackupConsolePanel: React.FC<SharedAdminProps> = ({ token, notify }) => {
  const { t, formatTime } = useLanguage();
  const [backups, setBackups] = useState<
    Array<{
      id: string;
      filename: string;
      byte_size: number;
      integrity_status: string;
      articles_count: number;
      publishers_count: number;
      created_by: string | null;
      created_at: string;
      existsOnDisk: boolean;
    }>
  >([]);
  const [busy, setBusy] = useState(false);

  const loadBackups = useCallback(async () => {
    const res = await fetch('/api/admin/backups', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setBackups((await res.json()).backups || []);
  }, [token]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ retentionKeep: 10 }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Backup failed');
      notify(`Verified backup created: ${j.backup.filename} (${j.backup.integrity_status})`);
      await loadBackups();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (id: string, filename: string) => {
    const res = await fetch(`/api/admin/backups/${id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      notify('Backup download failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t('ডাটাবেজ ব্যাকআপ ও অখণ্ডতা যাচাই', 'Database Backup & Integrity Verification')}</h2>
          <p className="text-xs text-slate-500">
            {t('SQLite স্ন্যাপশট তৈরি করে এবং PRAGMA integrity_check চালায়।', 'Creates consistent SQLite snapshots via native backup API and runs PRAGMA integrity_check.')}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateBackup()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded disabled:opacity-60"
        >
          <Database className="w-3.5 h-3.5" />
          <span>{busy ? t('তৈরি হচ্ছে...', 'Creating Snapshot...') : t('নতুন ব্যাকআপ তৈরি করুন', 'Create Verified Backup')}</span>
        </button>
      </div>

      {backups.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">{t('এখনো কোনো ব্যাকআপ তৈরি করা হয়নি।', 'No backups created yet. Click "Create Verified Backup" above.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Snapshot Filename & Author</th>
                <th className="p-3">Size / Counts</th>
                <th className="p-3">Integrity</th>
                <th className="p-3">Created At</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {backups.map((b) => {
                const isOk = b.integrity_status === 'verified_ok' || b.integrity_status === 'ok';
                return (
                <tr key={b.id}>
                  <td className="p-3">
                    <div className="font-mono font-semibold">{b.filename}</div>
                    <div className="text-[11px] font-mono text-slate-500">{b.id} · {b.created_by || 'super_admin'}</div>
                  </td>
                  <td className="p-3 font-mono-tabular">
                    <div>{(b.byte_size / (1024 * 1024)).toFixed(2)} MB</div>
                    <div className="text-[11px] text-slate-500">{b.articles_count} articles · {b.publishers_count} pubs</div>
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        isOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {b.integrity_status}
                    </span>
                  </td>
                  <td className="p-3 font-mono-tabular">{formatTime(b.created_at, 'short')}</td>
                  <td className="p-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/backups/${b.id}/verify`, {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}` },
                        });
                        const j = await res.json();
                        notify(res.ok ? `Integrity check: ${j.integrityStatus}` : j.error || 'Verify failed');
                        await loadBackups();
                      }}
                      className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      Re-verify
                    </button>
                    <button
                      type="button"
                      disabled={!b.existsOnDisk}
                      onClick={() => void handleDownload(b.id, b.filename)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B192C] text-white rounded disabled:opacity-40"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. CENTRALIZED MEDIA LIBRARY
 * ========================================================================== */
export const MediaLibraryPanel: React.FC<SharedAdminProps> = ({ token, notify }) => {
  const { t } = useLanguage();
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [filterCat, setFilterCat] = useState('');
  const [uploadCat, setUploadCat] = useState('general');
  const [altText, setAltText] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadMedia = useCallback(async () => {
    const qs = filterCat ? `?category=${encodeURIComponent(filterCat)}` : '';
    const res = await fetch(`/api/admin/media${qs}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setAssets((await res.json()).assets || []);
  }, [filterCat, token]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  return (
    <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-[#C8102E]" />
            <span>{t('কেন্দ্রীয় মিডিয়া লাইব্রেরি', 'Centralized Media Library (SQLite Persistent Storage)')}</span>
          </h2>
          <p className="text-xs text-slate-500">
            {t('প্রতিষ্ঠাতার ছবি, সাইট লোগো, প্রকাশক মার্ক এবং বিজ্ঞাপনের ছবি আপলোড ও ব্যবস্থাপনা।', 'Upload & reuse verified founder portraits, site logos, publisher marks, and ad creatives.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
          >
            <option value="">All Categories</option>
            <option value="founder">Founder Portraits</option>
            <option value="logo">Site Logos & Favicons</option>
            <option value="publisher_logo">Publisher Logos</option>
            <option value="ad_creative">Ad Creatives</option>
            <option value="general">General</option>
          </select>
        </div>
      </div>

      {/* Upload Box */}
      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
        <div>
          <label className="block font-semibold mb-1">Asset Category</label>
          <select
            value={uploadCat}
            onChange={(e) => setUploadCat(e.target.value)}
            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
          >
            <option value="founder">Founder Portrait</option>
            <option value="logo">Brand Logo / Favicon</option>
            <option value="publisher_logo">Publisher Logo</option>
            <option value="ad_creative">Ad Creative</option>
            <option value="general">General Asset</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Alt Text / Caption</label>
          <input
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Descriptive alt text"
            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
          />
        </div>
        <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'Uploading...' : 'Upload Image Asset'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            className="sr-only"
            disabled={uploading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setUploading(true);
              try {
                const dataUrl = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result || ''));
                  reader.onerror = () => reject(new Error('Failed to read file'));
                  reader.readAsDataURL(file);
                });
                const dims = await new Promise<{ width: number; height: number }>((resolve) => {
                  const img = new Image();
                  img.onload = () => resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0 });
                  img.onerror = () => resolve({ width: 0, height: 0 });
                  img.src = dataUrl;
                });
                const res = await fetch('/api/admin/media', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({
                    filename: file.name,
                    mimeType: file.type || 'image/png',
                    dataBase64: dataUrl,
                    width: dims.width,
                    height: dims.height,
                    category: uploadCat,
                    alt_text: altText || file.name,
                  }),
                });
                const j = await res.json();
                if (!res.ok) throw new Error(j.error || 'Upload failed');
                setAltText('');
                notify(`Uploaded ${j.filename} -> ${j.url}`);
                await loadMedia();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Upload error');
              } finally {
                setUploading(false);
              }
            }}
          />
        </label>
      </div>

      {assets.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">No media assets uploaded yet.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {assets.map((a) => (
            <div key={a.id} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col">
              <img src={a.url} alt={a.alt_text || a.filename} className="w-full h-28 object-cover bg-white dark:bg-slate-900" />
              <div className="p-2.5 text-[11px] space-y-1 flex-1 flex flex-col justify-between">
                <div>
                  <div className="font-semibold truncate">{a.filename}</div>
                  <div className="text-slate-500 font-mono">{a.category} · {Math.round(a.byte_size / 1024)} KB</div>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(a.url).catch(() => {});
                      notify(`Copied URL: ${a.url}`);
                    }}
                    className="text-[#C8102E] font-semibold hover:underline"
                  >
                    Copy URL
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${a.filename}`}
                    onClick={async () => {
                      await fetch(`/api/admin/media/${a.id}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      notify('Asset deleted');
                      await loadMedia();
                    }}
                    className="text-rose-600 p-0.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 5. CATEGORIES & TECH/EDUCATION SUBTOPICS MANAGER
 * ========================================================================== */
export const CategoriesPanel: React.FC<SharedAdminProps> = ({ token, onPublicDataChanged, notify }) => {
  const [cats, setCats] = useState<
    Array<{
      id: string;
      slug: string;
      name_bn: string;
      name_en: string;
      show_in_top_nav: boolean;
      is_visible: boolean;
      display_order: number;
      article_count: number;
    }>
  >([]);
  const [newCat, setNewCat] = useState({ name_bn: '', name_en: '', slug: '', show_in_top_nav: false, display_order: 15 });

  const loadCats = useCallback(async () => {
    const res = await fetch('/api/admin/categories', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setCats((await res.json()).categories || []);
  }, [token]);

  useEffect(() => {
    void loadCats();
  }, [loadCats]);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch('/api/admin/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(newCat),
          });
          const j = await res.json();
          if (res.ok) {
            notify('Category created');
            setNewCat({ name_bn: '', name_en: '', slug: '', show_in_top_nav: false, display_order: 15 });
            onPublicDataChanged();
            await loadCats();
          } else {
            notify(j.error || 'Failed to create category');
          }
        }}
        className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3 text-xs"
      >
        <h2 className="text-sm font-bold flex items-center gap-2">
          <FolderKanban className="w-4 h-4 text-[#C8102E]" />
          <span>Create News Category</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            required
            placeholder="Name (Bengali)"
            value={newCat.name_bn}
            onChange={(e) => setNewCat({ ...newCat, name_bn: e.target.value })}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
          />
          <input
            required
            placeholder="Name (English)"
            value={newCat.name_en}
            onChange={(e) => setNewCat({ ...newCat, name_en: e.target.value })}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
          />
          <input
            placeholder="URL slug (auto if blank)"
            value={newCat.slug}
            onChange={(e) => setNewCat({ ...newCat, slug: e.target.value })}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
          />
          <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 bg-[#C8102E] text-white font-semibold rounded">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Category (BN / EN)</th>
              <th className="p-3">Slug</th>
              <th className="p-3 text-right">Published Articles</th>
              <th className="p-3 text-center">Top Nav</th>
              <th className="p-3 text-right">Visible</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {cats.map((c) => (
              <tr key={c.id}>
                <td className="p-3 font-mono-tabular">#{c.display_order}</td>
                <td className="p-3 font-semibold">{c.name_bn} ({c.name_en})</td>
                <td className="p-3 font-mono text-slate-500">{c.slug}</td>
                <td className="p-3 text-right font-mono-tabular">{c.article_count}</td>
                <td className="p-3 text-center">
                  <input
                    type="checkbox"
                    checked={c.show_in_top_nav}
                    onChange={async (e) => {
                      await fetch(`/api/admin/categories/${c.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                        body: JSON.stringify({ show_in_top_nav: e.target.checked }),
                      });
                      onPublicDataChanged();
                      await loadCats();
                    }}
                  />
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/categories/${c.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                        body: JSON.stringify({ is_visible: !c.is_visible }),
                      });
                      onPublicDataChanged();
                      await loadCats();
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${c.is_visible ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-800'}`}
                  >
                    {c.is_visible ? 'Visible' : 'Hidden'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Technology & Education Sub-Verticals Reference */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <h3 className="text-sm font-bold">Active Technology & Education Sub-Vertical Tags (Auto-Classified from Live RSS)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {ALL_SUBTOPICS.map((st) => (
            <div key={st.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
              <div>
                <div className="font-semibold">{st.nameEn}</div>
                <div className="text-[11px] text-slate-500">{st.nameBn}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px]">{st.categoryId}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. SECURITY CENTER (SESSIONS, 2FA TOTP, POLICY, LOGIN ATTEMPTS)
 * ========================================================================== */
export const SecurityConsolePanel: React.FC<SharedAdminProps> = ({ token, notify }) => {
  const { t, formatTime } = useLanguage();
  const [sec, setSec] = useState<{
    sessions: Array<{ token_prefix: string; is_current: number; email: string; full_name: string; role_id: string; created_at: string; expires_at: string; user_agent: string; ip_hash: string }>;
    loginAttempts: Array<{ id: number; identifier: string; success: number; attempted_at: string }>;
    securitySettings: Record<string, string>;
  } | null>(null);

  const loadSec = useCallback(async () => {
    const res = await fetch('/api/admin/security', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setSec(await res.json());
  }, [token]);

  useEffect(() => {
    void loadSec();
  }, [loadSec]);

  if (!sec) return <div className="p-6 text-xs text-slate-500">Loading security sessions & login audit...</div>;

  return (
    <div className="space-y-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#C8102E]" />
              <span>{t('নিরাপত্তা নীতি ও সক্রিয় সেশন নিয়ন্ত্রণ', 'Security Policy & Session Management')}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {t('স্টাফ লগইন নীতি, সেশনের মেয়াদ ও সক্রিয় এডমিন টোকেন নিয়ন্ত্রণ করুন।', 'Control staff sign-in policy, session lifetimes, and revoke active admin tokens.')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <label className="flex items-center justify-between p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div>
              <div className="font-bold">Allow Role-Based Staff Sign-In</div>
              <div className="text-slate-500">When disabled, only Super Admin accounts can authenticate.</div>
            </div>
            <input
              type="checkbox"
              checked={sec.securitySettings.staff_login_enabled !== 'false'}
              onChange={async (e) => {
                await fetch('/api/admin/settings', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ settings: { staff_login_enabled: e.target.checked ? 'true' : 'false' } }),
                });
                notify('Staff sign-in policy updated');
                await loadSec();
              }}
              className="accent-[#C8102E] w-4 h-4"
            />
          </label>

          <div className="flex items-center justify-between p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div>
              <div className="font-bold">Admin Session Timeout (Hours)</div>
              <div className="text-slate-500">Applies to newly issued login tokens.</div>
            </div>
            <select
              value={sec.securitySettings.session_timeout_hours || '12'}
              onChange={async (e) => {
                await fetch('/api/admin/settings', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ settings: { session_timeout_hours: e.target.value } }),
                });
                notify('Session timeout updated');
                await loadSec();
              }}
              className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value="4">4 Hours</option>
              <option value="12">12 Hours</option>
              <option value="24">24 Hours</option>
              <option value="48">48 Hours</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active Sessions */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <h3 className="text-sm font-bold">Active Admin Sessions</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2">User / Role</th>
                <th className="py-2">IP Hash & Client</th>
                <th className="py-2">Expires</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sec.sessions.map((s) => (
                <tr key={s.token_prefix}>
                  <td className="py-2.5">
                    <div className="font-semibold">
                      {s.full_name} ({s.role_id}) {s.is_current ? <span className="text-emerald-600">[Current]</span> : null}
                    </div>
                    <div className="text-[11px] text-slate-500">{s.email}</div>
                  </td>
                  <td className="py-2.5 font-mono text-[11px] max-w-xs truncate">
                    {s.ip_hash || 'n/a'} · {s.user_agent}
                  </td>
                  <td className="py-2.5 font-mono-tabular">{formatTime(s.expires_at, 'short')}</td>
                  <td className="py-2.5 text-right">
                    {!s.is_current && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/security/sessions/${s.token_prefix}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${token}` },
                          });
                          notify('Session revoked');
                          await loadSec();
                        }}
                        className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Login Attempts History */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#C8102E]" />
          <span>Recent Admin Login Attempts</span>
        </h3>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2">Identifier</th>
                <th className="py-2">Outcome</th>
                <th className="py-2 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sec.loginAttempts.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 font-mono">{a.identifier}</td>
                  <td className="py-2">
                    <span className={a.success ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                      {a.success ? 'Success' : 'Failed'}
                    </span>
                  </td>
                  <td className="py-2 text-right font-mono-tabular">{formatTime(a.attempted_at, 'full')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. CONTACT MESSAGES INBOX, INTEGRATIONS & SYSTEM LOGS
 * ========================================================================== */
export const ContactInboxPanel: React.FC<SharedAdminProps> = ({ token, isSuperAdmin, notify }) => {
  const { t, num, formatTime } = useLanguage();
  const [messages, setMessages] = useState<
    Array<{ id: string; name: string; email: string; subject: string; message: string; status: string; created_at: string }>
  >([]);

  const loadMsgs = useCallback(async () => {
    const res = await fetch('/api/admin/contacts', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setMessages((await res.json()).messages || []);
  }, [token]);

  useEffect(() => {
    void loadMsgs();
  }, [loadMsgs]);

  return (
    <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
      <h2 className="text-base font-bold flex items-center gap-2">
        <Inbox className="w-4 h-4 text-[#C8102E]" />
        <span>{t('পাবলিক যোগাযোগ ইনবক্স', 'Public Contact Inbox')} ({num(messages.length)})</span>
      </h2>
      {messages.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">
          {t('এখনো কোনো যোগাযোগ বার্তা পাওয়া যায়নি।', 'No public contact messages received yet.')}
        </p>
      ) : (
        <div className="space-y-3 text-xs">
          {messages.map((m) => (
            <div key={m.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  {m.subject} · <span className="font-normal text-slate-500">{m.name} ({m.email})</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{m.message}</p>
                <div className="text-[11px] font-mono text-slate-500">Status: {m.status} · {formatTime(m.created_at, 'full')}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={m.status}
                  onChange={async (e) => {
                    await fetch(`/api/admin/contacts/${m.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    notify('Message status updated');
                    await loadMsgs();
                  }}
                  className="px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                >
                  <option value="unread">Unread</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                  <option value="archived">Archived</option>
                </select>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/contacts/${m.id}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      notify('Message deleted');
                      await loadMsgs();
                    }}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const IntegrationsAndLogsPanel: React.FC<{ token: string }> = ({ token }) => {
  const { t, formatTime } = useLanguage();
  const [integrations, setIntegrations] = useState<
    Array<{ id: string; name: string; configured: boolean; envVar: string; scope: string }>
  >([]);
  const [logs, setLogs] = useState<{
    systemLogs: Array<{ id: number; level: string; module: string; message: string; created_at: string }>;
    auditLogs: Array<{ id: number; user_email: string; action: string; target_type: string; details: string; created_at: string }>;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/integrations', { headers: { Authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/admin/system-logs', { headers: { Authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([intRes, logRes]) => {
        if (intRes) setIntegrations(intRes.integrations || []);
        if (logRes) setLogs(logRes);
      })
      .catch(() => {});
  }, [token]);

  return (
    <div className="space-y-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#C8102E]" />
          <span>{t('এপিআই ও এনভায়রনমেন্ট ইন্টিগ্রেশন অবস্থা', 'API & Environment Integrations Status (Secrets Masked)')}</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {integrations.map((item) => (
            <div key={item.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start justify-between gap-3">
              <div>
                <div className="font-bold">{item.name}</div>
                <div className="text-slate-500 mt-0.5">{item.scope}</div>
                <div className="font-mono text-[11px] text-slate-400 mt-1">Env Key: {item.envVar}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-semibold shrink-0 inline-flex items-center gap-1 ${
                  item.configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {item.configured ? <CheckCircle2 className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                <span>{item.configured ? 'Configured' : 'Not Set'}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {logs && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <h3 className="text-sm font-bold">Administrative Audit Trail</h3>
            <div className="space-y-1.5 text-xs max-h-80 overflow-y-auto">
              {logs.auditLogs.map((l) => (
                <div key={l.id} className="py-1.5 border-b border-slate-100 dark:border-slate-800 flex justify-between gap-2">
                  <div>
                    <span className="font-semibold">{l.user_email || 'system'}</span> · <span className="font-mono">{l.action}</span>
                    {l.details && <div className="text-[11px] text-slate-500">{l.details}</div>}
                  </div>
                  <span className="font-mono-tabular text-slate-400 shrink-0">{formatTime(l.created_at, 'short')}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <h3 className="text-sm font-bold">System & Worker Logs</h3>
            <div className="space-y-1.5 text-xs max-h-80 overflow-y-auto">
              {logs.systemLogs.length === 0 ? (
                <p className="text-slate-500">No system warnings or errors recorded.</p>
              ) : (
                logs.systemLogs.map((l) => (
                  <div key={l.id} className="py-1.5 border-b border-slate-100 dark:border-slate-800 flex justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#C8102E]">[{l.level}]</span>{' '}
                      <span className="font-semibold">{l.module}</span>: {l.message}
                    </div>
                    <span className="font-mono-tabular text-slate-400 shrink-0">{formatTime(l.created_at, 'short')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
