import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type UserRole = 'Admin' | 'User';

interface StoredUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  active: boolean;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface PublicUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

interface SessionPayload {
  sub: string;
  username: string;
  nama: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_FAILURES = 10;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const AUTH_DATA_DIR = path.resolve(__dirname, '.auth-data');
const USERS_FILE_PATH = path.resolve(AUTH_DATA_DIR, 'users.json');

const revokedTokens = new Map<string, number>();
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureAuthStoreDir(): void {
  if (!fs.existsSync(AUTH_DATA_DIR)) {
    fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readStoredUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE_PATH)) {
      return [];
    }
    const raw = fs.readFileSync(USERS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is StoredUser =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.username === 'string' &&
        typeof item.nama === 'string' &&
        (item.role === 'Admin' || item.role === 'User') &&
        typeof item.active === 'boolean' &&
        typeof item.passwordHash === 'string'
    );
  } catch (err) {
    console.error('Gagal membaca penyimpanan pengguna:', err);
    return [];
  }
}

function writeStoredUsers(users: StoredUser[]): void {
  ensureAuthStoreDir();
  const tempPath = `${USERS_FILE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(users, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, USERS_FILE_PATH);
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }
  try {
    const expectedBuffer = Buffer.from(keyHex, 'hex');
    const derivedBuffer = crypto.scryptSync(password, salt, expectedBuffer.length);
    if (expectedBuffer.length !== derivedBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
  } catch {
    return false;
  }
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function hasEnvAdmin(): boolean {
  return getEnvAdminPassword().length > 0;
}

function getEnvAdminIdentifier(): string {
  return (process.env.ADMIN_EMAIL || 'admin').trim().toLowerCase();
}

function needsFirstRunSetup(): boolean {
  if (hasEnvAdmin()) {
    return false;
  }
  const users = readStoredUsers();
  return !users.some((u) => u.role === 'Admin' && u.active);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

function signSessionToken(user: { id: string; username: string; nama: string; role: UserRole }): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    username: user.username,
    nama: user.nama,
    role: user.role,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${base64UrlEncode(signature)}`;
}

function pruneRevokedTokens(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, encodedSignature] = parts;
  if (!encodedPayload || !encodedSignature) {
    return null;
  }
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(encodedPayload).digest()
  );
  if (!constantTimeStringMatch(encodedSignature, expectedSig)) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= now) {
      return null;
    }
    if (!payload.jti || revokedTokens.has(payload.jti)) {
      return null;
    }
    if (payload.sub === 'env-admin') {
      return hasEnvAdmin() ? payload : null;
    }
    const users = readStoredUsers();
    const existing = users.find((u) => u.id === payload.sub && u.active);
    if (!existing) {
      return null;
    }
    return {
      ...payload,
      username: existing.username,
      nama: existing.nama,
      role: existing.role,
    };
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const record = failedLoginAttempts.get(ip);
  if (!record) return false;
  if (record.resetAt <= now) {
    failedLoginAttempts.delete(ip);
    return false;
  }
  return record.count >= RATE_LIMIT_MAX_FAILURES;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const record = failedLoginAttempts.get(ip);
  if (!record || record.resetAt <= now) {
    failedLoginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    record.count += 1;
    failedLoginAttempts.set(ip, record);
  }
}

function clearFailedLogins(ip: string): void {
  failedLoginAttempts.delete(ip);
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 100) return null;
  if (!/^[a-z0-9._@+-]+$/.test(trimmed)) return null;
  return trimmed;
}

function validateDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 100) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 8 || raw.length > 128) return null;
  return raw;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    return;
  }
  req.authUser = payload;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'Admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini hanya untuk Administrator.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Prevent caching of sensitive API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // 1. Check whether initial admin setup is required
  app.get('/api/auth/status', (_req, res) => {
    try {
      res.json({ needsSetup: needsFirstRunSetup() });
    } catch (err) {
      console.error('Error checking auth status:', err);
      res.status(500).json({ error: 'Gagal memeriksa status autentikasi.' });
    }
  });

  // 2. One-time first-run Admin setup (locks itself once claimed or when ADMIN_PASSWORD env is set)
  app.post('/api/auth/setup', (req, res) => {
    try {
      if (!needsFirstRunSetup()) {
        res.status(403).json({ error: 'Setup admin awal sudah terkunci. Silakan login menggunakan akun terdaftar.' });
        return;
      }

      const username = validateUsername(req.body?.username);
      const nama = validateDisplayName(req.body?.nama);
      const password = validatePassword(req.body?.password);

      if (!username) {
        res.status(400).json({ error: 'Email/username harus terdiri dari 3–100 karakter valid tanpa spasi.' });
        return;
      }
      if (!nama) {
        res.status(400).json({ error: 'Nama lengkap harus terdiri dari 2–100 karakter.' });
        return;
      }
      if (!password) {
        res.status(400).json({ error: 'Password minimal 8 karakter.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const newAdmin: StoredUser = {
        id: crypto.randomUUID(),
        username,
        nama,
        role: 'Admin',
        active: true,
        passwordHash: hashPassword(password),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const users = readStoredUsers();
      // Re-check atomically right before writing
      if (hasEnvAdmin() || users.some((u) => u.role === 'Admin' && u.active)) {
        res.status(403).json({ error: 'Setup admin awal sudah terkunci.' });
        return;
      }

      users.push(newAdmin);
      writeStoredUsers(users);

      const token = signSessionToken(newAdmin);
      res.status(201).json({
        token,
        user: {
          id: newAdmin.id,
          username: newAdmin.username,
          nama: newAdmin.nama,
          role: newAdmin.role,
        },
      });
    } catch (err) {
      console.error('Error in first-run admin setup:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan akun admin awal.' });
    }
  });

  // 3. Login endpoint (server-verified username/email + password)
  app.post('/api/auth/login', (req, res) => {
    try {
      const clientIp = getClientIp(req);
      if (isRateLimited(clientIp)) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan login gagal. Silakan coba lagi dalam 15 menit.',
        });
        return;
      }

      const rawIdentifier = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!rawIdentifier || !rawPassword) {
        res.status(400).json({ error: 'Email/username dan password wajib diisi.' });
        return;
      }

      // Priority 1: Server-side process.env.ADMIN_PASSWORD always overrides any fallback admin hash
      if (hasEnvAdmin()) {
        const envAdminId = getEnvAdminIdentifier();
        if (rawIdentifier === envAdminId && constantTimeStringMatch(rawPassword, getEnvAdminPassword())) {
          clearFailedLogins(clientIp);
          const envAdminUser = {
            id: 'env-admin',
            username: envAdminId,
            nama: 'Administrator',
            role: 'Admin' as const,
          };
          const token = signSessionToken(envAdminUser);
          res.json({ token, user: envAdminUser });
          return;
        }
      }

      // Priority 2: Server-stored hashed users
      const users = readStoredUsers();
      const matchedUser = users.find((u) => u.username.toLowerCase() === rawIdentifier);

      if (!matchedUser || !verifyPassword(rawPassword, matchedUser.passwordHash)) {
        recordFailedLogin(clientIp);
        res.status(401).json({ error: 'Email/username atau password tidak valid.' });
        return;
      }

      if (!matchedUser.active) {
        recordFailedLogin(clientIp);
        res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Administrator.' });
        return;
      }

      clearFailedLogins(clientIp);
      const token = signSessionToken(matchedUser);
      res.json({
        token,
        user: {
          id: matchedUser.id,
          username: matchedUser.username,
          nama: matchedUser.nama,
          role: matchedUser.role,
        },
      });
    } catch (err) {
      console.error('Error during login:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi akses.' });
    }
  });

  // 4. Verify active session
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    res.json({
      user: {
        id: authUser.sub,
        username: authUser.username,
        nama: authUser.nama,
        role: authUser.role,
      },
    });
  });

  // 5. Logout & revoke token
  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    pruneRevokedTokens();
    revokedTokens.set(authUser.jti, authUser.exp);
    res.json({ ok: true });
  });

  // 6. User management routes (Admin only)
  app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
    try {
      const users = readStoredUsers().map(toPublicUser);
      res.json({ users });
    } catch (err) {
      console.error('Error fetching users:', err);
      res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
    }
  });

  app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
    try {
      const username = validateUsername(req.body?.username);
      const nama = validateDisplayName(req.body?.nama);
      const password = validatePassword(req.body?.password);
      const role: UserRole = req.body?.role === 'Admin' ? 'Admin' : 'User';
      const active = req.body?.active !== false;

      if (!username) {
        res.status(400).json({ error: 'Email/username harus terdiri dari 3–100 karakter valid tanpa spasi.' });
        return;
      }
      if (!nama) {
        res.status(400).json({ error: 'Nama lengkap harus terdiri dari 2–100 karakter.' });
        return;
      }
      if (!password) {
        res.status(400).json({ error: 'Password minimal 8 karakter.' });
        return;
      }

      const users = readStoredUsers();
      if (users.some((u) => u.username.toLowerCase() === username)) {
        res.status(409).json({ error: 'Email/username sudah terdaftar.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const created: StoredUser = {
        id: crypto.randomUUID(),
        username,
        nama,
        role,
        active,
        passwordHash: hashPassword(password),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      users.push(created);
      writeStoredUsers(users);
      res.status(201).json({ user: toPublicUser(created) });
    } catch (err) {
      console.error('Error creating user:', err);
      res.status(500).json({ error: 'Gagal menambahkan pengguna.' });
    }
  });

  app.put('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const { id } = req.params;
      const users = readStoredUsers();
      const idx = users.findIndex((u) => u.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      const target = users[idx];
      const username = validateUsername(req.body?.username);
      const nama = validateDisplayName(req.body?.nama);
      const role: UserRole = req.body?.role === 'Admin' ? 'Admin' : 'User';
      const active = typeof req.body?.active === 'boolean' ? req.body.active : target.active;
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username) {
        res.status(400).json({ error: 'Email/username harus terdiri dari 3–100 karakter valid tanpa spasi.' });
        return;
      }
      if (!nama) {
        res.status(400).json({ error: 'Nama lengkap harus terdiri dari 2–100 karakter.' });
        return;
      }
      if (rawPassword.length > 0 && !validatePassword(rawPassword)) {
        res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
        return;
      }
      if (users.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
        res.status(409).json({ error: 'Email/username sudah digunakan pengguna lain.' });
        return;
      }

      // Ensure at least one active Admin remains (unless env admin is configured)
      const isDemotingOrDisablingAdmin = target.role === 'Admin' && target.active && (role !== 'Admin' || !active);
      if (isDemotingOrDisablingAdmin && !hasEnvAdmin()) {
        const otherActiveAdmins = users.filter((u) => u.id !== id && u.role === 'Admin' && u.active);
        if (otherActiveAdmins.length === 0) {
          res.status(400).json({ error: 'Tidak dapat menonaktifkan atau menurunkan role satu-satunya Admin aktif.' });
          return;
        }
      }

      const updated: StoredUser = {
        ...target,
        username,
        nama,
        role,
        active,
        passwordHash: rawPassword.length > 0 ? hashPassword(rawPassword) : target.passwordHash,
        updatedAt: new Date().toISOString(),
      };

      users[idx] = updated;
      writeStoredUsers(users);
      res.json({ user: toPublicUser(updated) });
    } catch (err) {
      console.error('Error updating user:', err);
      res.status(500).json({ error: 'Gagal memperbarui pengguna.' });
    }
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const { id } = req.params;
      if (req.authUser?.sub === id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' });
        return;
      }

      const users = readStoredUsers();
      const target = users.find((u) => u.id === id);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      if (target.role === 'Admin' && target.active && !hasEnvAdmin()) {
        const otherActiveAdmins = users.filter((u) => u.id !== id && u.role === 'Admin' && u.active);
        if (otherActiveAdmins.length === 0) {
          res.status(400).json({ error: 'Tidak dapat menghapus satu-satunya Admin aktif.' });
          return;
        }
      }

      const remaining = users.filter((u) => u.id !== id);
      writeStoredUsers(remaining);
      res.json({ ok: true });
    } catch (err) {
      console.error('Error deleting user:', err);
      res.status(500).json({ error: 'Gagal menghapus pengguna.' });
    }
  });

  // Unknown API routes return 404 JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Frontend serving (Vite dev middleware in development, static dist in production)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server MediSign Elite berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
