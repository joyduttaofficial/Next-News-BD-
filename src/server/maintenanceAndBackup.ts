import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { computeSystemHealthStatus } from '../shared/platformHelpers';
import { DB_PATH, db } from './db';
import { getWorkerStatusSnapshot } from './rssCollector';

// Keep backups next to the database so they survive redeploys (see db.ts).
export const BACKUP_DIR = path.resolve(path.dirname(DB_PATH), 'backups');
fs.mkdirSync(BACKUP_DIR, { recursive: true });

export const AD_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'ad-uploads');
fs.mkdirSync(AD_UPLOAD_DIR, { recursive: true });

export interface BackupRecord {
  id: string;
  filename: string;
  byte_size: number;
  integrity_status: string;
  articles_count: number;
  publishers_count: number;
  created_by: string | null;
  created_at: string;
}

export function resolveBackupFilePath(filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(BACKUP_DIR, safeName);
  if (!resolved.startsWith(BACKUP_DIR + path.sep)) {
    throw new Error('Invalid backup path');
  }
  return resolved;
}

export function verifySqliteFileIntegrity(filePath: string): {
  ok: boolean;
  integrityStatus: string;
  articlesCount: number;
  publishersCount: number;
} {
  let tmpDb: Database.Database | null = null;
  try {
    tmpDb = new Database(filePath, { readonly: true });
    const integrityRow = tmpDb.prepare('PRAGMA integrity_check').get() as Record<string, string> | undefined;
    const integrityVal = integrityRow ? Object.values(integrityRow)[0] : 'failed';
    const articlesCount = (tmpDb.prepare('SELECT COUNT(*) as cnt FROM articles').get() as { cnt: number }).cnt;
    const publishersCount = (tmpDb.prepare('SELECT COUNT(*) as cnt FROM publishers').get() as { cnt: number }).cnt;
    const ok = integrityVal.toLowerCase() === 'ok';
    return {
      ok,
      integrityStatus: ok ? 'verified_ok' : `integrity_error:${integrityVal}`,
      articlesCount,
      publishersCount,
    };
  } catch (err) {
    return {
      ok: false,
      integrityStatus: err instanceof Error ? `error:${err.message}` : 'verification_failed',
      articlesCount: 0,
      publishersCount: 0,
    };
  } finally {
    try {
      tmpDb?.close();
    } catch {
      // ignore
    }
  }
}

