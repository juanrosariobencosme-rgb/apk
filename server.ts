import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import type { NextFunction, Request, Response } from 'express';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ChatMessage,
  ChatThread,
  Claim,
  ClaimEvidence,
  Order,
  OrderStatus,
  OrderTracking,
  PublicDriver,
  ProducerTransferAccount,
  Product,
  ProductReview,
} from './src/types.ts';
import { countActiveDriverTrips, MAX_ACTIVE_TRIPS_PER_DRIVER } from './src/utils/drivers.ts';
import { hasValidProductPricing } from './src/utils/offers.ts';
import {
  createAccessToken,
  hashAccessToken,
  hashPassword,
  isValidAccountProfile,
  normalizePhone,
  verifyPassword,
} from './server/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '.data'));
const STATE_FILE = path.join(DATA_DIR, 'realtime_state.json');
const SCHEMA_FILE = path.join(__dirname, 'db', 'schema.sql');
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL })
  : null;
const DEMO_PRODUCT_ID = /^(marisco|fruta|vegetal|tuber|grano|lacteo|huevos)-/i;
const DEMO_ORDER_ID = /^DEMO-MM-/i;

function isDemoProductId(id: string): boolean {
  return DEMO_PRODUCT_ID.test(id);
}

export interface ProductStockEntry {
  stock: number;
  maxStock: number;
  paused?: boolean;
  price: number;
  updatedAt: number;
}

interface ServerState {
  threads: ChatThread[];
  orders: Order[];
  trackingByOrderId: Record<string, OrderTracking>;
  orderStatusById: Record<string, OrderStatus>;
  stockByProductId: Record<string, ProductStockEntry>;
  customProducts: Product[];
  reviewsByProductId: Record<string, ProductReview[]>;
  transferAccounts: Record<string, ProducerTransferAccount>;
  claims: Claim[];
}

interface AuthenticatedAccount {
  id: string;
  role: 'buyer' | 'producer';
  name: string;
  email: string;
  phone: string;
  profile: Record<string, unknown>;
}

type AuthenticatedRequest = Request & { account?: AuthenticatedAccount };

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function accountFromRequest(req: Request): AuthenticatedAccount | undefined {
  return (req as AuthenticatedRequest).account;
}

function requireAccount(
  req: Request,
  res: Response,
  role?: AuthenticatedAccount['role']
): AuthenticatedAccount | undefined {
  const account = accountFromRequest(req);
  if (!account || (role && account.role !== role)) {
    res.status(403).json({ error: 'No tienes permiso para realizar esta acción.' });
    return undefined;
  }
  return account;
}

function producerIdForAccount(account: AuthenticatedAccount): string {
  return `producer:${account.email.trim().toLowerCase()}`;
}

function sessionFromAccount(
  account: AuthenticatedAccount,
  backendToken: string
): Record<string, unknown> {
  return {
    ...account.profile,
    isAuthenticated: true,
    backendToken,
  };
}

function buildInitialState(): ServerState {
  return {
    threads: [],
    orders: [],
    trackingByOrderId: {},
    orderStatusById: {},
    stockByProductId: {},
    customProducts: [],
    reviewsByProductId: {},
    transferAccounts: {},
    claims: [],
  };
}

function isClaimEvidence(value: unknown): value is ClaimEvidence {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const evidence = value as Record<string, unknown>;
  return (
    typeof evidence.id === 'string' &&
    typeof evidence.fileName === 'string' &&
    typeof evidence.mimeType === 'string' &&
    (evidence.mimeType.startsWith('image/') || evidence.mimeType.startsWith('video/')) &&
    typeof evidence.dataUrl === 'string' &&
    evidence.dataUrl.startsWith('data:') &&
    evidence.dataUrl.length <= 6_000_000
  );
}

function isClaim(value: unknown): value is Claim {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const claim = value as Record<string, unknown>;
  return (
    typeof claim.id === 'string' &&
    typeof claim.orderId === 'string' &&
    typeof claim.producerId === 'string' &&
    typeof claim.buyerEmail === 'string' &&
    typeof claim.subject === 'string' &&
    typeof claim.description === 'string' &&
    Array.isArray(claim.evidence) &&
    claim.evidence.every(isClaimEvidence) &&
    (claim.status === 'pendiente' || claim.status === 'en_revision' || claim.status === 'resuelto')
  );
}

function isTransferAccount(value: unknown): value is ProducerTransferAccount {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.bankName === 'string' &&
    typeof account.accountHolder === 'string' &&
    typeof account.accountNumber === 'string' &&
    (account.accountType === 'ahorro' || account.accountType === 'corriente')
  );
}

function sanitizePublicDrivers(value: unknown): PublicDriver[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((entry) => {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.id !== 'string' ||
      typeof entry.name !== 'string' ||
      typeof entry.phone !== 'string'
    ) {
      return [];
    }
    const driver: PublicDriver = {
      id: entry.id,
      name: entry.name,
      phone: entry.phone,
      relationship: entry.relationship === 'third_party' ? 'third_party' : 'producer',
    };
    return [driver];
  });
}

function normalizeServerState(parsed: Partial<ServerState>): ServerState {
  const fallback = buildInitialState();
  return {
    threads: Array.isArray(parsed.threads)
      ? parsed.threads.filter(
          (thread) =>
            !thread.id.startsWith('demo-chat-') &&
            !DEMO_ORDER_ID.test(thread.orderId || '') &&
            !isDemoProductId(thread.productId || '')
        )
      : fallback.threads,
    orders: Array.isArray(parsed.orders)
      ? parsed.orders.filter(
          (order) =>
            order &&
            typeof order.id === 'string' &&
            !DEMO_ORDER_ID.test(order.id)
        )
      : fallback.orders,
    trackingByOrderId: Object.fromEntries(
      Object.entries(parsed.trackingByOrderId || {}).filter(
        ([orderId]) => !DEMO_ORDER_ID.test(orderId)
      )
    ),
    orderStatusById: Object.fromEntries(
      Object.entries(parsed.orderStatusById || {}).filter(
        ([orderId]) => !DEMO_ORDER_ID.test(orderId)
      )
    ),
    stockByProductId: Object.fromEntries(
      Object.entries(parsed.stockByProductId || {}).filter(
        ([productId]) => !isDemoProductId(productId)
      )
    ),
    customProducts: Array.isArray(parsed.customProducts)
      ? parsed.customProducts.filter((product) => !isDemoProductId(product.id))
      : [],
    reviewsByProductId:
      parsed.reviewsByProductId && typeof parsed.reviewsByProductId === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.reviewsByProductId).filter(
              ([productId]) => !isDemoProductId(productId)
            )
          )
        : {},
    transferAccounts:
      parsed.transferAccounts && typeof parsed.transferAccounts === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.transferAccounts).filter(([, account]) =>
              isTransferAccount(account)
            )
          )
        : {},
    claims: Array.isArray(parsed.claims) ? parsed.claims.filter(isClaim) : [],
  };
}

function loadServerState(): ServerState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerState>;
      return normalizeServerState(parsed);
    }
  } catch (error) {
    console.error(`Could not load persisted server state from ${STATE_FILE}.`, error);
    throw error;
  }
  return buildInitialState();
}

let state: ServerState = buildInitialState();
let persistenceQueue = Promise.resolve();

