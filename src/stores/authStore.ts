import { create } from 'zustand';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from '@/src/lib/firebase';
import { ensureUserProfileAndBootstrap } from '@/src/lib/firestoreDb';
import type { Address, User } from '@/src/types/domain';

function mapFirebaseAuthError(err: unknown): Error {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '');
    switch (code) {
      case 'auth/operation-not-allowed':
        return new Error(
          'O login por E-mail/Senha ainda não foi ativado no Firebase Console (Authentication > Sign-in method).'
        );
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new Error(
          'E-mail ou senha incorretos. Se ainda não criou esta conta, use a aba "Criar Conta".'
        );
      case 'auth/email-already-in-use':
        return new Error('Este e-mail já possui conta cadastrada. Tente entrar ou recuperar a senha.');
      case 'auth/weak-password':
        return new Error('A senha deve ter pelo menos 6 caracteres.');
      case 'auth/invalid-email':
        return new Error('Informe um endereço de e-mail válido.');
      case 'auth/too-many-requests':
        return new Error('Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.');
      case 'auth/popup-closed-by-user':
        return new Error('Login com Google cancelado.');
      default:
        break;
    }
  }
  return err instanceof Error ? err : new Error('Não foi possível autenticar.');
}

interface AuthState {
  authReady: boolean;
  user: User | null;
  emailVerified: boolean;
  addresses: Address[];
  guestOrderIds: string[];
  setAuthReady: (ready: boolean) => void;
  setSession: (user: User | null, addresses?: Address[], emailVerified?: boolean) => void;
  updateUser: (user: User) => void;
  setAddresses: (addresses: Address[]) => void;
  addGuestOrderId: (id: string) => void;
  loginWithGoogle: () => Promise<User>;
  loginWithEmail: (email: string, password: string) => Promise<{ user: User; emailVerified: boolean }>;
  registerWithEmail: (
    nome: string,
    email: string,
    password: string
  ) => Promise<{ user: User; emailVerified: boolean }>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<{ user: User | null; emailVerified: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  authReady: false,
  user: null,
  emailVerified: true,
  addresses: [],
  guestOrderIds: [],
  setAuthReady: (authReady) => set({ authReady }),
  setSession: (user, addresses = [], emailVerified = true) =>
    set({ user, addresses, emailVerified, authReady: true }),
  updateUser: (user) => set({ user }),
  setAddresses: (addresses) => set({ addresses }),
  addGuestOrderId: (id) =>
    set((state) => ({
      guestOrderIds: state.guestOrderIds.includes(id)
        ? state.guestOrderIds
        : [id, ...state.guestOrderIds],
    })),
  loginWithGoogle: async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const { user, addresses } = await ensureUserProfileAndBootstrap(cred.user);
      if (user.bloqueado) {
        await signOut(auth);
        throw new Error('Esta conta foi bloqueada pelo administrador.');
      }
      set({ user, addresses, emailVerified: cred.user.emailVerified, authReady: true });
      return user;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  loginWithEmail: async (email, password) => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const { user, addresses } = await ensureUserProfileAndBootstrap(cred.user);
      if (user.bloqueado) {
        await signOut(auth);
        throw new Error('Esta conta foi bloqueada pelo administrador.');
      }
      set({ user, addresses, emailVerified: cred.user.emailVerified, authReady: true });
      return { user, emailVerified: cred.user.emailVerified };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  registerWithEmail: async (nome, email, password) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (nome.trim()) {
        await updateProfile(cred.user, { displayName: nome.trim() });
      }
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
      }
      const { user, addresses } = await ensureUserProfileAndBootstrap(cred.user);
      set({ user, addresses, emailVerified: cred.user.emailVerified, authReady: true });
      return { user, emailVerified: cred.user.emailVerified };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  resendVerificationEmail: async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('Nenhuma sessão ativa encontrada.');
    try {
      await sendEmailVerification(current);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  refreshVerificationStatus: async () => {
    const current = auth.currentUser;
    if (!current) return { user: null, emailVerified: false };
    try {
      await current.reload();
      await current.getIdToken(true);
      const { user, addresses } = await ensureUserProfileAndBootstrap(current);
      if (user.bloqueado) {
        await signOut(auth);
        throw new Error('Esta conta foi bloqueada pelo administrador.');
      }
      set({ user, addresses, emailVerified: current.emailVerified, authReady: true });
      return { user, emailVerified: current.emailVerified };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  sendPasswordReset: async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
  logout: async () => {
    await signOut(auth);
    set({ user: null, emailVerified: true, addresses: [], authReady: true });
  },
}));
