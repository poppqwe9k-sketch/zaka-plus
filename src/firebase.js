import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';
import firebaseConfigFile from '../firebase-applet-config.json';
import { resolveFirebaseConfig, resolveFirestoreDatabaseId } from './utils/firebaseConfig.js';
import { isFirestoreOfflineError } from './utils/firestoreResilience.js';

const viteEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const firebaseConfig = resolveFirebaseConfig(firebaseConfigFile, viteEnv);

const app = initializeApp(firebaseConfig);
const databaseId = resolveFirestoreDatabaseId(firebaseConfig);

export const resolvedFirebaseConfig = firebaseConfig;
export const resolvedFirestoreDatabaseId = databaseId || '(default)';

function createFirestoreClient(firebaseApp, dbId) {
  const isBrowser = typeof window !== 'undefined';
  const transportSettings = isBrowser
    ? {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
        ignoreUndefinedProperties: true
      }
    : { ignoreUndefinedProperties: true };

  if (isBrowser) {
    try {
      const persistentSettings = {
        ...transportSettings,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      };
      return dbId
        ? initializeFirestore(firebaseApp, persistentSettings, dbId)
        : initializeFirestore(firebaseApp, persistentSettings);
    } catch {
      // Fallback to memory cache if IndexedDB is unavailable in restricted iframes/private tabs.
    }
  }

  try {
    const fallbackSettings = {
      ...transportSettings,
      ...(isBrowser ? { localCache: memoryLocalCache() } : {})
    };
    return dbId
      ? initializeFirestore(firebaseApp, fallbackSettings, dbId)
      : initializeFirestore(firebaseApp, fallbackSettings);
  } catch {
    return dbId
      ? getFirestore(firebaseApp, dbId)
      : getFirestore(firebaseApp);
  }
}

export const db = createFirestoreClient(app, databaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function ensureFirestoreOnline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    await enableNetwork(db);
    return true;
  } catch {
    return false;
  }
}

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await probe();
  } catch (error) {
    if (!isFirestoreOfflineError(error)) {
      return;
    }
    const reconnected = await ensureFirestoreOnline();
    if (reconnected) {
      try {
        await probe();
        return;
      } catch (retryError) {
        if (!isFirestoreOfflineError(retryError)) {
          return;
        }
      }
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}