export async function createVerifiedBackup(createdByEmail: string, retentionKeep = 10): Promise<BackupRecord> {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const id = `bkp_${crypto.randomBytes(5).toString('hex')}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `nextnewsbd-backup-${stamp}-${id.slice(-4)}.db`;
  const targetPath = resolveBackupFilePath(filename);

  await db.backup(targetPath);

  const stat = fs.statSync(targetPath);
  const verification = verifySqliteFileIntegrity(targetPath);
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO backups_log (id, filename, byte_size, integrity_status, articles_count, publishers_count, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    filename,
    stat.size,
    verification.integrityStatus,
    verification.articlesCount,
    verification.publishersCount,
    createdByEmail,
    nowIso
  );

  // Enforce retention policy
  const allRows = db.prepare('SELECT id, filename FROM backups_log ORDER BY created_at DESC').all() as Array<{
    id: string;
    filename: string;
  }>;
  if (allRows.length > retentionKeep) {
    for (const old of allRows.slice(retentionKeep)) {
      try {
        const oldPath = resolveBackupFilePath(old.filename);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore missing file
      }
      db.prepare('DELETE FROM backups_log WHERE id = ?').run(old.id);
    }
  }

  return {
    id,
    filename,
    byte_size: stat.size,
    integrity_status: verification.integrityStatus,
    articles_count: verification.articlesCount,
    publishers_count: verification.publishersCount,
    created_by: createdByEmail,
    created_at: nowIso,
  };
}

function isDirWritable(dirPath: string): boolean {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.resolve(dirPath, `.write-probe-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

export function getRealSystemHealth(recent5xxCount: number, isHttpsRequest: boolean) {
  const dbPath = DB_PATH;
  let dbOk = false;
  let dbLatencyMs = 0;
  let dbSizeBytes = 0;

  try {
    const start = performance.now();
    const row = db.prepare('SELECT 1 as ok').get() as { ok: number };
    dbLatencyMs = Math.max(0, Math.round((performance.now() - start) * 100) / 100);
    dbOk = row?.ok === 1;
    if (fs.existsSync(dbPath)) {
      dbSizeBytes = fs.statSync(dbPath).size;
    }
  } catch {
    dbOk = false;
  }

  const backupDirWritable = isDirWritable(BACKUP_DIR);
  const uploadDirWritable = isDirWritable(AD_UPLOAD_DIR);
  const storageWritable = backupDirWritable && uploadDirWritable;

  const pubCounts = db
    .prepare(
      `SELECT COUNT(*) as totalActive,
              SUM(CASE WHEN connection_health != 'healthy' THEN 1 ELSE 0 END) as failedCount
       FROM publishers WHERE is_active = 1`
    )
    .get() as { totalActive: number; failedCount: number };

  const imageStats = db
    .prepare(
      `SELECT COUNT(*) as totalPublished,
              SUM(CASE WHEN image_broken = 1 THEN 1 ELSE 0 END) as brokenImages
       FROM articles WHERE status = 'published'`
    )
    .get() as { totalPublished: number; brokenImages: number };

  const worker = getWorkerStatusSnapshot();
  const heartbeatAgeMs = worker.lastHeartbeatAt ? Date.now() - new Date(worker.lastHeartbeatAt).getTime() : null;
  // Consider stale if worker started >3 minutes ago without heartbeat update
  const rssWorkerStale = worker.startedAt
    ? Date.now() - new Date(worker.startedAt).getTime() > 3 * 60 * 1000 &&
      (heartbeatAgeMs === null || heartbeatAgeMs > 3 * 60 * 1000)
    : false;

  const mediaDbCount = (db.prepare('SELECT COUNT(*) as cnt FROM media_assets').get() as { cnt: number }).cnt;
  const recentJobHistory = db.prepare('SELECT * FROM rss_job_history ORDER BY created_at DESC LIMIT 10').all();
  const recentSystemErrors = db
    .prepare("SELECT * FROM system_logs WHERE level = 'error' ORDER BY created_at DESC LIMIT 15")
    .all();

  const overall = computeSystemHealthStatus({
    dbOk,
    dbLatencyMs,
    storageWritable,
    activePublishers: pubCounts.totalActive || 0,
    failedPublishers: pubCounts.failedCount || 0,
    recent5xxCount,
    rssWorkerStale,
  });

  const brokenImagePct =
    imageStats.totalPublished > 0
      ? Number(((Number(imageStats.brokenImages || 0) / imageStats.totalPublished) * 100).toFixed(2))
      : 0;

  return {
    overallStatus: overall.status,
    warnings: overall.warnings,
    checkedAt: new Date().toISOString(),
    checks: {
      database: {
        ok: dbOk,
        latencyMs: dbLatencyMs,
        sizeBytes: dbSizeBytes,
      },
      storage: {
        backupDirWritable,
        uploadDirWritable,
        mediaAssetsStored: mediaDbCount,
      },
      rssWorker: {
        running: worker.isBulkCollecting,
        startedAt: worker.startedAt,
        lastHeartbeatAt: worker.lastHeartbeatAt,
        lastBulkSyncAt: worker.lastBulkSyncAt,
        stale: rssWorkerStale,
      },
      feeds: {
        activePublishers: pubCounts.totalActive || 0,
        failedOrDegradedPublishers: pubCounts.failedCount || 0,
      },
      images: {
        totalPublished: imageStats.totalPublished || 0,
        brokenImages: imageStats.brokenImages || 0,
        brokenImageRatePct: brokenImagePct,
      },
      api: {
        recent5xxErrors: recent5xxCount,
        uptimeSeconds: Math.round(process.uptime()),
        httpsActive: isHttpsRequest,
      },
    },
    recentJobHistory,
    recentSystemErrors,
  };
}
