import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Layout } from './components/layout/Layout';
import { GlobalAlerts } from './components/GlobalAlerts';
import { GlobalTruncatedTooltip } from './components/common/GlobalTruncatedTooltip';
import { Dashboard } from './pages/Dashboard';
import { WorkOrdersPage } from './pages/WorkOrders';
import { AssetsPage } from './pages/Assets';
import { PurchaseOrdersPage } from './pages/PurchaseOrders';
import { PreventiveMaintenancePage } from './pages/PreventiveMaintenance';
import { PreventiveMaintenanceDetailPage } from './pages/PreventiveMaintenanceDetail';
import { AssetDetailPage } from './pages/AssetDetailPage';
import { FilesPage } from './pages/Files';
import { ChecklistsPage } from './pages/Checklists';
import { ShiftsPage } from './pages/Shifts';
import { PeoplePage } from './pages/People';
import { AuditLogPage } from './pages/AuditLog';
import { AcceptInvitationPage } from './pages/AcceptInvitation';
import { InventoryPage } from './pages/Inventory';
import { VendorsPage } from './pages/Vendors';
import { VendorDetailPage } from './pages/VendorDetailPage';
import { CustomersPage } from './pages/Customers';
import { Scheduler } from './pages/Scheduler';
import { LoginPage } from './pages/Login';
import { ForgotPasswordPage } from './pages/ForgotPassword';
import { ResetPasswordPage } from './pages/ResetPassword';
import { LocationsPage } from './pages/Locations';
import { LocationDetailPage } from './pages/LocationDetailPage';
import { RequestsPage } from './pages/Requests';
import { MetersPage } from './pages/Meters';
import { AnalyticsPage } from './pages/Analytics';
import { RegisterPage } from './pages/Register';
import { LandingPage } from './pages/LandingPage';
import { MaintenanceScreen } from './pages/MaintenanceScreen';
import { PublicRequestPortal } from './pages/PublicRequestPortal';
import { SharedOrders } from './pages/SharedOrders';
import { VendorWorkOrderView } from './pages/VendorWorkOrderView';
import { SettingsPage } from './pages/Settings';
import { SsoCallbackPage } from './pages/SsoCallback';
import { Workflows } from './pages/Settings/Workflows';
import { CreateAssetPage } from './pages/CreateAsset';
import { NotificationsPage } from './pages/Notifications';
import { JoinPage } from './pages/Join';
import { MobileScanner } from './pages/MobileScanner';
import { useThemeStore } from './store/useThemeStore';
import { DEFAULT_ACCENT, isAccent } from './constants/theme';
import { OfflineSyncProvider } from './contexts/OfflineSyncContext';
import { usePushNotifications } from './hooks/usePushNotifications';
import { PWAUpdateNotification } from './components/PWAUpdateNotification';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { RequireSystemAdmin } from './components/RequireSystemAdmin';
import { SuperAdminLayout } from './features/super-admin/routes/SuperAdminLayout';
import { OverviewPage } from './features/super-admin/routes/OverviewPage';
import { OrganizationsPage } from './features/super-admin/routes/OrganizationsPage';
import { OrganizationDetailPage } from './features/super-admin/routes/OrganizationDetailPage';
import { UsersPage } from './features/super-admin/routes/UsersPage';
import { AuditLogPage as SuperAdminAuditLogPage } from './features/super-admin/routes/AuditLogPage';
import { FeatureFlagsPage } from './features/super-admin/routes/FeatureFlagsPage';
import { ImpersonationBanner } from './components/ImpersonationBanner';
import { SystemHealthPage } from './features/super-admin/routes/SystemHealthPage';
import { BroadcastsPage } from './features/super-admin/routes/BroadcastsPage';
import { SubscriptionsPage } from './features/super-admin/routes/SubscriptionsPage';
import { SystemSettingsPage } from './features/super-admin/routes/SystemSettingsPage';
import { SecurityDashboardPage } from './features/super-admin/routes/SecurityDashboardPage';
import { SystemLogsPage } from './features/super-admin/routes/SystemLogsPage';
import { DataManagementPage } from './features/super-admin/routes/DataManagementPage';
import { SupportPage } from './features/super-admin/routes/SupportPage';
import { InternalToolsPage } from './features/super-admin/routes/InternalToolsPage';

