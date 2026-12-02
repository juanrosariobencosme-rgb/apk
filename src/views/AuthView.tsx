import React, { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  CircleHelp,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Sprout,
  Tractor,
  Truck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { DR_PROVINCES, getMunicipalitiesByProvince } from '../data/dominicanLocations';
import { UserRole, UserSession } from '../types';
import {
  formatDominicanPhone,
  isValidDominicanPhone,
  normalizeDominicanPhone,
} from '../utils/phone';
import { apiUrl } from '../utils/api';
import {
  DEMO_BUYER_EMAIL,
  DEMO_BUYER_PASSWORD,
  DEMO_BUYER_SESSION,
  DEMO_PRODUCER_EMAIL,
  DEMO_PRODUCER_PASSWORD,
  DEMO_PRODUCER_SESSION,
} from '../data/demoFixtures';

const REGISTERED_ACCOUNTS_KEY = 'mano_a_mano_accounts_v1';
const REMEMBERED_LOGIN_KEY = 'mano_a_mano_remembered_login_v1';
const PASSWORD_HASH_ITERATIONS = 120_000;
const LOCAL_TEST_ACCOUNTS_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_TEMPORARY_ACCOUNTS === 'true';

async function postAuthRequest(
  path: string,
  body: Record<string, unknown>
): Promise<{ session: UserSession }> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json() as { session?: UserSession; error?: string };
  if (!response.ok || !result.session) {
    throw new Error(result.error || 'No se pudo completar la autenticación.');
  }
  return { session: result.session };
}

interface SavedAccount {
  session: UserSession;
  salt: string;
  passwordHash: string;
}

function readSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(REGISTERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (account): account is SavedAccount =>
        Boolean(account) &&
        typeof account === 'object' &&
        'session' in account &&
        'salt' in account &&
        'passwordHash' in account
    );
  } catch {
    return [];
  }
}

function encodeBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const saltCopy = new Uint8Array(salt.length);
  saltCopy.set(salt);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltCopy.buffer, iterations: PASSWORD_HASH_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return encodeBase64(new Uint8Array(bits));
}

async function loadSavedAccount(
  identifier: string,
  password: string
): Promise<UserSession | null> {
  const normalized = identifier.trim().toLowerCase();
  const account = readSavedAccounts().find(
    ({ session }) =>
      session.email.toLowerCase() === normalized ||
      session.phone.replace(/\D/g, '') === normalized.replace(/\D/g, '')
  );
  if (!account) return null;
  const salt = Uint8Array.from(atob(account.salt), (character) => character.charCodeAt(0));
  const actualHash = await hashPassword(password, salt);
  return actualHash === account.passwordHash ? account.session : null;
}