function persistFileSnapshot(snapshot: string): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temporaryStateFile = `${STATE_FILE}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporaryStateFile, snapshot, {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.renameSync(temporaryStateFile, STATE_FILE);
  } catch (error) {
    try {
      fs.rmSync(temporaryStateFile, { force: true });
    } catch (cleanupError) {
      console.error(`Could not remove temporary state file ${temporaryStateFile}.`, cleanupError);
    }
    throw error;
  }
}

function persistState(): Promise<void> {
  const snapshot = JSON.stringify(state);
  if (!pool) {
    persistFileSnapshot(snapshot);
    return Promise.resolve();
  }
  persistenceQueue = persistenceQueue.catch((error: unknown) => {
    console.error('Previous PostgreSQL state write failed.', error);
  }).then(async () => {
    await pool.query(
      'UPDATE app_state SET state = $1::jsonb, updated_at = NOW() WHERE id = 1',
      [snapshot]
    );
  });
  return persistenceQueue;
}

async function initializePersistence(): Promise<void> {
  if (!pool) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL is required in production.');
    }
    state = loadServerState();
    return;
  }
  const schema = fs.readFileSync(SCHEMA_FILE, 'utf-8');
  await pool.query(schema);
  await pool.query(
    'INSERT INTO app_state (id, state) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING',
    [JSON.stringify(buildInitialState())]
  );
  const result = await pool.query<{ state: Partial<ServerState> }>(
    'SELECT state FROM app_state WHERE id = 1'
  );
  if (!result.rows[0]) {
    throw new Error('PostgreSQL app_state row was not initialized.');
  }
  state = normalizeServerState(result.rows[0].state);
  await persistState();
}

async function startServer() {
  await initializePersistence();
  const app = express();
  const authAttempts = new Map<string, { count: number; resetAt: number }>();
  app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
  app.use(express.json({ limit: '20mb' }));
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const authError = (res: Response, status: number, error: string) => {
    res.status(status).json({ error });
  };

  const rateLimitAuth = (req: Request, res: Response): boolean => {
    const now = Date.now();
    if (authAttempts.size > 5000) {
      for (const [key, attempt] of authAttempts) {
        if (attempt.resetAt <= now) authAttempts.delete(key);
      }
    }
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const attempt = authAttempts.get(key);
    if (!attempt || attempt.resetAt <= now) {
      authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
      return true;
    }
    attempt.count += 1;
    if (attempt.count <= 10) return true;
    res.setHeader('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
    authError(res, 429, 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
    return false;
  };

  app.use('/api', async (req, res, next) => {
    const publicAuthEndpoint =
      req.method === 'POST' &&
        (req.path === '/auth/register' ||
          req.path === '/auth/login' ||
          req.path === '/auth/google');
    const publicCatalog = req.method === 'GET' && req.path === '/products';
    if (publicAuthEndpoint || publicCatalog) {
      next();
      return;
    }
    if (!pool) {
      authError(res, 503, 'El backend autenticado requiere configurar PostgreSQL.');
      return;
    }
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length).trim()
      : '';
    if (!token) {
      authError(res, 401, 'Inicia sesión para continuar.');
      return;
    }
    try {
      const result = await pool.query<{
        id: string;
        role: 'buyer' | 'producer';
        name: string;
        email: string;
        phone: string;
        profile: Record<string, unknown>;
      }>(
        `SELECT u.id, u.role, u.name, u.email, u.phone, u.profile
         FROM auth_sessions s
         JOIN app_users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
        [hashAccessToken(token)]
      );
      const row = result.rows[0];
      if (!row) {
        authError(res, 401, 'La sesión venció. Inicia sesión de nuevo.');
        return;
      }
      (req as AuthenticatedRequest).account = row;
      next();
    } catch (error) {
      console.error('Could not verify API access token.', error);
      authError(res, 503, 'No se pudo verificar la sesión. Inténtalo de nuevo.');
    }
  });

  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    if (!pool) {
      authError(res, 503, 'El registro compartido requiere configurar PostgreSQL.');
      return;
    }
    if (!rateLimitAuth(req, res)) return;
    const profile = req.body?.profile;
    const password = req.body?.password;
    if (
      !isValidAccountProfile(profile) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      authError(res, 400, 'Revisa los datos de registro y usa una contraseña de 8 a 128 caracteres.');
      return;
    }

    const normalizedEmail = profile.email.trim().toLowerCase();
    const normalizedPhone = normalizePhone(profile.phone);
    const safeProfile = {
      ...profile,
      email: normalizedEmail,
      phone: normalizedPhone,
      isAuthenticated: true,
    };
    delete (safeProfile as Record<string, unknown>).backendToken;
    delete (safeProfile as Record<string, unknown>).firebaseUid;
    const passwordData = await hashPassword(password);
    const token = createAccessToken();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query<{
        id: string;
        role: 'buyer' | 'producer';
        name: string;
        email: string;
        phone: string;
        profile: Record<string, unknown>;
      }>(
        `INSERT INTO app_users
          (id, role, name, email, phone, password_salt, password_hash, profile)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING id, role, name, email, phone, profile`,
        [
          randomUUID(),
          profile.role,
          profile.name.trim(),
          normalizedEmail,
          normalizedPhone,
          passwordData.salt,
          passwordData.hash,
          JSON.stringify(safeProfile),
        ]
      );
      const account = inserted.rows[0];
      if (!account) throw new Error('Registered account was not returned by PostgreSQL.');
      await client.query(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
        [hashAccessToken(token), account.id]
      );
      await client.query('COMMIT');
      res.status(201).json({ session: sessionFromAccount(account, token) });
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505') {
        authError(res, 409, 'Ya existe una cuenta con ese correo o teléfono.');
        return;
      }
      console.error('Could not register account.', error);
      authError(res, 500, 'No se pudo crear la cuenta. Inténtalo de nuevo.');
    } finally {
      client.release();
    }
  }));

  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    if (!pool) {
      authError(res, 503, 'El inicio de sesión compartido requiere configurar PostgreSQL.');
      return;
    }
    if (!rateLimitAuth(req, res)) return;
    const identifier = String(req.body?.identifier || '').trim();
    const password = req.body?.password;
    if (!identifier || typeof password !== 'string' || password.length > 128) {
      authError(res, 400, 'Escribe tu correo o teléfono y contraseña.');
      return;
    }
    try {
      const normalizedEmail = identifier.toLowerCase();
      const normalizedPhone = normalizePhone(identifier);
      const result = await pool.query<{
        id: string;
        role: 'buyer' | 'producer';
        name: string;
        email: string;
        phone: string;
        password_salt: string | null;
        password_hash: string | null;
        profile: Record<string, unknown>;
      }>(
        `SELECT id, role, name, email, phone, password_salt, password_hash, profile
         FROM app_users
         WHERE email = $1 OR phone = $2
         LIMIT 1`,
        [normalizedEmail, normalizedPhone]
      );
      const account = result.rows[0];
      const passwordMatches = account?.password_salt && account.password_hash
        ? await verifyPassword(password, account.password_salt, account.password_hash)
        : false;
      if (!account || !passwordMatches) {
        authError(res, 401, 'Correo/teléfono o contraseña incorrectos.');
        return;
      }
      const token = createAccessToken();
      await pool.query(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
        [hashAccessToken(token), account.id]
      );
      res.json({ session: sessionFromAccount(account, token) });
    } catch (error) {
      console.error('Could not authenticate account.', error);
      authError(res, 503, 'No se pudo iniciar sesión. Inténtalo de nuevo.');
    }
  }));

  app.post('/api/auth/google', asyncRoute(async (req, res) => {
    if (!pool) {
      authError(res, 503, 'El acceso con Google requiere configurar PostgreSQL.');
      return;
    }
    if (!rateLimitAuth(req, res)) return;
    const idToken = String(req.body?.idToken || '');
    if (!idToken) {
      authError(res, 400, 'Falta el token de autenticación de Google.');
      return;
    }

    try {
      const projectId = process.env.FIREBASE_PROJECT_ID;
      if (!projectId) {
        authError(res, 503, 'El backend aún no tiene configurada la verificación de Google.');
        return;
      }
      const firebaseApp =
        getApps().find((app) => app.name === 'mano-api-auth') ||
        initializeApp(
          { credential: applicationDefault(), projectId },
          'mano-api-auth'
        );
      let decodedToken;
      try {
        decodedToken = await getAuth(firebaseApp).verifyIdToken(idToken);
      } catch (error) {
        const code = (error as { code?: string }).code || '';
        if (code.startsWith('auth/')) {
          authError(res, 401, 'La sesión de Google no es válida. Vuelve a iniciar sesión.');
          return;
        }
        console.error('Firebase Admin could not verify the Google token.', error);
        authError(res, 503, 'No se pudo verificar Google. Revisa las credenciales del servidor.');
        return;
      }
      const email = decodedToken.email?.trim().toLowerCase();
      if (!decodedToken.email_verified || !email) {
        authError(res, 403, 'La cuenta de Google debe tener un correo verificado.');
        return;
      }

      const client = await pool.connect();
      const accessToken = createAccessToken();
      try {
        await client.query('BEGIN');
        const found = await client.query<{
          id: string;
          role: 'buyer' | 'producer';
          name: string;
          email: string;
          phone: string;
          google_uid: string | null;
          profile: Record<string, unknown>;
        }>(
          `SELECT id, role, name, email, phone, google_uid, profile
           FROM app_users
           WHERE google_uid = $1 OR email = $2
           LIMIT 1`,
          [decodedToken.uid, email]
        );

        let account = found.rows[0];
        if (account) {
          if (account.google_uid && account.google_uid !== decodedToken.uid) {
            await client.query('ROLLBACK');
            authError(res, 409, 'El correo ya está asociado a otra cuenta de Google.');
            return;
          }
          if (!account.google_uid) {
            await client.query(
              'UPDATE app_users SET google_uid = $1 WHERE id = $2',
              [decodedToken.uid, account.id]
            );
            account = { ...account, google_uid: decodedToken.uid };
          }
        } else {
          const profile = req.body?.profile;
          if (!isValidAccountProfile(profile) || profile.email.trim().toLowerCase() !== email) {
            await client.query('ROLLBACK');
            authError(res, 409, 'Completa tu perfil para crear la cuenta con Google.');
            return;
          }
          const normalizedPhone = normalizePhone(profile.phone);
          const safeProfile = {
            ...profile,
            email,
            phone: normalizedPhone,
            isAuthenticated: true,
          };
          delete (safeProfile as Record<string, unknown>).backendToken;
          delete (safeProfile as Record<string, unknown>).firebaseUid;
          const inserted = await client.query<{
            id: string;
            role: 'buyer' | 'producer';
            name: string;
            email: string;
            phone: string;
            google_uid: string;
            profile: Record<string, unknown>;
          }>(
            `INSERT INTO app_users
              (id, role, name, email, phone, google_uid, profile)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
             RETURNING id, role, name, email, phone, google_uid, profile`,
            [
              randomUUID(),
              profile.role,
              profile.name.trim(),
              email,
              normalizedPhone,
              decodedToken.uid,
              JSON.stringify(safeProfile),
            ]
          );
          account = inserted.rows[0];
        }

        if (!account) throw new Error('Google account was not returned by PostgreSQL.');
        await client.query(
          `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
          [hashAccessToken(accessToken), account.id]
        );
        await client.query('COMMIT');
        res.json({ session: sessionFromAccount(account, accessToken) });
      } catch (error) {
        await client.query('ROLLBACK');
        if ((error as { code?: string }).code === '23505') {
          authError(res, 409, 'Ya existe una cuenta con ese correo o teléfono.');
          return;
        }
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      console.error('Could not authenticate Google account.', error);
      authError(res, 503, 'No se pudo completar el acceso con Google.');
    }
  }));

  app.post('/api/auth/logout', asyncRoute(async (req, res) => {
    if (!pool) {
      authError(res, 503, 'El backend autenticado requiere configurar PostgreSQL.');
      return;
    }
    const token = (req.headers.authorization || '').slice('Bearer '.length).trim();
    await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [
      hashAccessToken(token),
    ]);
    res.status(204).end();
  }));

  app.patch('/api/auth/profile', asyncRoute(async (req, res) => {
    if (!pool) {
      authError(res, 503, 'El backend autenticado requiere configurar PostgreSQL.');
      return;
    }
    const account = requireAccount(req, res);
    if (!account) return;
    const body = req.body?.profile as Record<string, unknown> | undefined;
    const candidate = {
      ...account.profile,
      role: account.role,
      email: account.email,
      name: body?.name,
      phone: body?.phone,
      location: body?.location,
    };
    if (!isValidAccountProfile(candidate)) {
      authError(res, 400, 'Los datos del perfil no son válidos.');
      return;
    }
    const phone = normalizePhone(candidate.phone);
    const profile: Record<string, unknown> = {
      ...account.profile,
      role: account.role,
      name: candidate.name.trim(),
      email: account.email,
      phone,
      location: candidate.location.trim(),
      isAuthenticated: true,
    };
    if (typeof body?.avatarUrl === 'string') profile.avatarUrl = body.avatarUrl;
    if (account.role === 'producer') {
      if (typeof body?.farmName === 'string') profile.farmName = body.farmName.trim();
      if (typeof body?.hasFreight === 'boolean') profile.hasFreight = body.hasFreight;
      if (typeof body?.usesThirdPartyFreight === 'boolean') {
        profile.usesThirdPartyFreight = body.usesThirdPartyFreight;
      }
      if (typeof body?.freightNote === 'string') profile.freightNote = body.freightNote.trim();
      if (Array.isArray(body?.drivers)) profile.drivers = body.drivers.slice(0, 20);
    }
    try {
      const updated = await pool.query<{
        id: string;
        role: 'buyer' | 'producer';
        name: string;
        email: string;
        phone: string;
        profile: Record<string, unknown>;
      }>(
        `UPDATE app_users
         SET name = $1, phone = $2, profile = $3::jsonb
         WHERE id = $4
         RETURNING id, role, name, email, phone, profile`,
        [profile.name, phone, JSON.stringify(profile), account.id]
      );
      const updatedAccount = updated.rows[0];
      const token = (req.headers.authorization || '').slice('Bearer '.length).trim();
      if (!updatedAccount) throw new Error('Updated account was not returned by PostgreSQL.');
      if (account.role === 'buyer' && typeof body?.avatarUrl === 'string') {
        const buyerAvatarUrl = body.avatarUrl;
        state.orders = state.orders.map((order) =>
          order.buyerEmail?.toLowerCase() === account.email.toLowerCase()
            ? { ...order, buyerAvatarUrl }
            : order
        );
        state.threads = state.threads.map((thread) =>
          thread.buyerEmail.toLowerCase() === account.email.toLowerCase()
            ? { ...thread, buyerAvatarUrl }
            : thread
        );
        await persistState();
        for (const order of state.orders.filter(
          (entry) => entry.buyerEmail?.toLowerCase() === account.email.toLowerCase()
        )) {
          broadcastToOrder(order, { type: 'orders:updated', order });
        }
        for (const thread of state.threads.filter(
          (entry) => entry.buyerEmail.toLowerCase() === account.email.toLowerCase()
        )) {
          broadcastToThread(thread, { type: 'chat:thread_updated', thread });
        }
      }
      res.json({ session: sessionFromAccount(updatedAccount, token) });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        authError(res, 409, 'Ese teléfono ya está asociado a otra cuenta.');
        return;
      }
      throw error;
    }
  }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    const reqPath = (request.url || '').split('?')[0];
    if (reqPath === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  const broadcast = (payload: unknown) => {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && socketAccounts.has(client)) {
        client.send(serialized);
      }
    }
  };
  const socketAccounts = new WeakMap<WebSocket, AuthenticatedAccount>();
  const producerSubscriptions = new WeakMap<WebSocket, string>();
  const canAccessThread = (account: AuthenticatedAccount, thread: ChatThread) =>
    (account.role === 'buyer' && thread.buyerEmail.toLowerCase() === account.email.toLowerCase()) ||
    (account.role === 'producer' && thread.producerId === producerIdForAccount(account));
  const canAccessOrder = (account: AuthenticatedAccount, order: Order) =>
    (account.role === 'buyer' && order.buyerEmail?.toLowerCase() === account.email.toLowerCase()) ||
    (account.role === 'producer' &&
      (order.producerId || order.tracking?.producerId) === producerIdForAccount(account));
  const canAccessClaim = (account: AuthenticatedAccount, claim: Claim) =>
    (account.role === 'buyer' && claim.buyerEmail.toLowerCase() === account.email.toLowerCase()) ||
    (account.role === 'producer' && claim.producerId === producerIdForAccount(account));
  const broadcastToThread = (thread: ChatThread, payload: unknown) => {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      const account = socketAccounts.get(client);
      if (client.readyState === WebSocket.OPEN && account && canAccessThread(account, thread)) {
        client.send(serialized);
      }
    }
  };
  const broadcastToOrder = (order: Order, payload: unknown) => {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      const account = socketAccounts.get(client);
      if (client.readyState === WebSocket.OPEN && account && canAccessOrder(account, order)) {
        client.send(serialized);
      }
    }
  };
  const broadcastToClaim = (claim: Claim, payload: unknown) => {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      const account = socketAccounts.get(client);
      if (client.readyState === WebSocket.OPEN && account && canAccessClaim(account, claim)) {
        client.send(serialized);
      }
    }
  };

  const sendOrderToProducer = (
    producerId: string,
    order: Order,
    type: 'orders:new' | 'orders:updated' = 'orders:new'
  ) => {
    const serialized = JSON.stringify({ type, order });
    for (const client of wss.clients) {
      if (
        client.readyState === WebSocket.OPEN &&
        producerSubscriptions.get(client) === producerId
      ) {
        client.send(serialized);
      }
    }
  };

  const updateOrderTracking = async (
    orderId: string,
    tracking: OrderTracking,
    nextStatus?: OrderStatus
  ): Promise<{ tracking?: OrderTracking; status?: OrderStatus; error?: string }> => {
    const existing = state.orders.find((order) => order.id === orderId);
    if (!existing) return { error: 'Pedido no encontrado' };

    const allowedTransitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
      nuevo: ['preparacion'],
      preparacion: ['enviado'],
      enviado: ['completado'],
    };
    if (
      nextStatus &&
      nextStatus !== existing.status &&
      !allowedTransitions[existing.status]?.includes(nextStatus)
    ) {
      return { error: 'El pedido no puede avanzar a ese estado.' };
    }

    const currentTracking = existing.tracking || state.trackingByOrderId[orderId];
    const assignedDriverPhone = currentTracking?.driverPhone.trim() || '';
    if (assignedDriverPhone && tracking.driverPhone.trim() !== assignedDriverPhone) {
      return { error: 'El conductor asignado no se puede cambiar ni quitar.' };
    }
    if (
      existing.status !== 'nuevo' &&
      (!currentTracking ||
        tracking.driverName !== currentTracking.driverName ||
        tracking.driverPhone !== currentTracking.driverPhone ||
        tracking.vehicleLabel !== currentTracking.vehicleLabel)
    ) {
      return { error: 'El conductor ya no se puede cambiar después de aceptar el pedido.' };
    }
    if (
      existing.status === 'nuevo' &&
      existing.deliveryMethod === 'domicilio' &&
      tracking.driverPhone &&
      (
        tracking.driverPhone !== currentTracking?.driverPhone ||
        nextStatus === 'preparacion'
      )
    ) {
      const assignedTripCount = countActiveDriverTrips(
        state.orders,
        tracking.driverPhone,
        existing.id
      );
      if (assignedTripCount >= MAX_ACTIVE_TRIPS_PER_DRIVER) {
        return {
          error: `Este conductor ya tiene ${MAX_ACTIVE_TRIPS_PER_DRIVER} viajes activos. Elige otro conductor que no haya llegado al límite.`,
        };
      }
    }
    if (
      nextStatus === 'preparacion' &&
      existing.deliveryMethod === 'domicilio' &&
      (!tracking.driverName.trim() || !tracking.driverPhone.trim())
    ) {
      return { error: 'Asigna un conductor antes de aceptar el pedido.' };
    }

    const updatedTracking: OrderTracking = {
      ...tracking,
      orderId,
      updatedAt: new Date().toISOString(),
    };
    const updatedStatus = nextStatus || existing.status;
    state.trackingByOrderId[orderId] = updatedTracking;
    state.orderStatusById[orderId] = updatedStatus;
    state.orders = state.orders.map((order) =>
      order.id === orderId
        ? { ...order, status: updatedStatus, tracking: updatedTracking }
        : order
    );
    await persistState();
    broadcastToOrder(existing, {
      type: 'tracking:updated',
      orderId,
      tracking: updatedTracking,
      status: updatedStatus,
    });
    return { tracking: updatedTracking, status: updatedStatus };
  };

  const formatTimeLabel = () => {
    const now = new Date();
    return now.toLocaleTimeString('es-DO', {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const appendMessageIdempotent = async (
    threadId: string,
    msg: ChatMessage
  ): Promise<ChatThread | null> => {
    const thread = state.threads.find((t) => t.id === threadId);
    if (!thread) return null;

    if (thread.messages.some((m) => m.id === msg.id)) {
      return thread;
    }

    thread.messages.push(msg);
    if (msg.senderRole === 'buyer') {
      thread.unreadForProducer = (thread.unreadForProducer || 0) + 1;
    } else {
      thread.unreadForBuyer = (thread.unreadForBuyer || 0) + 1;
    }
    thread.unreadCount = (thread.unreadForBuyer || 0) + (thread.unreadForProducer || 0);
    await persistState();
    broadcastToThread(thread, {
      type: 'chat:message',
      threadId,
      message: msg,
      unreadForBuyer: thread.unreadForBuyer || 0,
      unreadForProducer: thread.unreadForProducer || 0,
    });
    return thread;
  };

  wss.on('connection', (socket) => {
    const authTimeout = setTimeout(() => socket.close(1008, 'Authentication required'), 10_000);
    socket.on('close', () => clearTimeout(authTimeout));

    socket.on('message', async (raw) => {
      try {
        const event = JSON.parse(String(raw)) as {
          type?: string;
          token?: string;
          producerId?: string;
          threadId?: string;
          message?: ChatMessage;
          orderId?: string;
          tracking?: OrderTracking;
          status?: OrderStatus;
        };
        let account = socketAccounts.get(socket);
        if (!account) {
          if (event.type !== 'auth' || !event.token || !pool) {
            socket.send(JSON.stringify({ type: 'auth:error', error: 'Autenticación requerida.' }));
            socket.close(1008, 'Authentication required');
            return;
          }
          const result = await pool.query<AuthenticatedAccount>(
            `SELECT u.id, u.role, u.name, u.email, u.phone, u.profile
             FROM auth_sessions s
             JOIN app_users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
            [hashAccessToken(event.token)]
          );
          account = result.rows[0];
          if (!account) {
            socket.send(JSON.stringify({ type: 'auth:error', error: 'La sesión venció. Inicia sesión de nuevo.' }));
            socket.close(1008, 'Invalid session');
            return;
          }
          socketAccounts.set(socket, account);
          clearTimeout(authTimeout);
          const accountAvatarUrl =
            typeof account.profile.avatarUrl === 'string'
              ? account.profile.avatarUrl
              : undefined;
          if (account.role === 'buyer' && accountAvatarUrl) {
            const buyerEmail = account.email.toLowerCase();
            const changedThreads: ChatThread[] = [];
            const changedOrders: Order[] = [];
            state.threads = state.threads.map((thread) => {
              if (
                thread.buyerEmail.toLowerCase() !== buyerEmail ||
                thread.buyerAvatarUrl === accountAvatarUrl
              ) {
                return thread;
              }
              const updated = { ...thread, buyerAvatarUrl: accountAvatarUrl };
              changedThreads.push(updated);
              return updated;
            });
            state.orders = state.orders.map((order) => {
              if (
                order.buyerEmail?.toLowerCase() !== buyerEmail ||
                order.buyerAvatarUrl === accountAvatarUrl
              ) {
                return order;
              }
              const updated = { ...order, buyerAvatarUrl: accountAvatarUrl };
              changedOrders.push(updated);
              return updated;
            });
            if (changedThreads.length || changedOrders.length) {
              await persistState();
              for (const thread of changedThreads) {
                broadcastToThread(thread, { type: 'chat:thread_updated', thread });
              }
              for (const order of changedOrders) {
                broadcastToOrder(order, { type: 'orders:updated', order });
              }
            }
          } else if (account.role === 'producer') {
            const producerId = producerIdForAccount(account);
            const producerAvatarUrl =
              accountAvatarUrl ||
              state.customProducts.find((product) => product.producerId === producerId)
                ?.producerAvatarUrl;
            if (producerAvatarUrl) {
              const changedThreads: ChatThread[] = [];
              const changedOrders: Order[] = [];
              state.customProducts = state.customProducts.map((product) =>
                product.producerId === producerId &&
                product.producerAvatarUrl !== producerAvatarUrl
                  ? { ...product, producerAvatarUrl }
                  : product
              );
              state.threads = state.threads.map((thread) => {
                if (
                  thread.producerId !== producerId ||
                  thread.producerAvatarUrl === producerAvatarUrl
                ) {
                  return thread;
                }
                const updated = { ...thread, producerAvatarUrl };
                changedThreads.push(updated);
                return updated;
              });
              state.orders = state.orders.map((order) => {
                if (
                  (order.producerId || order.tracking?.producerId) !== producerId ||
                  order.producerAvatarUrl === producerAvatarUrl
                ) {
                  return order;
                }
                const updated = { ...order, producerAvatarUrl };
                changedOrders.push(updated);
                return updated;
              });
              if (changedThreads.length || changedOrders.length) {
                await persistState();
                broadcast({
                  type: 'products:stock_sync',
                  stockByProductId: state.stockByProductId,
                  customProducts: state.customProducts,
                });
                for (const thread of changedThreads) {
                  broadcastToThread(thread, { type: 'chat:thread_updated', thread });
                }
                for (const order of changedOrders) {
                  broadcastToOrder(order, { type: 'orders:updated', order });
                }
              }
            }
          }
          const visibleThreads = state.threads.filter((thread) => canAccessThread(account!, thread));
          const visibleClaims = state.claims.filter((claim) => canAccessClaim(account!, claim));
          const visibleOrders = state.orders.filter((order) => canAccessOrder(account!, order));
          const visibleOrderIds = new Set(visibleOrders.map((order) => order.id));
          socket.send(JSON.stringify({ type: 'auth:ok' }));
          socket.send(
            JSON.stringify({
              type: 'sync:init',
              threads: visibleThreads,
              claims: visibleClaims,
              orders: visibleOrders,
              trackingByOrderId: Object.fromEntries(
                Object.entries(state.trackingByOrderId).filter(([id]) => visibleOrderIds.has(id))
              ),
              orderStatusById: Object.fromEntries(
                Object.entries(state.orderStatusById).filter(([id]) => visibleOrderIds.has(id))
              ),
              stockByProductId: state.stockByProductId,
              customProducts: state.customProducts,
              reviewsByProductId: state.reviewsByProductId,
            })
          );
          return;
        }

        if (event.type === 'orders:subscribe' && event.producerId) {
          const producerId = String(event.producerId).trim();
          if (account.role === 'producer' && producerId === producerIdForAccount(account)) {
            producerSubscriptions.set(socket, producerId);
            socket.send(JSON.stringify({
              type: 'orders:sync',
              orders: state.orders.filter((order) => order.producerId === producerId),
            }));
          }
        } else if (event.type === 'chat:send' && event.threadId && event.message) {
          const thread = state.threads.find((entry) => entry.id === event.threadId);
          const text = String(event.message.text || '').trim().slice(0, 4000);
          if (!thread || !canAccessThread(account, thread) || !text) {
            socket.send(JSON.stringify({ type: 'server:error', error: 'No puedes enviar mensajes a esta conversación.' }));
            return;
          }
          const msg: ChatMessage = {
            id: event.message.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            threadId: event.threadId,
            senderRole: account.role,
            senderName: account.name,
            text,
            timestamp: formatTimeLabel(),
          };
          await appendMessageIdempotent(event.threadId, msg);
        } else if (event.type === 'chat:read' && event.threadId) {
          const thread = state.threads.find((entry) => entry.id === event.threadId);
          if (thread && canAccessThread(account, thread)) {
            if (account.role === 'producer') {
              thread.unreadForProducer = 0;
            } else {
              thread.unreadForBuyer = 0;
            }
            thread.unreadCount = (thread.unreadForBuyer || 0) + (thread.unreadForProducer || 0);
            await persistState();
            broadcastToThread(thread, {
              type: 'chat:read',
              threadId: event.threadId,
              readerRole: account.role,
              unreadForBuyer: thread.unreadForBuyer || 0,
              unreadForProducer: thread.unreadForProducer || 0,
            });
          }
        } else if (
          account.role === 'producer' &&
          event.type === 'tracking:update' &&
          event.orderId &&
          event.tracking
        ) {
          const order = state.orders.find((entry) => entry.id === event.orderId);
          if (!order || !canAccessOrder(account, order)) {
            socket.send(JSON.stringify({ type: 'tracking:error', orderId: event.orderId, error: 'Pedido no encontrado.' }));
            return;
          }
          const result = await updateOrderTracking(event.orderId, event.tracking, event.status);
          if (result.error) {
            socket.send(JSON.stringify({ type: 'tracking:error', orderId: event.orderId, error: result.error }));
          }
        }
      } catch (error) {
        console.error('Could not process WebSocket event.', error);
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'server:error', error: 'No se pudo procesar la solicitud.' }));
        }
      }
    });
  });

  // Live product stock & catalog sync endpoints
  app.get('/api/products', (_req, res) => {
    res.json({
      stockByProductId: state.stockByProductId,
      customProducts: state.customProducts,
      reviewsByProductId: state.reviewsByProductId,
    });
  });

  app.get('/api/producers/:producerId/transfer-account', (req, res) => {
    const producerId = String(req.params.producerId || '').trim();
    if (!producerId) {
      res.status(400).json({ error: 'Productor inválido' });
      return;
    }
    res.json({ account: state.transferAccounts[producerId] || null });
  });

  app.put('/api/producers/:producerId/transfer-account', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const producerId = String(req.params.producerId || '').trim();
    const account: unknown = req.body?.account;
    if (
      producerId !== producerIdForAccount(accountSession) ||
      (account !== null && !isTransferAccount(account))
    ) {
      res.status(400).json({ error: 'Datos de transferencia inválidos' });
      return;
    }
    if (account === null) {
      delete state.transferAccounts[producerId];
    } else {
      state.transferAccounts[producerId] = {
        bankName: account.bankName.trim(),
        accountType: account.accountType,
        accountHolder: account.accountHolder.trim(),
        accountNumber: account.accountNumber.trim(),
      };
    }
    await persistState();
    res.json({ ok: true });
  }));

  app.post('/api/products', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const product = req.body as Product;
    if (
      !product ||
      !product.id ||
      !product.name ||
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      !hasValidProductPricing(product) ||
      product.producerId !== producerIdForAccount(accountSession)
    ) {
      res.status(400).json({ error: 'Producto inválido' });
      return;
    }
    const conflictingProduct = state.customProducts.find((entry) => entry.id === product.id);
    if (conflictingProduct && conflictingProduct.producerId !== product.producerId) {
      res.status(409).json({ error: 'Ese identificador de producto ya está en uso.' });
      return;
    }
    const persistedProduct: Product = {
      ...product,
      producerDrivers: sanitizePublicDrivers(product.producerDrivers),
    };
    state.customProducts = [
      persistedProduct,
      ...state.customProducts.filter((p) => p.id !== product.id),
    ];
    state.stockByProductId[product.id] = {
      stock: Math.max(0, Number(product.stock) || 0),
      maxStock: Math.max(1, Number(product.maxStock) || Number(product.stock) || 50),
      paused: Boolean(product.paused),
      price: persistedProduct.price,
      updatedAt: Date.now(),
    };
    await persistState();
    broadcast({
      type: 'products:stock_sync',
      stockByProductId: state.stockByProductId,
      customProducts: state.customProducts,
    });
    res.json({ ok: true, product: persistedProduct });
  }));

  app.patch('/api/producers/:producerId/profile', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const producerId = String(req.params.producerId || '').trim();
    const body = req.body as Pick<
      Product,
      | 'producerPhone'
      | 'producerName'
      | 'farmName'
      | 'producerAvatarUrl'
      | 'producerDrivers'
      | 'producerHasFreight'
      | 'producerHasOwnFreight'
      | 'producerFreightNote'
    >;
    if (
      producerId !== producerIdForAccount(accountSession) ||
      typeof body.producerPhone !== 'string' ||
      typeof body.producerName !== 'string' ||
      typeof body.farmName !== 'string'
    ) {
      res.status(400).json({ error: 'Perfil de productor inválido' });
      return;
    }

    const publicProfile = {
      producerName: body.producerName,
      farmName: body.farmName,
      producerPhone: body.producerPhone,
      producerAvatarUrl: typeof body.producerAvatarUrl === 'string'
        ? body.producerAvatarUrl
        : undefined,
      producerDrivers: sanitizePublicDrivers(body.producerDrivers),
      producerHasFreight: typeof body.producerHasFreight === 'boolean'
        ? body.producerHasFreight
        : undefined,
      producerHasOwnFreight: typeof body.producerHasOwnFreight === 'boolean'
        ? body.producerHasOwnFreight
        : undefined,
      producerFreightNote: typeof body.producerFreightNote === 'string'
        ? body.producerFreightNote
        : undefined,
    };

    state.customProducts = state.customProducts.map((product) =>
      product.producerId === producerId
        ? {
            ...product,
            ...publicProfile,
            producerHasOwnFreight:
              typeof body.producerHasOwnFreight === 'boolean'
                ? body.producerHasOwnFreight
                : product.producerHasOwnFreight,
          }
        : product
    );
    state.threads = state.threads.map((thread) =>
      thread.producerId === producerId
        ? {
            ...thread,
            producerName: publicProfile.producerName,
            farmName: publicProfile.farmName,
            producerPhone: publicProfile.producerPhone,
            producerAvatarUrl: publicProfile.producerAvatarUrl,
          }
        : thread
    );
    state.orders = state.orders.map((order) =>
      (order.producerId || order.tracking?.producerId) === producerId
        ? { ...order, producerAvatarUrl: publicProfile.producerAvatarUrl }
        : order
    );
    await persistState();
    broadcast({
      type: 'products:stock_sync',
      stockByProductId: state.stockByProductId,
      customProducts: state.customProducts,
    });
    for (const thread of state.threads.filter((entry) => entry.producerId === producerId)) {
      broadcastToThread(thread, { type: 'chat:thread_updated', thread });
    }
    for (const order of state.orders.filter(
      (entry) => (entry.producerId || entry.tracking?.producerId) === producerId
    )) {
      broadcastToOrder(order, { type: 'orders:updated', order });
    }
    res.json({ ok: true });
  }));

  app.delete('/api/products/:productId', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const productId = String(req.params.productId || '').trim();
    const product = state.customProducts.find((entry) => entry.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Producto no encontrado' });
      return;
    }
    if (product.producerId !== producerIdForAccount(accountSession)) {
      res.status(403).json({ error: 'No puedes eliminar este producto' });
      return;
    }

    state.customProducts = state.customProducts.filter((entry) => entry.id !== productId);
    delete state.stockByProductId[productId];
    delete state.reviewsByProductId[productId];
    await persistState();
    broadcast({ type: 'products:deleted', deletedProductId: productId });
    res.json({ ok: true });
  }));

  app.patch('/api/products/:productId/stock', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const { productId } = req.params;
    const product = state.customProducts.find((entry) => entry.id === productId);
    if (!product || product.producerId !== producerIdForAccount(accountSession)) {
      res.status(product ? 403 : 404).json({
        error: product ? 'No puedes modificar este producto.' : 'Producto no encontrado.',
      });
      return;
    }
    const body = req.body as { stock?: number; paused?: boolean; price?: number };
    const existing = state.stockByProductId[productId] || {
      stock: 0,
      maxStock: 50,
      paused: false,
      price: 0,
      updatedAt: Date.now(),
    };
    const nextStock =
      typeof body.stock === 'number' && !Number.isNaN(body.stock)
        ? Math.max(0, Math.round(body.stock))
        : existing.stock;
    const nextPaused =
      typeof body.paused === 'boolean'
        ? body.paused
        : existing.paused;
    const updatedPrice =
      typeof body.price === 'number' && Number.isFinite(body.price) && body.price > 0
        ? body.price
        : undefined;
    const hasPriceUpdate = updatedPrice !== undefined;
    const nextPrice = updatedPrice ?? existing.price;

    state.stockByProductId[productId] = {
      stock: nextStock,
      maxStock: Math.max(existing.maxStock || 50, nextStock),
      paused: nextPaused,
      price: nextPrice,
      updatedAt: Date.now(),
    };
    state.customProducts = state.customProducts.map((product) =>
      product.id === productId
        ? {
            ...product,
            price: nextPrice,
            ...(hasPriceUpdate
              ? { originalPrice: undefined, discountPercent: undefined }
              : {}),
          }
        : product
    );
    await persistState();
    broadcast({
      type: 'products:stock_sync',
      stockByProductId: state.stockByProductId,
      customProducts: state.customProducts,
    });
    res.json({ entry: state.stockByProductId[productId] });
  }));

  app.post('/api/products/:productId/reviews', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'buyer');
    if (!accountSession) return;
    const { productId } = req.params;
    if (!state.customProducts.some((product) => product.id === productId)) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const body = req.body as Partial<ProductReview>;
    const comment = String(body.comment || '').trim();
    const rating = Math.min(5, Math.max(1, Number(body.rating) || 5));

    if (!comment) {
      res.status(400).json({ error: 'El comentario de la reseña es requerido' });
      return;
    }

    const review: ProductReview = {
      id: body.id || `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: accountSession.name,
      dateLabel: 'Hoy',
      rating,
      comment,
    };

    const existing = state.reviewsByProductId[productId] || [];
    state.reviewsByProductId[productId] = [review, ...existing];
    await persistState();
    broadcast({
      type: 'products:review_added',
      productId,
      review,
    });
    res.json({ review });
  }));

  app.get('/api/claims', (req, res) => {
    const accountSession = requireAccount(req, res);
    if (!accountSession) return;
    res.json({
      claims: state.claims.filter((claim) =>
        (accountSession.role === 'buyer' &&
          claim.buyerEmail.toLowerCase() === accountSession.email.toLowerCase()) ||
        (accountSession.role === 'producer' &&
          claim.producerId === producerIdForAccount(accountSession))
      ),
    });
  });

  app.post('/api/claims', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'buyer');
    if (!accountSession) return;
    const body = req.body as Partial<Claim>;
    const subject = String(body.subject || '').trim();
    const description = String(body.description || '').trim();
    const orderId = String(body.orderId || '').trim();
    const producerId = String(body.producerId || '').trim();
    const buyerEmail = accountSession.email.toLowerCase();
    const buyerName = accountSession.name;
    const evidence = Array.isArray(body.evidence) ? body.evidence.filter(isClaimEvidence).slice(0, 3) : [];
    if (
      !subject ||
      subject.length > 150 ||
      !description ||
      description.length > 4000 ||
      !orderId ||
      !producerId ||
      String(body.buyerEmail || '').trim().toLowerCase() !== buyerEmail
    ) {
      res.status(400).json({ error: 'La reclamación necesita pedido, asunto y descripción.' });
      return;
    }
    if (!state.orders.some((order) =>
      order.id === orderId &&
      order.buyerEmail?.toLowerCase() === buyerEmail &&
      (order.producerId || order.tracking?.producerId) === producerId
    )) {
      res.status(404).json({ error: 'No se encontró el pedido de esa finca.' });
      return;
    }
    const claim: Claim = {
      id: `claim-${Date.now().toString(36)}`,
      orderId,
      producerId,
      buyerEmail,
      buyerName,
      authorName: buyerName,
      subject,
      description,
      evidence,
      status: 'pendiente',
      createdAt: new Date().toLocaleString('es-DO'),
    };
    state.claims = [claim, ...state.claims];
    await persistState();
    broadcastToClaim(claim, { type: 'claims:created', claim });
    res.status(201).json({ claim });
  }));

  app.patch('/api/claims/:claimId', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const { claimId } = req.params;
    const responseText = String(req.body?.response || '').trim();
    const responderName = accountSession.name;
    if (!responseText) {
      res.status(400).json({ error: 'Escribe la respuesta para el comprador.' });
      return;
    }
    const existing = state.claims.find((claim) => claim.id === claimId);
    if (!existing) {
      res.status(404).json({ error: 'Reclamación no encontrada' });
      return;
    }
    if (existing.producerId !== producerIdForAccount(accountSession)) {
      res.status(403).json({ error: 'No puedes responder esta reclamación.' });
      return;
    }
    const updated: Claim = {
      ...existing,
      status: 'resuelto',
      producerResponse: responseText,
      responderName,
      respondedAt: new Date().toLocaleString('es-DO'),
    };
    state.claims = state.claims.map((claim) => (claim.id === claimId ? updated : claim));
    await persistState();
    broadcastToClaim(updated, { type: 'claims:updated', claim: updated });
    res.json({ claim: updated });
  }));

  // Chat REST API
  app.get('/api/chats', (req, res) => {
    const accountSession = requireAccount(req, res);
    if (!accountSession) return;
    res.json({
      threads: state.threads.filter((thread) =>
        (accountSession.role === 'buyer' &&
          thread.buyerEmail.toLowerCase() === accountSession.email.toLowerCase()) ||
        (accountSession.role === 'producer' &&
          thread.producerId === producerIdForAccount(accountSession))
      ),
    });
  });

  app.post('/api/chats/open', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'buyer');
    if (!accountSession) return;
    const body = req.body as {
      producerId?: string;
      producerName?: string;
      farmName?: string;
      producerProvince?: string;
      buyerName?: string;
      buyerEmail?: string;
      buyerLocation?: string;
      productId?: string;
      productName?: string;
      orderId?: string;
    };

    const resolvedProducerId = String(body.producerId || '').trim();
    const buyerName = accountSession.name;
    const buyerEmailKey = accountSession.email.toLowerCase();
    if (
      !resolvedProducerId ||
      String(body.buyerEmail || '').trim().toLowerCase() !== buyerEmailKey ||
      !resolvedProducerId.startsWith('producer:')
    ) {
      res.status(400).json({ error: 'Faltan datos del comprador o productor' });
      return;
    }
    const producerProduct = state.customProducts.find(
      (product) =>
        product.producerId === resolvedProducerId &&
        (!body.productId || product.id === body.productId)
    );
    if (!producerProduct) {
      res.status(404).json({ error: 'No se encontró el producto de ese productor.' });
      return;
    }
    if (
      body.orderId &&
      !state.orders.some((order) =>
        order.id === body.orderId &&
        order.buyerEmail?.toLowerCase() === buyerEmailKey &&
        (order.producerId || order.tracking?.producerId) === resolvedProducerId
      )
    ) {
      res.status(404).json({ error: 'No se encontró el pedido relacionado con la conversación.' });
      return;
    }
    const resolvedProducerName = producerProduct.producerName;
    const resolvedFarmName = producerProduct.farmName;

    let existing = state.threads.find(
      (t) => t.producerId === resolvedProducerId && t.buyerEmail.toLowerCase() === buyerEmailKey
    );

    if (!existing) {
      const initials = resolvedProducerName
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      const newThread: ChatThread = {
        id: `chat-${resolvedProducerId}-${Date.now().toString(36)}`,
        producerId: resolvedProducerId,
        producerName: resolvedProducerName,
        farmName: resolvedFarmName,
        producerPhone: '',
        producerProvince: producerProduct.province,
        producerAvatarUrl: producerProduct.producerAvatarUrl,
        producerInitials: initials,
        buyerName,
        buyerEmail: buyerEmailKey,
        buyerAvatarUrl:
          typeof accountSession.profile.avatarUrl === 'string'
            ? accountSession.profile.avatarUrl
            : undefined,
        buyerLocation: String(accountSession.profile.location || ''),
        productId: producerProduct.id,
        productName: producerProduct.name,
        orderId: body.orderId,
        unreadCount: 0,
        messages: [],
      };
      state.threads = [newThread, ...state.threads];
      await persistState();
      broadcastToThread(newThread, { type: 'chat:thread_created', thread: newThread });
      existing = newThread;
    } else {
      let updated = false;
      const buyerAvatarUrl =
        typeof accountSession.profile.avatarUrl === 'string'
          ? accountSession.profile.avatarUrl
          : undefined;
      if (existing.producerAvatarUrl !== producerProduct.producerAvatarUrl) {
        existing.producerAvatarUrl = producerProduct.producerAvatarUrl;
        updated = true;
      }
      if (existing.buyerAvatarUrl !== buyerAvatarUrl) {
        existing.buyerAvatarUrl = buyerAvatarUrl;
        updated = true;
      }
      if (existing.productId !== producerProduct.id || existing.productName !== producerProduct.name) {
        existing.productId = producerProduct.id;
        existing.productName = producerProduct.name;
        updated = true;
      }
      if (body.orderId && existing.orderId !== body.orderId) {
        existing.orderId = body.orderId;
        updated = true;
      }
      if (updated) {
        await persistState();
        broadcastToThread(existing, { type: 'chat:thread_updated', thread: existing });
      }
    }

    res.json({ thread: existing });
  }));

  app.post('/api/chats/:threadId/messages', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res);
    if (!accountSession) return;
    const { threadId } = req.params;
    const body = req.body as Partial<ChatMessage>;
    const text = String(body.text || '').trim().slice(0, 4000);
    if (!text) {
      res.status(400).json({ error: 'El mensaje no puede estar vacío' });
      return;
    }
    const thread = state.threads.find((entry) => entry.id === threadId);
    if (!thread || (
      (accountSession.role === 'buyer' &&
        thread.buyerEmail.toLowerCase() !== accountSession.email.toLowerCase()) ||
      (accountSession.role === 'producer' &&
        thread.producerId !== producerIdForAccount(accountSession))
    )) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const msg: ChatMessage = {
      id: body.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      threadId,
      senderRole: accountSession.role,
      senderName: accountSession.name,
      text,
      timestamp: body.timestamp || formatTimeLabel(),
    };
    const updatedThread = await appendMessageIdempotent(threadId, msg);
    if (!updatedThread) {
      res.status(404).json({ error: 'Conversación no encontrada' });
      return;
    }
    res.json({ message: msg, thread: updatedThread });
  }));

  // Live order & tracking endpoints
  app.post('/api/orders', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'buyer');
    if (!accountSession) return;
    const body = req.body as unknown;
    const incomingOrders =
      body &&
      typeof body === 'object' &&
      'orders' in body &&
      Array.isArray((body as { orders?: unknown }).orders)
        ? (body as { orders: Order[] }).orders
        : [body as Order];
    if (incomingOrders.length === 0) {
      res.status(400).json({ error: 'Pedido inválido' });
      return;
    }

    const ordersWithProducer: Array<{ order: Order; producerId: string }> = [];
    for (const order of incomingOrders) {
      const producerId = order?.producerId || order?.tracking?.producerId;
      if (
        !order ||
        typeof order.id !== 'string' ||
        order.status !== 'nuevo' ||
        typeof producerId !== 'string' ||
        !producerId.startsWith('producer:') ||
        order.buyerEmail?.trim().toLowerCase() !== accountSession.email.toLowerCase() ||
        !Array.isArray(order.items) ||
        order.items.length === 0 ||
        (order.deliveryMethod !== 'domicilio' && order.deliveryMethod !== 'retiro') ||
        !['contra_entrega', 'transferencia', 'tarjeta', 'credito'].includes(order.paymentMethod) ||
        !Number.isFinite(order.deliveryCost) ||
        order.deliveryCost < 0 ||
        (order.deliveryMethod === 'domicilio' &&
          (!order.buyerAddress?.trim() || !order.province?.trim() || !order.municipality?.trim()))
      ) {
        res.status(400).json({ error: 'Pedido inválido' });
        return;
      }
      ordersWithProducer.push({
        order: {
          ...order,
          producerId,
          buyerEmail: accountSession.email,
          buyerName: accountSession.name,
          buyerAvatarUrl:
            typeof accountSession.profile.avatarUrl === 'string'
              ? accountSession.profile.avatarUrl
              : undefined,
          producerAvatarUrl: state.customProducts.find(
            (product) => product.producerId === producerId
          )?.producerAvatarUrl,
        },
        producerId,
      });
    }
    const normalizedOrders = ordersWithProducer.map(({ order }) => order);

    const orderIds = new Set(normalizedOrders.map((order) => order.id));
    if (orderIds.size !== normalizedOrders.length) {
      res.status(400).json({ error: 'Los pedidos deben tener identificadores únicos' });
      return;
    }
    const existingOrderCount = normalizedOrders.filter((order) =>
      state.orders.some((storedOrder) => storedOrder.id === order.id)
    ).length;
    if (existingOrderCount === normalizedOrders.length) {
      res.json({
        ok: true,
        duplicate: true,
        stockByProductId: state.stockByProductId,
      });
      return;
    }
    if (existingOrderCount > 0) {
      res.status(409).json({ error: 'El grupo de pedidos ya se procesó parcialmente' });
      return;
    }

    const quantityByProductId = new Map<string, number>();
    for (const order of normalizedOrders) {
      for (const item of order.items) {
        const product = state.customProducts.find((entry) => entry.id === item?.productId);
        if (
          !item ||
          typeof item.productId !== 'string' ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !product ||
          product.producerId !== order.producerId ||
          !Number.isFinite(item.unitPrice) ||
          !Number.isFinite(item.subtotal) ||
          Math.abs(item.unitPrice - product.price) > 0.01 ||
          Math.abs(item.subtotal - item.unitPrice * item.quantity) > 0.01
        ) {
          res.status(400).json({ error: 'Los productos o precios del pedido son inválidos.' });
          return;
        }
        quantityByProductId.set(
          item.productId,
          (quantityByProductId.get(item.productId) || 0) + item.quantity
        );
      }
    }

    const now = Date.now();
    for (const order of normalizedOrders) {
      const expectedSubtotal = order.items.reduce(
        (sum, item) => sum + item.subtotal,
        0
      );
      const expectedWarrantyFee = Math.round(
        order.items.reduce(
          (sum, item) =>
            sum +
            (item.warrantyPolicy === 'protection_fee_7_percent'
              ? item.subtotal * 0.07
              : 0),
          0
        )
      );
      if (!Number.isFinite(order.subtotal) || Math.abs(order.subtotal - expectedSubtotal) > 0.01) {
        res.status(400).json({ error: 'El subtotal del pedido no coincide con sus productos.' });
        return;
      }
      if (order.items.some((item) => item.warrantyPolicy) && !order.warrantyConsentAcceptedAt) {
        res.status(400).json({ error: 'Falta la aceptación de las condiciones de garantía.' });
        return;
      }
      if ((order.warrantyFee || 0) !== expectedWarrantyFee) {
        res.status(400).json({ error: 'El cargo de protección no coincide con la garantía seleccionada.' });
        return;
      }
      if (
        order.deliveryMethod === 'retiro' &&
        order.deliveryCost !== 0
      ) {
        res.status(400).json({ error: 'El retiro en finca no puede incluir un cargo de flete.' });
        return;
      }
      if (
        order.deliveryMethod === 'domicilio' &&
        (!Number.isFinite(order.deliveryDistanceKm) ||
          (order.freightRatePerKm !== undefined && order.freightRatePerKm !== 75) ||
          order.deliveryCost !== Math.round((order.deliveryDistanceKm || 0) * 75))
      ) {
        res.status(400).json({ error: 'El flete debe calcularse a RD$75 por kilómetro.' });
        return;
      }
      if (
        order.paymentMethod === 'contra_entrega' &&
        (order.deliveryMethod !== 'domicilio' ||
          order.items.some((item) => {
            const product = state.customProducts.find((entry) => entry.id === item.productId);
            return product?.producerHasOwnFreight !== true;
          }))
      ) {
        res.status(400).json({ error: 'El pago contra entrega requiere una finca con flete propio a domicilio.' });
        return;
      }
      const expectedTotal =
        expectedSubtotal + order.deliveryCost + expectedWarrantyFee;
      if (!Number.isFinite(order.total) || Math.abs(order.total - expectedTotal) > 0.01) {
        res.status(400).json({ error: 'El total del pedido no coincide con sus cargos.' });
        return;
      }
    }

    for (const [productId, quantity] of quantityByProductId) {
      const current = state.stockByProductId[productId];
      if (!current || current.paused || quantity > current.stock) {
        res.status(409).json({ error: 'Existencias insuficientes para completar el pedido' });
        return;
      }
    }

    state.orders = [...normalizedOrders, ...state.orders];
    for (const order of normalizedOrders) {
      state.orderStatusById[order.id] = order.status;
      if (order.tracking) {
        state.trackingByOrderId[order.id] = order.tracking;
      }
    }
    for (const [productId, quantity] of quantityByProductId) {
      const current = state.stockByProductId[productId];
      if (!current) continue;
      state.stockByProductId[productId] = {
        ...current,
        stock: Math.max(0, current.stock - quantity),
        updatedAt: now,
      };
    }
    await persistState();
    broadcast({
      type: 'products:stock_sync',
      stockByProductId: state.stockByProductId,
    });
    for (const { order, producerId } of ordersWithProducer) {
      sendOrderToProducer(producerId, order);
      broadcastToOrder(order, { type: 'orders:new', order });
    }
    res.status(201).json({
      ok: true,
      stockByProductId: state.stockByProductId,
    });
  }));

  app.patch('/api/orders/:orderId', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'buyer');
    if (!accountSession) return;
    const { orderId } = req.params;
    const existing = state.orders.find((order) => order.id === orderId);
    if (!existing || existing.buyerEmail?.toLowerCase() !== accountSession.email.toLowerCase()) {
      res.status(404).json({ error: 'Pedido no encontrado' });
      return;
    }

    const body = req.body as Partial<Order>;
    if (existing.status !== 'nuevo') {
      res.status(409).json({ error: 'Solo se pueden modificar pedidos nuevos.' });
      return;
    }
    if (body.status && body.status !== 'cancelado') {
      res.status(400).json({ error: 'El comprador solo puede cancelar un pedido nuevo.' });
      return;
    }
    if (body.items && (!Array.isArray(body.items) || body.status)) {
      res.status(400).json({ error: 'Productos del pedido inválidos' });
      return;
    }

    let updatedOrder: Order = { ...existing };
    const stockChanged = Boolean(body.status === 'cancelado' || body.items);
    if (body.status === 'cancelado') {
      updatedOrder = {
        ...existing,
        status: 'cancelado',
        estimatedDelivery: 'Pedido cancelado por el comprador',
      };
      for (const item of existing.items) {
        const stock = state.stockByProductId[item.productId];
        if (stock) {
          state.stockByProductId[item.productId] = {
            ...stock,
            stock: stock.stock + item.quantity,
            updatedAt: Date.now(),
          };
        }
      }
    } else if (body.items) {
      const requestedItems = body.items;
      const requestedByProductId = new Map<string, number>();
      for (const item of requestedItems) {
        if (
          !item ||
          typeof item.productId !== 'string' ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          requestedByProductId.has(item.productId)
        ) {
          res.status(400).json({ error: 'Las cantidades del pedido no son válidas.' });
          return;
        }
        requestedByProductId.set(item.productId, item.quantity);
      }
      if (requestedByProductId.size === 0) {
        res.status(400).json({ error: 'El pedido debe conservar al menos un producto.' });
        return;
      }
      if (requestedByProductId.size > existing.items.length ||
          [...requestedByProductId.keys()].some(
            (productId) => !existing.items.some((item) => item.productId === productId)
          )) {
        res.status(400).json({ error: 'No puedes agregar productos a un pedido existente.' });
        return;
      }
      const updatedItems = existing.items.flatMap((item) => {
        const quantity = requestedByProductId.get(item.productId) || 0;
        return quantity > 0
          ? [{ ...item, quantity, subtotal: item.unitPrice * quantity }]
          : [];
      });
      for (const item of existing.items) {
        const oldQuantity = item.quantity;
        const newQuantity = requestedByProductId.get(item.productId) || 0;
        const stock = state.stockByProductId[item.productId];
        if (!stock && newQuantity !== oldQuantity) {
          res.status(409).json({ error: 'No se pudo verificar el inventario del pedido.' });
          return;
        }
        if (newQuantity > oldQuantity && stock && newQuantity - oldQuantity > stock.stock) {
          res.status(409).json({ error: 'Existencias insuficientes para modificar el pedido.' });
          return;
        }
      }
      for (const item of existing.items) {
        const stock = state.stockByProductId[item.productId];
        if (!stock) continue;
        const newQuantity = requestedByProductId.get(item.productId) || 0;
        state.stockByProductId[item.productId] = {
          ...stock,
          stock: stock.stock + item.quantity - newQuantity,
          updatedAt: Date.now(),
        };
      }
      const subtotal = updatedItems.reduce((sum, item) => sum + item.subtotal, 0);
      const warrantyFee = Math.round(
        updatedItems.reduce(
          (sum, item) =>
            sum +
            (item.warrantyPolicy === 'protection_fee_7_percent'
              ? item.subtotal * 0.07
              : 0),
          0
        )
      );
      updatedOrder = {
        ...existing,
        items: updatedItems,
        subtotal,
        warrantyFee,
        total: subtotal + existing.deliveryCost + warrantyFee,
      };
    }
    state.orders = state.orders.map((order) =>
      order.id === orderId ? updatedOrder : order
    );
    if (updatedOrder.status !== existing.status) {
      state.orderStatusById[orderId] = updatedOrder.status;
    }
    await persistState();
    const producerId = updatedOrder.producerId || updatedOrder.tracking?.producerId;
    if (stockChanged) {
      broadcast({ type: 'products:stock_sync', stockByProductId: state.stockByProductId });
    }
    if (producerId) {
      sendOrderToProducer(producerId, updatedOrder, 'orders:updated');
    }
    broadcastToOrder(updatedOrder, { type: 'orders:updated', order: updatedOrder });
    res.json({
      ok: true,
      order: updatedOrder,
      stockByProductId: state.stockByProductId,
    });
  }));

  app.patch('/api/orders/:orderId/tracking', asyncRoute(async (req, res) => {
    const accountSession = requireAccount(req, res, 'producer');
    if (!accountSession) return;
    const { orderId } = req.params;
    const existing = state.orders.find((order) => order.id === orderId);
    if (
      !existing ||
      (existing.producerId || existing.tracking?.producerId) !== producerIdForAccount(accountSession)
    ) {
      res.status(404).json({ error: 'Pedido no encontrado' });
      return;
    }
    const body = req.body as { tracking?: OrderTracking; status?: OrderStatus };
    if (!body.tracking) {
      res.status(400).json({ error: 'Datos de seguimiento inválidos' });
      return;
    }
    const result = await updateOrderTracking(orderId, body.tracking, body.status);
    if (result.error) {
      res.status(result.error === 'Pedido no encontrado' ? 404 : 409).json({ error: result.error });
      return;
    }
    res.json({ tracking: result.tracking, status: result.status });
  }));

  app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    console.error(`Unhandled request error for ${req.method} ${req.path}.`, error);
    res.status(500).json({ error: 'Ocurrió un error interno. Inténtalo de nuevo.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
        ws: { server },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Mano a Mano server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((error: unknown) => {
  console.error('The Mano a Mano server could not start.', error);
  process.exitCode = 1;
});
