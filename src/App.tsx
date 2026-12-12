import React, { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { exitNativeAndroidApp, registerAndroidBackButton } from './lib/capacitorBridge';
import { dataService } from './services/dataService';
import { LoginPage } from './components/LoginPage';
import { AppShell } from './components/AppShell';
import { CollegeEmblem, ConfirmDialog, Modal, ToastContainer } from './components/ui/CommonUI';
import { OfflineIndicator } from './components/PWAInstallButton';

// Screens are loaded only when first opened, so the login page and first
// screen appear quickly instead of waiting for the whole app to download.
const lazyNamed = <T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  name: K
) => lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<any> })));

// Admin modules
const AdminDashboard = lazyNamed(() => import('./components/admin/AdminDashboard'), 'AdminDashboard');
const AcademicYearsModule = lazyNamed(() => import('./components/admin/AcademicYearsModule'), 'AcademicYearsModule');
const StudentsModule = lazyNamed(() => import('./components/admin/StudentsModule'), 'StudentsModule');
const MentorsModule = lazyNamed(() => import('./components/admin/MentorsModule'), 'MentorsModule');
const MentorAssignmentsModule = lazyNamed(() => import('./components/admin/MentorsModule'), 'MentorAssignmentsModule');
const SemestersSubjectsModule = lazyNamed(() => import('./components/admin/SemestersSubjectsModule'), 'SemestersSubjectsModule');
const TimetableModule = lazyNamed(() => import('./components/admin/TimetableModule'), 'TimetableModule');
const AcademicCalendarModule = lazyNamed(() => import('./components/admin/AcademicCalendarModule'), 'AcademicCalendarModule');
const AdminReportsModule = lazyNamed(() => import('./components/admin/AdminReportsModule'), 'AdminReportsModule');
const AdminSettingsModule = lazyNamed(() => import('./components/admin/AdminSettingsModule'), 'AdminSettingsModule');
const AuditLogsModule = lazyNamed(() => import('./components/admin/AuditLogsModule'), 'AuditLogsModule');
const OffCourseModule = lazyNamed(() => import('./components/admin/OffCourseModule'), 'OffCourseModule');
const PasswordsModule = lazyNamed(() => import('./components/admin/PasswordsModule'), 'PasswordsModule');
const MyOffCourseView = lazyNamed(() => import('./components/student/MyOffCourseView'), 'MyOffCourseView');

// Mentor modules
const MentorDashboard = lazyNamed(() => import('./components/mentor/MentorPortal'), 'MentorDashboard');
const MentorStudentsView = lazyNamed(() => import('./components/mentor/MentorPortal'), 'MentorStudentsView');
const MentorReviewModule = lazyNamed(() => import('./components/mentor/MentorPortal'), 'MentorReviewModule');

// Student modules
const StudentDashboard = lazyNamed(() => import('./components/student/StudentPortal'), 'StudentDashboard');
const StudentTimetableView = lazyNamed(() => import('./components/student/StudentPortal'), 'StudentTimetableView');
const StudentActivityReporting = lazyNamed(() => import('./components/student/StudentPortal'), 'StudentActivityReporting');
const StudentMyReportsView = lazyNamed(() => import('./components/student/StudentPortal'), 'StudentMyReportsView');
const StudentAcademicHistoryView = lazyNamed(() => import('./components/student/StudentPortal'), 'StudentAcademicHistoryView');

// Shared modules
const NotificationsModule = lazyNamed(() => import('./components/shared/NotificationsAndProfile'), 'NotificationsModule');
const UserProfileModule = lazyNamed(() => import('./components/shared/NotificationsAndProfile'), 'UserProfileModule');

const ScreenLoading: React.FC = () => (
  <div className="flex items-center justify-center py-16 text-xs text-slate-500">Loading...</div>
);

