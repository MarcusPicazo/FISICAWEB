import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ADMIN_EMAIL, auth, googleProvider, useEmulators } from './firebase';

// Solo con el Emulator Suite: permite a las pruebas automáticas iniciar sesión sin ventana emergente.
if (useEmulators) {
  (window as any).__testSignIn = (email: string) => signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: email.replace(/\W/g, ''), email, email_verified: true }),
  ));
}

interface AuthState { user: User | null; isAdmin: boolean; ready: boolean; signIn: () => Promise<void>; signOut: () => Promise<void>; }
const Ctx = createContext<AuthState>({ user: null, isAdmin: false, ready: false, signIn: async () => {}, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); }), []);
  // Comprobación solo de interfaz: la seguridad real está en firestore.rules y storage.rules.
  const isAdmin = !!user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL;
  return (
    <Ctx.Provider value={{
      user, isAdmin, ready,
      signIn: async () => { await signInWithPopup(auth, googleProvider); },
      signOut: () => signOut(auth),
    }}>{children}</Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
