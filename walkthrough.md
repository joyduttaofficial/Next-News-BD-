# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 0

No open security vulnerabilities were found across the audited server routes, authentication middleware, media upload handlers, backup utilities, and client rendering layer (`bun audit` across 269 packages also reported 0 dependency vulnerabilities). Two recommended operational hardening steps remain for production deployment: ensure a strong custom `ADMIN_PASSCODE` and `RESEND_API_KEY` are configured in your environment secrets panel if not already customized, and enable TOTP Two-Factor Authentication on all staff accounts.

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Authentication & Session Controls | `src/server/auth.ts`, `server.ts` | Admin tokens are cryptographically random (`32` bytes), stored server-side with expiry timestamps and revocation flags, hashed passwords use per-user `scryptSync` salts with `timingSafeEqual`, and failed login attempts are rate-limited after 8 failures in 15 minutes. |
| Role-Based Access Control | `src/server/auth.ts`, `server.ts`, `src/server/adminOpsRoutes.ts` | Every `/api/admin/*` route enforces Bearer token validation plus granular permission checks (`requireAdminAuth`, `requireAnyPermission`) or strict Super Admin enforcement (`requireSuperAdmin`) on user management, settings, security, and backups. |
| Two-Factor Authentication | `src/server/totp.ts`, `server.ts` | Staff accounts with 2FA enabled require a valid time-based RFC 6238 TOTP code during login before issuing an admin session token. |
| Verified Media Uploads | `src/server/adminOpsRoutes.ts` | Media uploads allow only PNG, JPEG, WEBP, GIF, and AVIF formats up to 4 MB and inspect raw binary magic bytes (`verifyImageMagicBytes`) so spoofed payloads (such as SVG or script files renamed as PNG) are rejected. |
| Contact & Public Rate Limiting | `server.ts` | Public submission endpoints (`/api/contact`, `/api/corrections`, `/api/ads/inquiries`, `/api/ai/live-search`, `/api/analytics/collect`) enforce sliding-window per-IP request limits via `createRateLimiter`. |
| Parameterized SQLite Queries | `server.ts`, `src/server/adminOpsRoutes.ts`, `src/server/maintenanceAndBackup.ts` | All SQLite queries bind user-supplied parameters with `?` placeholders via `better-sqlite3`, and backup file downloads normalize and confine paths inside the dedicated `backups` directory (`resolveBackupFilePath`). |
| URL & XSS Safety | `src/server/adminOpsRoutes.ts`, `src/pages/*`, `src/components/*` | External URLs are checked against `http:`/`https:` or approved relative media paths (`sanitizeSafeUrl`), and React JSX bindings render editorial and user-submitted text without raw HTML injection. |

## PoC Verification

### 1. Unauthenticated Backup Access Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication Guard Check |
| Impact | High |
| Affected File | `src/server/adminOpsRoutes.ts:666` |
| Test Scenario | `GET /api/admin/backups` without an `Authorization: Bearer` header |

#### How It Was Protected
The backup listing, creation, verification, and download routes attach `requireSuperAdmin()` middleware before accessing `backups_log` or disk snapshots.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `GET` request arrives at `/api/admin/backups` | Enters `requireSuperAdmin()` at `src/server/auth.ts:192` |
| 2 | `req.headers.authorization` fails Bearer token check at `src/server/auth.ts:196` | Handler aborts immediately |
| 3 | Response returns HTTP `401 Unauthorized` (`{"error":"Authentication required"}`) | **Handled Safely** |

#### Conclusion
**Safeguard Verified** - Unauthenticated callers cannot list, trigger, verify, or download database backups.

---

### 2. Unauthenticated Publisher Mutation Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication Guard Check |
| Impact | High |
| Affected File | `server.ts:1528` |
| Test Scenario | `POST /api/admin/publishers` with a synthetic publisher payload and no session token |