const FirstLoginAdminCredentialModal: React.FC = () => {
  const {
    session,
    requiresAdminCredentialSetup,
    dismissAdminCredentialSetup,
    refresh,
    notify,
  } = useApp();

  const [newUsername, setNewUsername] = useState(session?.profile.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (requiresAdminCredentialSetup && session) {
      setNewUsername(session.profile.username);
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
    }
  }, [requiresAdminCredentialSetup, session]);

  if (!session || session.profile.role !== 'admin' || !requiresAdminCredentialSetup) {
    return null;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUsername = newUsername.trim();
    if (!cleanUsername) {
      setError('Username is required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Please choose a permanent password of at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await dataService.updateUserCredentials(
        session.profile,
        session.profile.id,
        cleanUsername,
        newPassword
      );
      await refresh();
      dismissAdminCredentialSetup();
      notify('success', `Administrator credentials updated. Username is now "${cleanUsername}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update administrator credentials.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={true}
      title="Update Temporary Admin Credentials"
      subtitle="You signed in with the temporary initial password. Set your permanent Administrator username and password now."
      onClose={() => undefined}
      maxWidth="md"
    >
      <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2.5">
        <KeyRound className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          Administrator credentials can be updated anytime under{' '}
          <strong>Settings → Security &amp; Credentials</strong>.
        </span>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Admin Username *
          </label>
          <input
            type="text"
            required
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="Enter new or preferred admin username"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            New Password * (min 8 characters)
          </label>
          <div className="mt-1 relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter a strong permanent password"
              className="w-full rounded-lg border border-slate-300 px-3 pr-10 py-2 text-sm font-mono focus:border-[#1E3A5F] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Confirm New Password *
          </label>
          <input
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your new password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Updating...' : 'Save Permanent Credentials'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

const AppRouter: React.FC = () => {
  const {
    session,
    db,
    loading,
    activeRoute,
    navigate,
    toasts,
    dismissToast,
    confirmState,
    closeConfirm,
  } = useApp();

  // Handle native Android hardware back button inside Capacitor APK
  useEffect(() => {
    return registerAndroidBackButton(() => {
      if (session && activeRoute !== 'dashboard') {
        navigate('dashboard');
      } else {
        exitNativeAndroidApp();
      }
    });
  }, [session, activeRoute, navigate]);

  const renderRoleView = () => {
    if (!session) return null;
    const role = session.profile.role;

    if (role === 'admin') {
      switch (activeRoute) {
        case 'dashboard':
          return <AdminDashboard />;
        case 'academic-years':
          return <AcademicYearsModule />;
        case 'students':
          return <StudentsModule />;
        case 'mentors':
          return <MentorsModule />;
        case 'mentor-assignments':
          return <MentorAssignmentsModule />;
        case 'semesters-subjects':
          return <SemestersSubjectsModule />;
        case 'off-course':
          return <OffCourseModule />;
        case 'passwords':
          return <PasswordsModule />;
        case 'timetable':
          return <TimetableModule />;
        case 'calendar':
          return <AcademicCalendarModule />;
        case 'reports':
          return <AdminReportsModule />;
        case 'notifications':
          return <NotificationsModule />;
        case 'settings':
          return <AdminSettingsModule />;
        case 'audit-logs':
          return <AuditLogsModule />;
        default:
          return <AdminDashboard />;
      }
    }

    if (role === 'mentor') {
      switch (activeRoute) {
        case 'dashboard':
          return <MentorDashboard />;
        case 'my-students':
          return <MentorStudentsView />;
        case 'pending-approvals':
          return <MentorReviewModule key="pending" filterMode="pending" />;
        case 'approved-reports':
          return <MentorReviewModule key="approved" filterMode="approved" />;
        case 'returned-reports':
          return <MentorReviewModule key="returned" filterMode="returned" />;
        case 'activity-history':
          return <MentorReviewModule key="all" filterMode="all" />;
        case 'notifications':
          return <NotificationsModule />;
        case 'profile':
          return <UserProfileModule />;
        default:
          return <MentorDashboard />;
      }
    }

    // Student portal
    switch (activeRoute) {
      case 'dashboard':
        return <StudentDashboard />;
      case 'timetable':
        return <StudentTimetableView />;
      case 'my-offcourse':
        return <MyOffCourseView />;
      case 'reporting':
        return <StudentActivityReporting />;
      case 'my-reports':
        return <StudentMyReportsView />;
      case 'academic-history':
        return <StudentAcademicHistoryView />;
      case 'notifications':
        return <NotificationsModule />;
      case 'profile':
        return <UserProfileModule />;
      default:
        return <StudentDashboard />;
    }
  };

  // The login page does not need institution data, so show it immediately.
  if (!db && session) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <CollegeEmblem size="lg" />
        <p className="mt-4 text-sm font-semibold text-slate-900">
          KKHM Off-Course Activity Management System
        </p>
        <p className="mt-1 text-xs text-slate-500">Loading institutional workspace...</p>
      </div>
    );
  }

  return (
    <>
      {!session ? (
        <LoginPage />
      ) : (
        <AppShell>
          <Suspense fallback={<ScreenLoading />}>{renderRoleView()}</Suspense>
        </AppShell>
      )}
      <FirstLoginAdminCredentialModal />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog state={confirmState} onClose={closeConfirm} />
      <OfflineIndicator />
    </>
  );
};

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KKHM AMS ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-base font-bold text-slate-900">
              Unable to load KKHM Activity Management System
            </h1>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </AppErrorBoundary>
  );
}