async function saveAccount(
  session: UserSession,
  password: string
): Promise<boolean> {
  const accounts = readSavedAccounts();
  const email = session.email.trim().toLowerCase();
  const phone = session.phone.replace(/\D/g, '');
  if (accounts.some(
    ({ session: saved }) =>
      saved.email.toLowerCase() === email ||
      saved.phone.replace(/\D/g, '') === phone
  )) {
    return false;
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  accounts.push({
    session,
    salt: encodeBase64(salt),
    passwordHash: await hashPassword(password, salt),
  });
  localStorage.setItem(REGISTERED_ACCOUNTS_KEY, JSON.stringify(accounts));
  return true;
}

interface LocalTestAccount {
  email: string;
  password: string;
  session: UserSession;
}

const LOCAL_TEST_ACCOUNTS: LocalTestAccount[] = LOCAL_TEST_ACCOUNTS_ENABLED
  ? [
      {
        email: DEMO_PRODUCER_EMAIL,
        password: DEMO_PRODUCER_PASSWORD,
        session: DEMO_PRODUCER_SESSION,
      },
      {
        email: DEMO_BUYER_EMAIL,
        password: DEMO_BUYER_PASSWORD,
        session: DEMO_BUYER_SESSION,
      },
    ]
  : [];

async function ensureLocalTestAccounts(): Promise<void> {
  for (const account of LOCAL_TEST_ACCOUNTS) {
    const savedAccounts = readSavedAccounts();
    const savedIndex = savedAccounts.findIndex(
      ({ session }) => session.email.toLowerCase() === account.email.toLowerCase()
    );
    if (savedIndex >= 0) {
      if (
        JSON.stringify(savedAccounts[savedIndex].session) !==
        JSON.stringify(account.session)
      ) {
        savedAccounts[savedIndex] = {
          ...savedAccounts[savedIndex],
          session: account.session,
        };
        localStorage.setItem(
          REGISTERED_ACCOUNTS_KEY,
          JSON.stringify(savedAccounts)
        );
      }
      continue;
    }

    const saved = await saveAccount(account.session, account.password);
    if (!saved) {
      throw new Error(`No se pudo preparar la cuenta local ${account.email}.`);
    }
  }
}

/* ==================== GOOGLE SIGN-IN AND FIRST-LOGIN PROFILE ==================== */
interface GoogleAuthPanelProps {
  onAuthenticate: (session: UserSession) => void;
  defaultRole?: UserRole;
}

const GoogleAuthPanel: React.FC<GoogleAuthPanelProps> = ({
  onAuthenticate,
  defaultRole = 'buyer',
}) => {
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [farmName, setFarmName] = useState('');
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const municipalities = getMunicipalitiesByProvince(province);

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setGoogleError('');
    setRole(defaultRole);
    try {
      const { signInWithGoogle } = await import('../services/googleAuth');
      const result = await signInWithGoogle();
      if (result.session) {
        const { exchangeGoogleSessionForBackend } = await import('../services/googleAuth');
        onAuthenticate(await exchangeGoogleSessionForBackend(result.session));
        return;
      }
      setGoogleUser(result.user);
      setName(result.user.displayName || '');
    } catch (error) {
      const { getGoogleAuthErrorMessage } = await import('../services/googleAuth');
      setGoogleError(getGoogleAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProfileSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!googleUser) return;
    setIsSubmitting(true);
    setGoogleError('');
    if (!isValidDominicanPhone(phone)) {
      setGoogleError('Ingresa un teléfono válido con el formato 000-000-0000.');
      setIsSubmitting(false);
      return;
    }
    const profile: Omit<UserSession, 'isAuthenticated'> =
      role === 'producer'
        ? {
            role,
            name: name.trim(),
            email: googleUser.email || '',
            phone: normalizeDominicanPhone(phone),
            location: `${municipality}, ${province}`,
            farmName: farmName.trim(),
            hasFreight: false,
          }
        : {
            role,
            name: name.trim(),
            email: googleUser.email || '',
            phone: normalizeDominicanPhone(phone),
            location: `${municipality}, ${province}`,
          };
    try {
      const { saveGoogleProfile, exchangeGoogleSessionForBackend } = await import('../services/googleAuth');
      const session = await saveGoogleProfile(googleUser, profile);
      onAuthenticate(await exchangeGoogleSessionForBackend(session));
    } catch (error) {
            const { getGoogleAuthErrorMessage } = await import('../services/googleAuth');
      setGoogleError(getGoogleAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelProfile = async () => {
    setGoogleError('');
    setIsSubmitting(true);
    try {
      const { signOutGoogleUser } = await import('../services/googleAuth');
      await signOutGoogleUser();
      setGoogleUser(null);
    } catch (error) {
      const { getGoogleAuthErrorMessage } = await import('../services/googleAuth');
      setGoogleError(getGoogleAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {!googleUser ? (
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={isSubmitting}
          className="w-full h-12 rounded-xl border border-outline-variant/50 bg-pure-white text-on-surface font-semibold text-sm hover:bg-surface-container-low transition-colors flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer"
        >
          <span className="font-headline font-extrabold text-lg text-[#4285F4]" aria-hidden="true">
            G
          </span>
          {isSubmitting ? 'Conectando con Google…' : 'Continuar con Google'}
        </button>
      ) : (
        <form
          onSubmit={(event) => void handleProfileSubmit(event)}
          className="rounded-2xl border border-primary/15 bg-light-green/35 p-4 sm:p-5 flex flex-col gap-3.5"
        >
          <div>
            <h3 className="font-headline font-bold text-on-surface">
              Completa tu perfil
            </h3>
            <p className="text-xs text-on-surface-variant mt-1">
              {googleUser.email} · elige cómo usarás Mano a Mano.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['buyer', 'producer'] as const).map((nextRole) => (
              <button
                key={nextRole}
                type="button"
                onClick={() => setRole(nextRole)}
                aria-pressed={role === nextRole}
                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  role === nextRole
                    ? 'border-forest-green bg-pure-white text-forest-green'
                    : 'border-outline-variant/50 text-on-surface-variant'
                }`}
              >
                {nextRole === 'producer' ? 'Productor' : 'Comprador'}
              </button>
            ))}
          </div>

          <input
            required
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombre completo"
            aria-label="Nombre completo"
            className="h-11 rounded-xl border border-outline-variant/40 bg-pure-white px-3.5 text-sm outline-none focus:border-forest-green"
          />
          {role === 'producer' && (
            <input
              required
              value={farmName}
              onChange={(event) => setFarmName(event.target.value)}
              placeholder="Nombre de la finca o parcela"
              aria-label="Nombre de la finca o parcela"
              className="h-11 rounded-xl border border-outline-variant/40 bg-pure-white px-3.5 text-sm outline-none focus:border-forest-green"
            />
          )}
          <input
            required
            type="tel"
            inputMode="numeric"
            maxLength={12}
            pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
            autoComplete="tel"
            value={formatDominicanPhone(phone)}
            onChange={(event) => setPhone(formatDominicanPhone(event.target.value))}
            placeholder="000-000-0000"
            aria-label="Teléfono o WhatsApp"
            className="h-11 rounded-xl border border-outline-variant/40 bg-pure-white px-3.5 text-sm outline-none focus:border-forest-green"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              required
              value={province}
              onChange={(event) => {
                setProvince(event.target.value);
                setMunicipality('');
              }}
              aria-label="Provincia"
              className="h-11 rounded-xl border border-outline-variant/40 bg-pure-white px-3 text-sm outline-none focus:border-forest-green"
            >
              <option value="">Selecciona provincia</option>
              {DR_PROVINCES.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              required
              value={municipality}
              onChange={(event) => setMunicipality(event.target.value)}
              disabled={!province}
              aria-label="Municipio"
              className="h-11 rounded-xl border border-outline-variant/40 bg-pure-white px-3 text-sm outline-none focus:border-forest-green disabled:opacity-50"
            >
              <option value="">Selecciona municipio</option>
              {municipalities.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 h-11 rounded-xl bg-forest-green text-pure-white text-sm font-bold hover:bg-primary disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Guardando perfil…' : 'Crear perfil con Google'}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleCancelProfile()}
              className="h-11 rounded-xl px-3 text-sm font-semibold text-on-surface-variant hover:bg-pure-white disabled:opacity-60 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {googleError && (
        <p role="alert" className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs text-error">
          {googleError}
        </p>
      )}
    </div>
  );
};

interface LoginViewProps {
  onAuthenticate: (session: UserSession) => void;
  onGoToRegister: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onAuthenticate,
  onGoToRegister,
}) => {
  const [loginIdentifier, setLoginIdentifier] = useState(
    () => localStorage.getItem(REMEMBERED_LOGIN_KEY) || ''
  );
  const [rememberAccount, setRememberAccount] = useState(
    () => Boolean(localStorage.getItem(REMEMBERED_LOGIN_KEY))
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const authenticate = async (identifier: string, password: string) => {
    setAuthError('');
    setIsSubmitting(true);
    try {
      const localTestAccount = LOCAL_TEST_ACCOUNTS.find(
        (account) => account.email.toLowerCase() === identifier.trim().toLowerCase()
      );
      if (localTestAccount && LOCAL_TEST_ACCOUNTS_ENABLED) {
        await ensureLocalTestAccounts();
        const matched = await loadSavedAccount(identifier, password);
        if (!matched) {
          setAuthError('Los datos de acceso temporal no son válidos.');
          return;
        }
        onAuthenticate({ ...matched, isAuthenticated: true });
      } else {
        const result = await postAuthRequest('/api/auth/login', {
          identifier: identifier.trim(),
          password,
        });
        onAuthenticate(result.session);
      }
      if (rememberAccount) {
        localStorage.setItem(REMEMBERED_LOGIN_KEY, identifier.trim());
      } else {
        localStorage.removeItem(REMEMBERED_LOGIN_KEY);
      }
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'No se pudo validar la cuenta. Inténtalo de nuevo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void authenticate(loginIdentifier, loginPassword);
  };

  const handleTestAccountLogin = (account: LocalTestAccount) => {
    setLoginIdentifier(account.email);
    setLoginPassword(account.password);
    void authenticate(account.email, account.password);
  };

  return (
    <div className="relative w-full flex-1 flex items-center justify-center py-5 sm:py-8">
      <div className="w-full max-w-5xl overflow-hidden rounded-[2rem] border border-outline-variant/30 bg-pure-white shadow-[0_24px_70px_rgba(27,67,50,0.14)] grid lg:grid-cols-[1.02fr_0.98fr]">
        <section className="relative hidden min-h-[690px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#163c2b] via-[#20553a] to-[#39794e] p-10 text-pure-white lg:flex xl:p-12">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-8 -top-4 h-48 w-48 rounded-full border border-white/10" />
          <div className="absolute -bottom-36 -left-20 h-96 w-96 rounded-full bg-white/5" />
          <div className="relative z-10">
            <img
              src="/logo-de-mano-en-mano.jpg"
              alt="De Mano en Mano"
              className="h-24 w-24 rounded-full object-cover ring-4 ring-white/70 shadow-lg"
            />
          </div>
          <div className="relative z-10 max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-white/90">
              <Sprout className="h-4 w-4" />
              CAMPO Y COMUNIDAD
            </span>
            <h2 className="mt-6 font-headline text-4xl font-extrabold leading-tight xl:text-5xl">
              Lo local llega más lejos cuando nos conectamos.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-6 text-white/75">
              Un espacio para que productores y compradores se encuentren, publiquen y gestionen sus pedidos.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <span className="rounded-full bg-white/10 px-3.5 py-2 text-xs font-medium">
                Productores locales
              </span>
              <span className="rounded-full bg-white/10 px-3.5 py-2 text-xs font-medium">
                Compras directas
              </span>
              <span className="rounded-full bg-white/10 px-3.5 py-2 text-xs font-medium">
                República Dominicana
              </span>
            </div>
          </div>
          <p className="relative z-10 text-xs text-white/55">
            De Mano en Mano · Mercado local dominicano
          </p>
        </section>

        <section className="flex flex-col justify-center p-5 sm:p-8 lg:p-10 xl:p-12">
          <div className="mb-6 flex flex-col items-center text-center lg:items-start lg:text-left">
            <img
              src="/logo-de-mano-en-mano.jpg"
              alt="De Mano en Mano"
              className="mb-4 h-20 w-20 rounded-full object-cover ring-4 ring-light-green shadow-sm lg:hidden"
            />
            <span className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-leaf-green">
              <Shield className="h-3.5 w-3.5" />
              Tu comunidad, en un solo lugar
            </span>
            <p className="mt-1 text-sm leading-5 text-on-surface-variant">
              Inicia sesión para continuar con tus pedidos y publicaciones.
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-identifier" className="text-xs font-semibold text-on-surface">
                Correo electrónico o teléfono
              </label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 h-4 w-4 text-on-surface-variant" />
                <input
                  id="login-identifier"
                  name="username"
                  type="text"
                  required
                  autoComplete="username"
                  value={loginIdentifier}
                  onChange={(event) => setLoginIdentifier(event.target.value)}
                  placeholder="Correo o teléfono registrado"
                  className="h-12 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low pl-10 pr-4 text-sm text-on-surface outline-none transition focus:border-forest-green focus:bg-pure-white focus:ring-4 focus:ring-forest-green/10"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-password" className="text-xs font-semibold text-on-surface">
                Contraseña
              </label>
              <div className="relative flex items-center">
                <Lock className="absolute left-3.5 h-4 w-4 text-on-surface-variant" />
                <input
                  id="login-password"
                  name="password"
                  type={showLoginPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Escribe tu contraseña"
                  className="h-12 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low pl-10 pr-12 text-sm text-on-surface outline-none transition focus:border-forest-green focus:bg-pure-white focus:ring-4 focus:ring-forest-green/10"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPwd((visible) => !visible)}
                  className="absolute right-2.5 rounded-lg p-2 text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface cursor-pointer"
                  aria-label={showLoginPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showLoginPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberAccount}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setRememberAccount(checked);
                  if (!checked) localStorage.removeItem(REMEMBERED_LOGIN_KEY);
                }}
                className="mt-0.5 h-4 w-4 accent-forest-green"
              />
              <span>
                <span className="block font-semibold text-on-surface">
                  Recordar correo o teléfono
                </span>
              </span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest-green text-sm font-bold text-pure-white shadow-[0_8px_18px_rgba(27,67,50,0.2)] transition hover:-translate-y-0.5 hover:bg-primary disabled:translate-y-0 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Validando…' : 'Iniciar sesión'}
              {!isSubmitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {authError && (
            <p role="alert" className="mt-3 rounded-xl bg-error-container px-3.5 py-2.5 text-sm text-error">
              {authError}
            </p>
          )}

          <div className="my-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wide text-outline">
            <span className="h-px flex-1 bg-outline-variant/50" />
            o continúa con
            <span className="h-px flex-1 bg-outline-variant/50" />
          </div>
          <GoogleAuthPanel onAuthenticate={onAuthenticate} />

          {LOCAL_TEST_ACCOUNTS_ENABLED && (
            <section className="mt-5 rounded-2xl border border-dashed border-leaf-green/50 bg-light-green/25 p-4">
              <div className="mb-3 flex items-start gap-2">
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-forest-green" />
                <div>
                  <h2 className="text-xs font-bold text-forest-green">Cuentas de demostración</h2>
                  <p className="mt-0.5 text-[11px] leading-4 text-on-surface-variant">
                    Usa datos ficticios. Los cambios se guardan en este dispositivo y no se sincronizan entre teléfonos.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {LOCAL_TEST_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => handleTestAccountLogin(account)}
                    disabled={isSubmitting}
                    className="rounded-xl border border-white bg-pure-white px-3 py-2.5 text-left transition hover:border-leaf-green disabled:opacity-60 cursor-pointer"
                  >
                    <span className="block text-xs font-bold text-on-surface">
                      {account.session.role === 'producer' ? 'Productor' : 'Comprador'}
                    </span>
                    <span className="mt-1 block break-all text-[10px] leading-4 text-on-surface-variant">
                      {account.email}<br />{account.password}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-outline-variant/30 pt-4 text-sm lg:justify-start">
            <span className="text-on-surface-variant">¿Todavía no tienes cuenta?</span>
            <button
              type="button"
              onClick={onGoToRegister}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-forest-green transition hover:bg-light-green cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Crear cuenta
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

/* ==================== DEDICATED REGISTER VIEW ==================== */
interface RegisterViewProps {
  onAuthenticate: (session: UserSession) => void;
  onGoToLogin: () => void;
}

export const RegisterView: React.FC<RegisterViewProps> = ({
  onAuthenticate,
  onGoToLogin,
}) => {
  const [role, setRole] = useState<UserRole>('producer');
  const [name, setName] = useState('');
  const [farmName, setFarmName] = useState('');
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hasFreight, setHasFreight] = useState(false);
  const [usesThirdPartyFreight, setUsesThirdPartyFreight] = useState(false);
  const [freightNote, setFreightNote] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [authError, setAuthError] = useState('');

  const municipalities = getMunicipalitiesByProvince(province);

  const handleProvinceChange = (newProv: string) => {
    setProvince(newProv);
    setMunicipality('');
  };

  const getStrength = (val: string) => {
    if (!val) return { score: 0, label: 'Mínimo 8 caracteres', color: 'text-on-surface-variant' };
    let score = 0;
    if (val.length >= 6) score++;
    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val) && /[0-9]/.test(val)) score++;
    if (/[^A-Za-z0-9]/.test(val)) score++;
    if (score <= 1) return { score: 1, label: 'Seguridad básica', color: 'text-warm-orange' };
    if (score === 2) return { score: 2, label: 'Aceptable', color: 'text-warm-orange' };
    if (score === 3) return { score: 3, label: 'Buena seguridad', color: 'text-leaf-green' };
    return { score: 4, label: '¡Contraseña muy segura!', color: 'text-forest-green' };
  };

  const strength = getStrength(password);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!isValidDominicanPhone(phone)) {
      setAuthError('Ingresa un teléfono válido con el formato 000-000-0000.');
      return;
    }
    if (password.length < 8) {
      setAuthError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (!acceptedTerms || !province || !municipality) {
      setAuthError('Completa los campos obligatorios y acepta los términos.');
      return;
    }
    const formattedLocation = `${municipality}, ${province}`;
    const newSession: UserSession =
      role === 'producer'
        ? {
            isAuthenticated: true,
            role: 'producer',
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: normalizeDominicanPhone(phone),
            location: formattedLocation,
            farmName: farmName.trim(),
            hasFreight,
            usesThirdPartyFreight: !hasFreight && usesThirdPartyFreight,
            freightNote: hasFreight || (!hasFreight && usesThirdPartyFreight) ? freightNote.trim() : undefined,
          }
        : {
            isAuthenticated: true,
            role: 'buyer',
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: normalizeDominicanPhone(phone),
            location: formattedLocation,
          };
    try {
      const result = await postAuthRequest('/api/auth/register', {
        profile: newSession,
        password,
      });
      onAuthenticate(result.session);
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'No se pudo crear la cuenta. Inténtalo de nuevo.'
      );
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto flex flex-col gap-4 py-2 sm:py-4">
      {/* Brand Header con logo oficial */}
      <div className="flex flex-col items-center text-center">
        <img
          src="/logo-de-mano-en-mano.jpg"
          alt="De Mano en Mano Marketplace"
          className="mb-2 h-20 w-20 rounded-full object-cover ring-4 ring-light-green shadow-sm"
        />
        <h1 className="text-xl sm:text-2xl font-headline font-extrabold text-on-surface tracking-tight">
          Únete a Mano a Mano
        </h1>
        <p className="text-xs md:text-sm text-on-surface-variant mt-1">
          El mercado agrícola directo y justo de la República Dominicana
        </p>
      </div>

      {/* Role Selector */}
      <div>
        <label className="text-xs font-headline font-bold text-on-surface-variant block mb-2">
          Selecciona tu perfil en la plataforma
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRole('producer')}
            className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer ${
              role === 'producer'
                ? 'border-forest-green bg-light-green/30 shadow-xs'
                : 'border-outline-variant/50 bg-pure-white hover:border-forest-green/40'
            }`}
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  role === 'producer'
                    ? 'bg-forest-green text-light-green'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                <Tractor className="w-5 h-5" />
              </div>
              {role === 'producer' && (
                <CheckCircle2 className="w-5 h-5 text-forest-green" />
              )}
            </div>
            <div>
              <p className="font-headline font-bold text-sm text-forest-green">
                Soy Productor
              </p>
              <p className="text-[11px] leading-4 text-on-surface-variant mt-0.5">
                Vendo cosechas y productos directamente
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRole('buyer')}
            className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer ${
              role === 'buyer'
                ? 'border-forest-green bg-light-green/30 shadow-xs'
                : 'border-outline-variant/50 bg-pure-white hover:border-forest-green/40'
            }`}
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  role === 'buyer'
                    ? 'bg-forest-green text-light-green'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                <ShoppingCart className="w-5 h-5" />
              </div>
              {role === 'buyer' && (
                <CheckCircle2 className="w-5 h-5 text-forest-green" />
              )}
            </div>
            <div>
              <p className="font-headline font-bold text-sm text-on-surface">
                Soy Comprador
              </p>
              <p className="text-[11px] leading-4 text-on-surface-variant mt-0.5">
                Compro cosechas al por mayor o detalle
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Registration Form */}
      <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3.5">
        {authError && (
          <p role="alert" className="text-sm text-error">
            {authError}
          </p>
        )}
        <div className="flex flex-col gap-1">
          <label className="text-xs font-headline font-semibold text-on-surface">
            Nombre completo
          </label>
          <div className="relative flex items-center">
            <BadgeCheck className="w-4 h-4 text-on-surface-variant absolute left-3.5" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Escribe tu nombre completo"
              className="w-full h-11 bg-surface-container-low pl-10 pr-4 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
            />
          </div>
        </div>

        {role === 'producer' && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-headline font-semibold text-on-surface">
              Nombre de tu finca o parcela
            </label>
            <div className="relative flex items-center">
              <Sprout className="w-4 h-4 text-on-surface-variant absolute left-3.5" />
              <input
                type="text"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder="Escribe el nombre de tu finca"
                className="w-full h-11 bg-surface-container-low pl-10 pr-4 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
              />
            </div>
          </div>
        )}

        {/* Provincia & Subprovincia / Municipio (All 32 provinces) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-headline font-semibold text-on-surface">
              Provincia
            </label>
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none" />
              <select
                value={province}
                onChange={(e) => handleProvinceChange(e.target.value)}
                required
                className="w-full h-11 bg-surface-container-low pl-10 pr-3 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green outline-none"
              >
                <option value="">Selecciona una provincia</option>
                {DR_PROVINCES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-headline font-semibold text-on-surface">
              Municipio / Subprovincia
            </label>
            <div className="relative flex items-center">
              <Building2 className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none" />
              <select
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                required
                disabled={!province}
                className="w-full h-11 bg-surface-container-low pl-10 pr-3 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green outline-none"
              >
                <option value="">Selecciona un municipio</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-headline font-semibold text-on-surface">
            Correo electrónico
          </label>
          <div className="relative flex items-center">
            <Mail className="w-4 h-4 text-on-surface-variant absolute left-3.5" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ejemplo@productor.do"
              className="w-full h-11 bg-surface-container-low pl-10 pr-4 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-headline font-semibold text-on-surface">
            Teléfono / WhatsApp
          </label>
          <div className="relative flex items-center">
            <Phone className="w-4 h-4 text-on-surface-variant absolute left-3.5" />
            <input
              type="tel"
              required
              inputMode="numeric"
              maxLength={12}
              pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
              autoComplete="tel"
              value={formatDominicanPhone(phone)}
              onChange={(e) => setPhone(formatDominicanPhone(e.target.value))}
              placeholder="000-000-0000"
              className="w-full h-11 bg-surface-container-low pl-10 pr-4 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
            />
          </div>
        </div>

        {/* Disponibilidad de Flete (solo para productores) */}
        {role === 'producer' && (
          <div className="flex flex-col gap-2">
            <label className="text-xs font-headline font-semibold text-on-surface">
              ¿Cuenta con servicio de flete?
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setHasFreight(true);
                  setUsesThirdPartyFreight(false);
                }}
                className={`h-11 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  hasFreight
                    ? 'border-forest-green bg-light-green/45 text-forest-green'
                    : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                }`}
              >
                <Truck className="w-4 h-4" />
                <span>Sí, tengo flete</span>
              </button>
              <button
                type="button"
                onClick={() => setHasFreight(false)}
                className={`h-11 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  !hasFreight
                    ? 'border-forest-green bg-surface-container text-on-surface'
                    : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                }`}
              >
                <span>No tengo flete</span>
              </button>
            </div>
            {!hasFreight && (
              <button
                type="button"
                onClick={() => setUsesThirdPartyFreight((current) => !current)}
                className={`h-11 rounded-xl border text-xs font-semibold cursor-pointer ${
                  usesThirdPartyFreight
                    ? 'border-forest-green bg-light-green/45 text-forest-green'
                    : 'border-outline-variant/40 bg-surface-container-low text-on-surface'
                }`}
              >
                {usesThirdPartyFreight ? 'Flete de tercero agregado' : 'Agregar flete de tercero'}
              </button>
            )}
            {(hasFreight || usesThirdPartyFreight) && (
              <input
                type="text"
                value={freightNote}
                onChange={(e) => setFreightNote(e.target.value)}
                placeholder={hasFreight ? 'Ej. Entregas en camión propio en todo el Cibao' : 'Ej. Flete externo hacia Santiago y Santo Domingo'}
                className="w-full h-10 bg-surface-container-low px-3.5 rounded-xl text-xs text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
              />
            )}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <div className="flex justify-between items-center text-xs">
            <label className="font-headline font-semibold text-on-surface">
              Crea tu contraseña
            </label>
            <span className={`font-medium ${strength.color}`}>
              {strength.label}
            </span>
          </div>
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 text-on-surface-variant absolute left-3.5" />
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 bg-surface-container-low pl-10 pr-11 rounded-xl text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-3 text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
              aria-label="Mostrar contraseña"
            >
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-1">
            {[1, 2, 3, 4].map((bar) => (
              <div
                key={bar}
                className={`h-1 rounded-full transition-colors ${
                  strength.score >= bar
                    ? strength.score >= 3
                      ? 'bg-leaf-green'
                      : 'bg-warm-orange'
                    : 'bg-outline-variant/40'
                }`}
              />
            ))}
          </div>
        </div>

        <label className="flex items-start gap-2.5 mt-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            required
            className="mt-0.5 rounded text-forest-green accent-forest-green w-4 h-4"
          />
          <span className="text-xs text-on-surface-variant leading-4">
            Confirmo que los datos suministrados son correctos y autorizo su uso para gestionar mi cuenta.
          </span>
        </label>

        <button
          type="submit"
          className="w-full py-3 bg-forest-green text-pure-white rounded-xl font-headline font-bold text-sm hover:bg-primary transition-colors flex flex-col items-center justify-center shadow-sm mt-1 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span>
              {role === 'producer'
                ? 'Crear Cuenta de Productor'
                : 'Crear Cuenta de Comprador'}
            </span>
            <UserCheck className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-normal text-light-green/90 mt-0.5">
            Acceso inmediato a tu panel principal
          </span>
        </button>
      </form>

      <div className="my-1 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wide text-outline">
        <span className="h-px flex-1 bg-outline-variant/50" />
        o regístrate con
        <span className="h-px flex-1 bg-outline-variant/50" />
      </div>
      <GoogleAuthPanel
        key={role}
        defaultRole={role}
        onAuthenticate={onAuthenticate}
      />

      <p className="text-center text-xs text-on-surface-variant">
        Las cuentas con contraseña se guardan en este navegador. Google usa Firebase.
      </p>

      {/* Enlace de retorno al Login */}
      <div className="flex justify-center items-center gap-1.5 text-sm">
        <span className="text-on-surface-variant">¿Ya tienes una cuenta?</span>
        <button
          type="button"
          onClick={onGoToLogin}
          className="font-headline font-bold text-leaf-green hover:underline cursor-pointer"
        >
          Inicia sesión aquí
        </button>
      </div>

      {/* Community Guarantee Card */}
      <div className="bg-surface-container-low border border-outline-variant/30 p-4 rounded-2xl flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-light-green/70 text-forest-green flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm font-headline font-bold text-forest-green">
            Publicaciones reales
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5 leading-4">
            El catálogo mostrará los productos que publiquen los productores registrados.
          </p>
        </div>
      </div>
    </div>
  );
};