function App() {
  const { theme, accentColor } = useThemeStore();
  const { subscribeToPush } = usePushNotifications();

  // Force re-apply theme on initial mount to sync CSS variables
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    // An accent that is no longer offered falls back to the brand Cobalt Royal Blue
    const resolvedAccent = isAccent(accentColor) ? accentColor : DEFAULT_ACCENT;
    document.documentElement.style.setProperty('--primary-raw', resolvedAccent);

    // Subscribe to push notifications if logged in
    const token = localStorage.getItem('token');
    if (token) {
      subscribeToPush();
    }
  }, [theme, accentColor, subscribeToPush]);

  return (
    <OfflineSyncProvider>
      <ErrorBoundary>
        <PWAUpdateNotification />
        <BrowserRouter>
          <ImpersonationBanner />
          <Toaster position="top-right" reverseOrder={false} />
          <GlobalAlerts />
          <GlobalTruncatedTooltip />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
            <Route path="/sso-callback" element={<SsoCallbackPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/report-issue/:orgId" element={<PublicRequestPortal />} />
            <Route path="/portal/:slug" element={<PublicRequestPortal />} />
            <Route path="/vendor-portal/:token" element={<VendorWorkOrderView />} />

            <Route path="/" element={<LandingPage />} />
            <Route path="/maintenance" element={<MaintenanceScreen />} />

            <Route element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/work-orders" element={
                <ProtectedRoute requiredPermission="work-orders.read">
                  <WorkOrdersPage />
                </ProtectedRoute>
              } />
              <Route path="/work-orders/:id" element={
                <ProtectedRoute requiredPermission="work-orders.read">
                  <WorkOrdersPage />
                </ProtectedRoute>
              } />
              <Route path="/scan" element={<MobileScanner />} />
              <Route path="/pm" element={
                <ProtectedRoute requiredPermission="pm.read" requiredModule="pm">
                  <PreventiveMaintenancePage />
                </ProtectedRoute>
              } />
              <Route path="/pm/:id" element={
                <ProtectedRoute requiredPermission="pm.read" requiredModule="pm">
                  <PreventiveMaintenanceDetailPage />
                </ProtectedRoute>
              } />
              <Route path="/scheduler" element={
                <ProtectedRoute requiredPermission="pm.read" requiredModule="pm">
                  <Scheduler />
                </ProtectedRoute>
              } />
              <Route path="/requests" element={
                <ProtectedRoute requiredPermission="requests.read" requiredModule="requests">
                  <RequestsPage />
                </ProtectedRoute>
              } />
              <Route path="/shared" element={<SharedOrders />} />
              <Route path="/locations" element={
                <ProtectedRoute requiredPermission="locations.read">
                  <LocationsPage />
                </ProtectedRoute>
              } />
              <Route path="/locations/:id" element={
                <ProtectedRoute requiredPermission="locations.read">
                  <LocationDetailPage />
                </ProtectedRoute>
              } />
              <Route path="/assets" element={
                <ProtectedRoute requiredPermission="assets.read">
                  <AssetsPage />
                </ProtectedRoute>
              } />
              <Route path="/assets/:id" element={
                <ProtectedRoute requiredPermission="assets.read">
                  <AssetDetailPage />
                </ProtectedRoute>
              } />

              {/* Protected routes requiring specific permissions */}
              <Route path="/assets/new" element={
                <ProtectedRoute requiredPermission="assets.create">
                  <CreateAssetPage />
                </ProtectedRoute>
              } />

              <Route path="/inventory" element={
                <ProtectedRoute requiredPermission="parts.read" requiredModule="inventory">
                  <InventoryPage />
                </ProtectedRoute>
              } />
              <Route path="/meters" element={
                <ProtectedRoute requiredPermission="assets.read" requiredModule="meters">
                  <MetersPage />
                </ProtectedRoute>
              } />
              <Route path="/po" element={
                <ProtectedRoute requiredPermission="po.read" requiredModule="procurement">
                  <PurchaseOrdersPage />
                </ProtectedRoute>
              } />
              <Route path="/vendors" element={
                <ProtectedRoute requiredPermission="vendors.read" requiredModule="vendors">
                  <VendorsPage />
                </ProtectedRoute>
              } />
              <Route path="/vendors/:id" element={
                <ProtectedRoute requiredPermission="vendors.read" requiredModule="vendors">
                  <VendorDetailPage />
                </ProtectedRoute>
              } />
              <Route path="/customers" element={
                <ProtectedRoute requiredPermission="customers.read" requiredModule="customers">
                  <CustomersPage />
                </ProtectedRoute>
              } />
              <Route path="/analytics" element={
                <ProtectedRoute requiredPermission="analytics.view" requiredModule="analytics">
                  <AnalyticsPage />
                </ProtectedRoute>
              } />
              <Route path="/people" element={
                <ProtectedRoute requiredPermission="users.manage">
                  <PeoplePage />
                </ProtectedRoute>
              } />
              <Route path="/shifts" element={
                <ProtectedRoute requiredModule="shifts">
                  <ShiftsPage />
                </ProtectedRoute>
              } />
              <Route path="/checklists" element={
                <ProtectedRoute requiredPermission="checklists.read" requiredModule="checklists">
                  <ChecklistsPage />
                </ProtectedRoute>
              } />
              <Route path="/audit" element={
                <ProtectedRoute requiredPermission="users.manage" requiredModule="audit_logs">
                  <AuditLogPage />
                </ProtectedRoute>
              } />
              <Route path="/files" element={
                <ProtectedRoute requiredModule="documents">
                  <FilesPage />
                </ProtectedRoute>
              } />
              <Route path="/notifications" element={<NotificationsPage />} />

              <Route path="/settings" element={
                <ProtectedRoute requiredPermission="settings.manage" requiredRole={['ADMINISTRATOR', 'OWNER', 'ADMIN', 'MAINTENANCE MANAGER', 'MANAGEMENT']}>
                  <SettingsPage />
                </ProtectedRoute>
              } />
              <Route path="/workflows" element={
                <ProtectedRoute requiredPermission="settings.manage" requiredRole={['ADMINISTRATOR', 'OWNER', 'ADMIN', 'MAINTENANCE MANAGER', 'MANAGEMENT']}>
                  <Workflows />
                </ProtectedRoute>
              } />
            </Route>

            {/* Super Admin Control Center */}
            <Route path="/super-admin" element={
              <RequireSystemAdmin>
                <SuperAdminLayout />
              </RequireSystemAdmin>
            }>
              <Route index element={<OverviewPage />} />
              <Route path="organizations" element={<OrganizationsPage />} />
              <Route path="organizations/:id" element={<OrganizationDetailPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="subscriptions" element={<SubscriptionsPage />} />
              <Route path="audit-log" element={<SuperAdminAuditLogPage />} />
              <Route path="feature-flags" element={<FeatureFlagsPage />} />
              <Route path="system-health" element={<SystemHealthPage />} />
              <Route path="broadcasts" element={<BroadcastsPage />} />
              <Route path="settings" element={<SystemSettingsPage />} />
              <Route path="security" element={<SecurityDashboardPage />} />
              <Route path="system-logs" element={<SystemLogsPage />} />
              <Route path="data" element={<DataManagementPage />} />
              <Route path="support" element={<SupportPage />} />
              <Route path="internal" element={<InternalToolsPage />} />
            </Route>

            {/* Public Onboarding */}
            <Route path="/accept-invitation/:token" element={<AcceptInvitationPage />} />
            <Route path="/join" element={<JoinPage />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </OfflineSyncProvider>
  );
}

export default App;