#### How It Was Protected
Publisher creation and update endpoints require an authenticated admin session carrying the `publishers:write` permission (`requireAdminAuth('publishers:write')`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST` arrives at `/api/admin/publishers` | Enters `requireAdminAuth('publishers:write')` at `src/server/auth.ts:163` |
| 2 | Missing Bearer token triggers `401` guard at `src/server/auth.ts:167` | Request is rejected before reading `req.body` |
| 3 | Response returns HTTP `401 Unauthorized` | **Handled Safely** |

#### Conclusion
**Safeguard Verified** - Unauthenticated clients cannot register, modify, or trigger collection on news publishers.

---

### 3. Chief Editor Role Least-Privilege Boundary
#### Summary
| Field | Value |
|---|---|
| Issue Type | Role-Based Privilege Boundary |
| Impact | High |
| Affected File | `server.ts:2194`, `src/server/adminOpsRoutes.ts:666`, `server.ts:1280` |
| Test Scenario | Authenticated `chief_editor` Bearer token calling `/api/admin/users`, `/api/admin/backups`, and `/api/admin/news` |

#### How It Was Protected
Administrative user management and database backup endpoints enforce `requireSuperAdmin()` (`src/server/auth.ts:192`), while editorial routes check granular role permissions (`news:read`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `chief_editor` token requests `GET /api/admin/users` and `GET /api/admin/backups` | `requireSuperAdmin()` validates token and inspects `admin.roleId` at `src/server/auth.ts:205` |
| 2 | `roleId !== 'super_admin'` rejects both privileged endpoints | Returns HTTP `403 Forbidden` |
| 3 | Same token requests `GET /api/admin/news` (`news:read` granted) | Returns HTTP `200 OK` with editorial articles |

#### Conclusion
**Safeguard Verified** - Non-Super Admin staff can access editorial workflows while privileged user and backup controls remain strictly restricted.

---

### 4. Two-Factor TOTP Verification
#### Summary
| Field | Value |
|---|---|
| Issue Type | Multi-Factor Authentication Enforcement |
| Impact | High |
| Affected File | `server.ts:1131`, `src/server/totp.ts:64` |
| Test Scenario | Login with valid password + static wrong code (`000000`) vs live RFC 6238 TOTP code |

#### How It Was Protected
When `two_factor_enabled` is active on an admin account, `/api/admin/auth/login` verifies the submitted 6-digit token against the user's Base32 secret using `verifyTotpCode()` before issuing a session token.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Login succeeds password verification at `server.ts:1113` and reaches `user.two_factor_enabled` check at `server.ts:1131` | Requests or verifies `twoFactorCode` |
| 2 | Invalid static code `000000` fails `verifyTotpCode` at `server.ts:1136` | Records failed attempt and returns HTTP `401 Unauthorized` |
| 3 | Live RFC 6238 code passes `verifyTotpCode` | Returns HTTP `200 OK` with active session token |

#### Conclusion
**Safeguard Verified** - Accounts with 2FA enabled reject static or incorrect codes and only grant sessions for valid time-synchronized TOTP tokens.

---

### 5. Spoofed Image Upload Blocked by Magic-Byte Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Malicious File Upload / MIME Spoofing |
| Impact | High |
| Affected File | `src/server/adminOpsRoutes.ts:15`, `src/server/adminOpsRoutes.ts:187` |
| Test Scenario | `POST /api/admin/media` sending `<svg onload=alert(1)>` labeled `image/png` vs a genuine PNG binary |

#### How It Was Protected
The media upload handler checks both the allowlisted MIME type and the decoded binary header bytes via `verifyImageMagicBytes()`, ensuring only authentic image binaries are stored and served.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Base64 SVG payload labeled `image/png` arrives at `POST /api/admin/media` | Decoded into `Buffer` at `src/server/adminOpsRoutes.ts:181` |
| 2 | `verifyImageMagicBytes(buffer, 'image/png')` checks for PNG signature `89 50 4E 47` at `src/server/adminOpsRoutes.ts:17` | Signature mismatch returns HTTP `400 Bad Request` |
| 3 | Genuine PNG binary passes magic-byte verification and is stored & served at `/api/media/:id` | Returns `201 Created` on upload and `200 image/png` on fetch |

#### Conclusion
**Safeguard Verified** - Script-bearing or spoofed files masquerading as PNGs are rejected before storage.

---

### 6. Contact Form Burst Rate Limiting
#### Summary
| Field | Value |
|---|---|
| Issue Type | Endpoint Abuse / Unbounded Submission Flooding |
| Impact | Medium |
| Affected File | `server.ts:76`, `server.ts:708` |
| Test Scenario | 8 rapid `POST /api/contact` submissions with valid JSON contact inquiries |

#### How It Was Protected
`POST /api/contact` applies `createRateLimiter(15 * 60_000, 6)`, capping submissions per client IP to 6 within a rolling 15-minute window.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1 through 6 arrive at `POST /api/contact` | Pass `createRateLimiter` (`hits` count <= 6) and return `201 Created` |
| 2 | Requests 7 and 8 exceed `recent.length >= maxRequests` at `server.ts:82` | Blocked before DB insert |
| 3 | Rate limiter returns HTTP `429 Too Many Requests` (`{"error":"Too many requests. Please wait a moment and try again."}`) | **Handled Safely** |

#### Conclusion
**Safeguard Verified** - Rapid contact submission bursts are throttled at the 7th request with HTTP `429`.
