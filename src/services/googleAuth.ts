import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { firebaseAuth, firebaseDb } from './firebase';
import { Driver, ProducerTransferAccount, UserSession } from '../types';
import { apiUrl } from '../utils/api';

function profileRef(uid: string) {
  return doc(firebaseDb, 'users', uid);
}

function toUserSession(data: Record<string, unknown>, user: User): UserSession {
  if (data.role !== 'buyer' && data.role !== 'producer') {
    throw new Error('El perfil de Google no tiene un tipo de cuenta válido.');
  }
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const location = typeof data.location === 'string' ? data.location : '';
  if (!name || !location) {
    throw new Error('El perfil de Google está incompleto. Completa tus datos para continuar.');
  }

  const drivers: Driver[] = Array.isArray(data.drivers)
    ? data.drivers.filter((entry): entry is Driver => {
        if (!entry || typeof entry !== 'object') return false;
        const driver = entry as Record<string, unknown>;
        return typeof driver.id === 'string' &&
          typeof driver.name === 'string' &&
          typeof driver.phone === 'string' &&
          (driver.cedula === undefined || typeof driver.cedula === 'string') &&
          (driver.relationship === undefined ||
            driver.relationship === 'producer' ||
            driver.relationship === 'third_party') &&
          (driver.vehicle === undefined || typeof driver.vehicle === 'string');
      })
    : [];
  const transferAccountData = data.transferAccount;
  const transferAccount: ProducerTransferAccount | undefined =
    transferAccountData &&
    typeof transferAccountData === 'object' &&
    !Array.isArray(transferAccountData) &&
    typeof (transferAccountData as Record<string, unknown>).bankName === 'string' &&
    typeof (transferAccountData as Record<string, unknown>).accountHolder === 'string' &&
    typeof (transferAccountData as Record<string, unknown>).accountNumber === 'string' &&
    ((transferAccountData as Record<string, unknown>).accountType === 'ahorro' ||
      (transferAccountData as Record<string, unknown>).accountType === 'corriente')
      ? transferAccountData as ProducerTransferAccount
      : undefined;

  return {
    isAuthenticated: true,
    role: data.role,
    firebaseUid: user.uid,
    name,
    email: user.email || (typeof data.email === 'string' ? data.email : ''),
    phone: typeof data.phone === 'string' ? data.phone : '',
    location,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    transferAccount: data.role === 'producer' ? transferAccount : undefined,
    ...(data.role === 'producer'
      ? {
          farmName: typeof data.farmName === 'string' ? data.farmName : '',
          hasFreight: data.hasFreight === true,
          usesThirdPartyFreight: data.usesThirdPartyFreight === true,
          freightNote: typeof data.freightNote === 'string' ? data.freightNote : undefined,
          drivers,
        }
      : {}),
  };
}

export async function signInWithGoogle(): Promise<{
  user: User;
  session: UserSession | null;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(firebaseAuth, provider);
  const profileSnapshot = await getDoc(profileRef(result.user.uid));

  return {
    user: result.user,
    session: profileSnapshot.exists()
      ? toUserSession(profileSnapshot.data(), result.user)
      : null,
  };
}

export async function saveGoogleProfile(
  user: User,
  profile: Omit<UserSession, 'isAuthenticated'>
): Promise<UserSession> {
  const session: UserSession = {
    ...profile,
    firebaseUid: user.uid,
    email: user.email || profile.email,
    isAuthenticated: true,
  };
  await setDoc(
    profileRef(user.uid),
    {
      ...session,
      uid: user.uid,
      authProvider: 'google',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return session;
}

export async function exchangeGoogleSessionForBackend(
  profile: UserSession
): Promise<UserSession> {
  const user = firebaseAuth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vuelve a iniciar sesión con Google para continuar.');
  }
  const response = await fetch(apiUrl('/api/auth/google'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: await user.getIdToken(),
      profile,
    }),
  });
  const result = await response.json() as { session?: UserSession; error?: string };
  if (!response.ok || !result.session?.backendToken) {
    throw new Error(result.error || 'No se pudo vincular la cuenta con el backend.');
  }
  return { ...result.session, firebaseUid: user.uid };
}

export async function updateGoogleProfile(session: UserSession): Promise<void> {
  if (!session.firebaseUid) return;
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== session.firebaseUid) {
    throw new Error('La sesión de Google ya no está disponible. Vuelve a iniciar sesión.');
  }
  const {
    isAuthenticated: _isAuthenticated,
    firebaseUid: _firebaseUid,
    backendToken: _backendToken,
    ...profile
  } = session;
  await setDoc(
    profileRef(user.uid),
    {
      ...profile,
      uid: user.uid,
      authProvider: 'google',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function signOutGoogleUser(): Promise<void> {
  if (firebaseAuth.currentUser) {
    await signOut(firebaseAuth);
  }
}

export function getGoogleAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    if (error.code === 'auth/operation-not-allowed') {
      return 'Habilita el proveedor Google en Firebase Authentication para usar esta opción.';
    }
    if (error.code === 'auth/unauthorized-domain') {
      return 'Agrega este dominio a los dominios autorizados de Firebase Authentication.';
    }
    if (error.code === 'permission-denied' || error.code === 'firestore/permission-denied') {
      return 'Firebase no permite leer o guardar el perfil. Revisa las reglas de acceso de Firestore.';
    }
    if (error.code === 'auth/popup-closed-by-user') {
      return 'Se cerró la ventana de Google antes de terminar el acceso.';
    }
    if (error.code === 'auth/popup-blocked') {
      return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo otra vez.';
    }
    if (error.code === 'auth/network-request-failed') {
      return 'No hay conexión con Firebase. Revisa tu conexión a internet e inténtalo de nuevo.';
    }
  }
  return error instanceof Error
    ? error.message
    : 'No se pudo completar el acceso con Google. Inténtalo de nuevo.';
}
