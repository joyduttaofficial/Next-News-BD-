import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db';

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  twoFactorEnabled: boolean;
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AuthenticatedAdmin;
    }
  }
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isSetupRequired(): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) return false;
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM admin_users WHERE role_id = 'super_admin' AND is_active = 1")
    .get() as { cnt: number };
  return row.cnt === 0;
}

export function checkLoginRateLimit(identifier: string): { allowed: boolean; retryAfterSec: number } {
  const windowAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const row = db
    .prepare(
      'SELECT COUNT(*) as cnt, MAX(attempted_at) as latest FROM login_attempts WHERE identifier = ? AND success = 0 AND attempted_at > ?'
    )
    .get(identifier.toLowerCase(), windowAgo) as { cnt: number; latest: string | null };

  if (row.cnt >= 8 && row.latest) {
    const elapsed = (Date.now() - new Date(row.latest).getTime()) / 1000;
    const remaining = Math.max(1, Math.ceil(15 * 60 - elapsed));
    return { allowed: false, retryAfterSec: remaining };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginAttempt(identifier: string, success: boolean): void {
  db.prepare('INSERT INTO login_attempts (identifier, success, attempted_at) VALUES (?, ?, ?)').run(
    identifier.toLowerCase(),
    success ? 1 : 0,
    new Date().toISOString()
  );
}

export function hashClientIp(ip?: string | null): string {
  if (!ip) return 'unknown';
  return crypto.createHash('sha256').update(`nn_ip:${ip}`).digest('hex').slice(0, 16);
}

export function createAdminSession(
  userId: string,
  userAgent?: string,
  ipAddress?: string,
  ttlHours = 12
): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const safeHours = Math.min(168, Math.max(1, ttlHours || 12));
  const expiresAt = new Date(now.getTime() + safeHours * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO admin_sessions (token, user_id, expires_at, created_at, user_agent, ip_hash, revoked) VALUES (?, ?, ?, ?, ?, ?, 0)'
  ).run(token, userId, expiresAt, now.toISOString(), (userAgent || '').slice(0, 220), hashClientIp(ipAddress));
  return { token, expiresAt };
}

export function logAdminAudit(
  admin: { id?: string; email?: string } | undefined,
  action: string,
  targetType?: string,
  targetId?: string,
  details?: string
): void {
  db.prepare(
    'INSERT INTO admin_audit_logs (user_id, user_email, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    admin?.id ?? null,
    admin?.email ?? null,
    action,
    targetType ?? null,
    targetId ?? null,
    details ?? null,
    new Date().toISOString()
  );
}

export function getAdminByToken(token: string): AuthenticatedAdmin | null {
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role_id, u.custom_permissions_json, u.two_factor_enabled, u.is_active,
              r.name as role_name, r.permissions_json, s.expires_at, COALESCE(s.revoked, 0) as revoked
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.user_id
       JOIN admin_roles r ON r.id = u.role_id
       WHERE s.token = ?`
    )
    .get(token) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_id: string;
        custom_permissions_json: string;
        two_factor_enabled: number;
        is_active: number;
        role_name: string;
        permissions_json: string;
        expires_at: string;
        revoked: number;
      }
    | undefined;

  if (!row) return null;
  if (row.revoked || !row.is_active || new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    return null;
  }

  let rolePerms: string[] = [];
  let customPerms: string[] = [];
  try {
    rolePerms = JSON.parse(row.permissions_json || '[]');
    customPerms = JSON.parse(row.custom_permissions_json || '[]');
  } catch {
    rolePerms = [];
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    roleId: row.role_id,
    roleName: row.role_name,
    permissions: Array.from(new Set([...rolePerms, ...customPerms])),
    twoFactorEnabled: Boolean(row.two_factor_enabled),
  };
}

export function requireAdminAuth(requiredPermission?: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const admin = getAdminByToken(match[1].trim());
    if (!admin) {
      res.status(401).json({ error: 'Session invalid or expired' });
      return;
    }

    if (requiredPermission) {
      const hasWildcard = admin.permissions.includes('*');
      const hasExact = admin.permissions.includes(requiredPermission);
      if (!hasWildcard && !hasExact) {
        res.status(403).json({ error: `Permission denied: requires ${requiredPermission}` });
        return;
      }
    }

    req.adminUser = admin;
    next();
  };
}

export function requireSuperAdmin() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const admin = getAdminByToken(match[1].trim());
    if (!admin) {
      res.status(401).json({ error: 'Session invalid or expired' });
      return;
    }
    if (admin.roleId !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin privileges required for this action' });
      return;
    }
    req.adminUser = admin;
    next();
  };
}
