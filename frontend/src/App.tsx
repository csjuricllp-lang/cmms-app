import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Layout } from './components/layout/Layout';
import { GlobalAlerts } from './components/GlobalAlerts';
import { GlobalTruncatedTooltip } from './components/common/GlobalTruncatedTooltip';
import { useThemeStore } from './store/useThemeStore';
import { DEFAULT_ACCENT, isAccent } from './constants/theme';
import { OfflineSyncProvider } from './contexts/OfflineSyncContext';
import { usePushNotifications } from './hooks/usePushNotifications';
import { PWAUpdateNotification } from './components/PWAUpdateNotification';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { RequireSystemAdmin } from './components/RequireSystemAdmin';
import { ImpersonationBanner } from './components/ImpersonationBanner';

// Each page is its own download, fetched the first time someone opens it.
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const WorkOrdersPage = lazy(() => import('./pages/WorkOrders').then((m) => ({ default: m.WorkOrdersPage })));
const AssetsPage = lazy(() => import('./pages/Assets').then((m) => ({ default: m.AssetsPage })));
const PurchaseOrdersPage = lazy(() => import('./pages/PurchaseOrders').then((m) => ({ default: m.PurchaseOrdersPage })));
const PreventiveMaintenancePage = lazy(() => import('./pages/PreventiveMaintenance').then((m) => ({ default: m.PreventiveMaintenancePage })));
const PreventiveMaintenanceDetailPage = lazy(() => import('./pages/PreventiveMaintenanceDetail').then((m) => ({ default: m.PreventiveMaintenanceDetailPage })));
const AssetDetailPage = lazy(() => import('./pages/AssetDetailPage').then((m) => ({ default: m.AssetDetailPage })));
const FilesPage = lazy(() => import('./pages/Files').then((m) => ({ default: m.FilesPage })));
const ChecklistsPage = lazy(() => import('./pages/Checklists').then((m) => ({ default: m.ChecklistsPage })));
const ShiftsPage = lazy(() => import('./pages/Shifts').then((m) => ({ default: m.ShiftsPage })));
const PeoplePage = lazy(() => import('./pages/People').then((m) => ({ default: m.PeoplePage })));
const AuditLogPage = lazy(() => import('./pages/AuditLog').then((m) => ({ default: m.AuditLogPage })));
const AcceptInvitationPage = lazy(() => import('./pages/AcceptInvitation').then((m) => ({ default: m.AcceptInvitationPage })));
const InventoryPage = lazy(() => import('./pages/Inventory').then((m) => ({ default: m.InventoryPage })));
const VendorsPage = lazy(() => import('./pages/Vendors').then((m) => ({ default: m.VendorsPage })));
const VendorDetailPage = lazy(() => import('./pages/VendorDetailPage').then((m) => ({ default: m.VendorDetailPage })));
const CustomersPage = lazy(() => import('./pages/Customers').then((m) => ({ default: m.CustomersPage })));
const Scheduler = lazy(() => import('./pages/Scheduler').then((m) => ({ default: m.Scheduler })));
const LoginPage = lazy(() => import('./pages/Login').then((m) => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPassword').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPasswordPage })));
const LocationsPage = lazy(() => import('./pages/Locations').then((m) => ({ default: m.LocationsPage })));
const LocationDetailPage = lazy(() => import('./pages/LocationDetailPage').then((m) => ({ default: m.LocationDetailPage })));
const RequestsPage = lazy(() => import('./pages/Requests').then((m) => ({ default: m.RequestsPage })));
const MetersPage = lazy(() => import('./pages/Meters').then((m) => ({ default: m.MetersPage })));
const AnalyticsPage = lazy(() => import('./pages/Analytics').then((m) => ({ default: m.AnalyticsPage })));
const RegisterPage = lazy(() => import('./pages/Register').then((m) => ({ default: m.RegisterPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const MaintenanceScreen = lazy(() => import('./pages/MaintenanceScreen').then((m) => ({ default: m.MaintenanceScreen })));
const PublicRequestPortal = lazy(() => import('./pages/PublicRequestPortal').then((m) => ({ default: m.PublicRequestPortal })));
const SharedOrders = lazy(() => import('./pages/SharedOrders').then((m) => ({ default: m.SharedOrders })));
const VendorWorkOrderView = lazy(() => import('./pages/VendorWorkOrderView').then((m) => ({ default: m.VendorWorkOrderView })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })));
const SsoCallbackPage = lazy(() => import('./pages/SsoCallback').then((m) => ({ default: m.SsoCallbackPage })));
const Workflows = lazy(() => import('./pages/Settings/Workflows').then((m) => ({ default: m.Workflows })));
const CreateAssetPage = lazy(() => import('./pages/CreateAsset').then((m) => ({ default: m.CreateAssetPage })));
const CustomerSupportPage = lazy(() => import('./pages/Support').then((m) => ({ default: m.SupportPage })));
const NotificationsPage = lazy(() => import('./pages/Notifications').then((m) => ({ default: m.NotificationsPage })));
const JoinPage = lazy(() => import('./pages/Join').then((m) => ({ default: m.JoinPage })));
const MobileScanner = lazy(() => import('./pages/MobileScanner').then((m) => ({ default: m.MobileScanner })));
const SuperAdminLayout = lazy(() => import('./features/super-admin/routes/SuperAdminLayout').then((m) => ({ default: m.SuperAdminLayout })));
const OverviewPage = lazy(() => import('./features/super-admin/routes/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const OrganizationsPage = lazy(() => import('./features/super-admin/routes/OrganizationsPage').then((m) => ({ default: m.OrganizationsPage })));
const OrganizationDetailPage = lazy(() => import('./features/super-admin/routes/OrganizationDetailPage').then((m) => ({ default: m.OrganizationDetailPage })));
const UsersPage = lazy(() => import('./features/super-admin/routes/UsersPage').then((m) => ({ default: m.UsersPage })));
const SuperAdminAuditLogPage = lazy(() => import('./features/super-admin/routes/AuditLogPage').then((m) => ({ default: m.AuditLogPage })));
const SystemHealthPage = lazy(() => import('./features/super-admin/routes/SystemHealthPage').then((m) => ({ default: m.SystemHealthPage })));
const BroadcastsPage = lazy(() => import('./features/super-admin/routes/BroadcastsPage').then((m) => ({ default: m.BroadcastsPage })));
const SubscriptionsPage = lazy(() => import('./features/super-admin/routes/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })));
const SystemSettingsPage = lazy(() => import('./features/super-admin/routes/SystemSettingsPage').then((m) => ({ default: m.SystemSettingsPage })));
const SecurityDashboardPage = lazy(() => import('./features/super-admin/routes/SecurityDashboardPage').then((m) => ({ default: m.SecurityDashboardPage })));
const SystemLogsPage = lazy(() => import('./features/super-admin/routes/SystemLogsPage').then((m) => ({ default: m.SystemLogsPage })));
const DataManagementPage = lazy(() => import('./features/super-admin/routes/DataManagementPage').then((m) => ({ default: m.DataManagementPage })));
const SupportPage = lazy(() => import('./features/super-admin/routes/SupportPage').then((m) => ({ default: m.SupportPage })));
const InternalToolsPage = lazy(() => import('./features/super-admin/routes/InternalToolsPage').then((m) => ({ default: m.InternalToolsPage })));

// While a page downloads: a quiet spinner, no layout jump.
const PageFallback = () => (
  <div className="flex-1 min-h-[40vh] flex items-center justify-center" role="status" aria-label="Loading">
    <div className="w-6 h-6 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
  </div>
);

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
          <Suspense fallback={<PageFallback />}>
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
              <Route path="/support" element={<CustomerSupportPage />} />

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
              {/* Feature flags are not wired to any feature yet; per-company on/off lives on the Modules tab. */}
              <Route path="feature-flags" element={<Navigate to="/super-admin/organizations" replace />} />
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
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    </OfflineSyncProvider>
  );
}

export default App;
