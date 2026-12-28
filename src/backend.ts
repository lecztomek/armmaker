import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager, setDoc } from 'firebase/firestore';

export const COLLECTIONS = ['exercises', 'blocks', 'workouts', 'settings', 'photos'] as const;
export type Col = (typeof COLLECTIONS)[number];
export type Doc = { id: string };
export interface User { uid: string; name: string; email?: string }
export interface Backend {
  onUser(cb: (u: User | null) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  subscribe(uid: string, col: Col, cb: (docs: Doc[]) => void, err: (e: Error) => void): () => void;
  set(uid: string, col: Col, d: Doc): Promise<void>;
  remove(uid: string, col: Col, id: string): Promise<void>;
}

function firebaseBackend(): Backend {
  // Not secret: access is guarded by firestore.rules.
  const app = initializeApp({
    apiKey: 'AIzaSyA1fzN43M8lm51JG-PfLoFmgGUdKoOG-ec',
    authDomain: 'armmaker-9e001.firebaseapp.com',
    projectId: 'armmaker-9e001',
    storageBucket: 'armmaker-9e001.firebasestorage.app',
    messagingSenderId: '858507267644',
    appId: '1:858507267644:web:7ba3ff943370ecebcbbd39',
  });
  const auth = getAuth(app);
  auth.languageCode = 'pl';
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  });
  return {
    onUser: (cb) => void onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, name: u.displayName || u.email || 'Konto Google', email: u.email ?? '' })),
    signIn: async () => void (await signInWithPopup(auth, new GoogleAuthProvider())),
    signOut: () => signOut(auth),
    subscribe: (uid, col, cb, err) =>
      onSnapshot(collection(db, 'users', uid, col), (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }))), err),
    set: (uid, col, d) => setDoc(doc(db, 'users', uid, col, d.id), d),
    remove: (uid, col, id) => deleteDoc(doc(db, 'users', uid, col, id)),
  };
}

/** `?demo`: data stays in this browser only; for trying the app out and for automated checks. */
function demoBackend(): Backend {
  const read = (col: Col): Doc[] => JSON.parse(localStorage.getItem(`demo-${col}`) ?? '[]');
  const write = (col: Col, docs: Doc[]) => localStorage.setItem(`demo-${col}`, JSON.stringify(docs));
  return {
    onUser: (cb) => cb({ uid: 'demo', name: 'Demo', email: 'dane tylko w tej przeglądarce' }),
    signIn: async () => {},
    signOut: async () => { location.href = location.pathname; },
    subscribe: (_u, col, cb) => { cb(read(col)); return () => {}; },
    set: async (_u, col, d) => write(col, [...read(col).filter((x) => x.id !== d.id), d]),
    remove: async (_u, col, id) => write(col, read(col).filter((x) => x.id !== id)),
  };
}

export const isDemo = new URLSearchParams(location.search).has('demo');
export const backend = isDemo ? demoBackend() : firebaseBackend();
