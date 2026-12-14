import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '@/src/lib/firebase';
import { ensureUserProfileAndBootstrap } from '@/src/lib/firestoreDb';
import { useAuthStore } from '@/src/stores/authStore';
import { applyThemeClass, useThemeStore } from '@/src/stores/themeStore';
import { ErrorBoundary } from '@/src/components/ui/ErrorBoundary';
import { ToastProvider } from '@/src/components/ui/Toast';
import { OfflineIndicator } from '@/src/components/pwa/OfflineIndicator';
import { CartDrawer } from '@/src/components/layout/CartDrawer';

import { HomePage } from '@/src/features/customer/HomePage';
import { StorePage } from '@/src/features/customer/StorePage';
import { CheckoutPage } from '@/src/features/customer/CheckoutPage';
import { OrdersPage } from '@/src/features/customer/OrdersPage';
import { OrderTrackingPage } from '@/src/features/customer/OrderTrackingPage';
import { AuthPage } from '@/src/features/customer/AuthPage';
import { ProfilePage } from '@/src/features/customer/ProfilePage';

import { AdminLayout } from '@/src/features/admin/AdminLayout';
import { DashboardPage } from '@/src/features/admin/DashboardPage';
import { MenuBuilderPage } from '@/src/features/admin/MenuBuilderPage';
import { OrdersManagementPage } from '@/src/features/admin/OrdersManagementPage';
import { StoresAdminPage } from '@/src/features/admin/StoresAdminPage';
import { CategoriesAdminPage } from '@/src/features/admin/CategoriesAdminPage';
import { UsersAdminPage } from '@/src/features/admin/UsersAdminPage';
import { SettingsAdminPage } from '@/src/features/admin/SettingsAdminPage';

export default function App() {
  const dark = useThemeStore((s) => s.dark);
  const setSession = useAuthStore((s) => s.setSession);
  const setAuthReady = useAuthStore((s) => s.setAuthReady);

  useEffect(() => {
    applyThemeClass(dark);
  }, [dark]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setSession(null, []);
        return;
      }
      try {
        const { user, addresses } = await ensureUserProfileAndBootstrap(fbUser);
        if (user.bloqueado) {
          await signOut(auth);
          setSession(null, []);
          return;
        }
        setSession(user, addresses, fbUser.emailVerified);
      } catch (err) {
        console.error('Erro ao inicializar perfil no Firebase:', err);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [setSession, setAuthReady]);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <OfflineIndicator />
          <CartDrawer />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/loja/:slug" element={<StorePage menuOnly />} />
            <Route path="/cardapio/:slug" element={<StorePage menuOnly />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/pedidos" element={<OrdersPage />} />
            <Route path="/pedidos/:id" element={<OrderTrackingPage />} />
            <Route path="/entrar" element={<AuthPage />} />
            <Route path="/perfil" element={<ProfilePage />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="cardapio" element={<MenuBuilderPage />} />
              <Route path="pedidos" element={<OrdersManagementPage />} />
              <Route path="lojas" element={<StoresAdminPage />} />
              <Route path="categorias" element={<CategoriesAdminPage />} />
              <Route path="usuarios" element={<UsersAdminPage />} />
              <Route path="configuracoes" element={<SettingsAdminPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  );
}
