import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

const app = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: appletConfig.apiKey,
      authDomain: appletConfig.authDomain,
      projectId: appletConfig.projectId,
      appId: appletConfig.appId,
      storageBucket: appletConfig.storageBucket,
      messagingSenderId: appletConfig.messagingSenderId,
      measurementId: appletConfig.measurementId || undefined,
    });

export const firebaseAuth = getAuth(app);
export const firebaseDb = getFirestore(app, appletConfig.firestoreDatabaseId);
