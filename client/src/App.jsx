import React, { Suspense, lazy, useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import ErrorBoundary from './components/ErrorBoundary';
import { titleFor } from './utils/pageTitle';
import { Toaster } from 'react-hot-toast';
import { useIsPhone } from './hooks/useIsPhone';
import useAppUpdate from './hooks/useAppUpdate';
import { Loader } from './components/Brand';
import ThreadCheck from './components/ui/ThreadCheck';
import FeatureGate from './components/FeatureGate';

import AuthLayout from './layouts/AuthLayout';
import MainLayout from './layouts/MainLayout';
import { mainPages } from './pages/main';

// React Code-Splitting using React.lazy for major routes
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Home = lazy(mainPages.dashboard);
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DaySummary = lazy(() => import('./pages/DaySummary'));
const WeeklySummary = lazy(() => import('./pages/WeeklySummary'));
const CalendarPage = lazy(mainPages.calendar);
const Projects = lazy(mainPages.projects);
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Okrs = lazy(mainPages.okrs);
const ObjectiveDetail = lazy(() => import('./pages/ObjectiveDetail'));
const Tasks = lazy(mainPages.tasks);
const Departments = lazy(mainPages.departments);
const AttendancePage = lazy(mainPages.attendance);
const LeavesPage = lazy(mainPages.leaves);
const RealtimeChat = lazy(mainPages.chat);
const MembersPage = lazy(mainPages.members);
const CreateCompany = lazy(() => import('./pages/CreateCompany'));
const Profile = lazy(() => import('./pages/Profile'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));

// New pages
const LandingPage = lazy(() => import('./pages/LandingPage'));
const CompanyProfile = lazy(() => import('./pages/CompanyProfile'));
const CompanyVerification = lazy(() => import('./pages/CompanyVerification'));
const NotificationsPage = lazy(mainPages.notifications);
const InvitesPage = lazy(() => import('./pages/InvitesPage'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const PublicCompanyPage = lazy(() => import('./pages/PublicCompanyPage'));
const TaskVerifications = lazy(mainPages.verifications);
const PhoneMenu = lazy(() => import('./pages/PhoneMenu'));
const JoinPage = lazy(() => import('./pages/JoinPage'));
const ReceiptPage = lazy(() => import('./pages/ReceiptPage'));
const DayPage = lazy(() => import('./pages/DayPage'));
const CustomerDay = lazy(() => import('./pages/CustomerDay'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const FieldPickers = lazy(() => import('./components/ui/FieldPickers'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Toasts drop from the top centre on phones, clear of the notch; top right on desktop.
function AppToaster(props) {
  const isPhone = useIsPhone();
  return (
    <Toaster
      position={isPhone ? 'top-center' : 'top-right'}
      containerStyle={isPhone ? { top: 'calc(env(safe-area-inset-top) + 12px)' } : undefined}
      {...props}
    />
  );
}

// Keeps the browser tab title in step with the current route.
function TitleSync() {
  const { pathname } = useLocation();
  useEffect(() => { document.title = titleFor(pathname); }, [pathname]);
  return null;
}

function Screens() {
  useAppUpdate();
  const isPhone = useIsPhone();
  return (
    <>
      <TitleSync />
      {!isPhone && <Suspense fallback={null}><FieldPickers /></Suspense>}
      <AuthProvider>
      <ConfirmProvider>
        <AppToaster
          toastOptions={{
            style: {
              background: 'var(--ws-surface-2)',
              color: 'var(--ws-fg)',
              border: '1px solid var(--ws-line-strong)',
              borderRadius: '12px',
              fontFamily: 'var(--font-sans)',
              fontSize: '13px',
              fontWeight: 500,
              boxShadow: 'var(--ws-shadow-pop)',
            },
            success: {
              icon: <ThreadCheck className="h-5 w-[30px]" />,
            },
            error: {
              iconTheme: { primary: 'var(--ws-bad)', secondary: 'var(--ws-surface-2)' },
            },
          }}
        />
        <Suspense fallback={<Loader fullScreen />}>
          <Routes>
            {/* Landing Route */}
            <Route path="/" element={<LandingPage />} />

            {/* Public Auth Routes */}
            {/* AuthLayout draws the sign-in and sign-up forms itself and picks the tab from the path. */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={null} />
              <Route path="/register" element={null} />
            </Route>

            {/* Password recovery. Outside AuthLayout on purpose: a recovery link signs the user in briefly,
                and AuthLayout would redirect them to the dashboard before they set a new password. */}
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* An invite link, opened with or without an account. */}
            <Route path="/join/:token" element={<JoinPage />} />

            {/* Finished work, as its customer sees it. */}
            <Route path="/r/:token" element={<ReceiptPage />} />
            <Route path="/d/:token" element={<DayPage />} />
            <Route path="/privacy" element={<LegalPage page="privacy" />} />
            <Route path="/terms" element={<LegalPage page="terms" />} />

            {/* Protected App Routes */}
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Home />} />
              <Route element={<FeatureGate feature="REPORTS" />}>
                <Route path="/dashboard/reports" element={<Dashboard />} />
                <Route path="/dashboard/week" element={<WeeklySummary />} />
              </Route>
              <Route path="/dashboard/day" element={<DaySummary />} />
              <Route path="/dashboard/day/customer" element={<CustomerDay />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route element={<FeatureGate feature="PROJECTS" />}>
                <Route path="/projects" element={<Projects />} />
                <Route path="/projects/:projectId" element={<ProjectDetail />} />
              </Route>
              <Route element={<FeatureGate feature="GOALS" />}>
                <Route path="/okrs" element={<Okrs />} />
                <Route path="/okrs/:objectiveId" element={<ObjectiveDetail />} />
              </Route>
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/verifications" element={<TaskVerifications />} />
              <Route element={<FeatureGate feature="DEPARTMENTS" />}>
                <Route path="/departments" element={<Departments />} />
              </Route>
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/leaves" element={<LeavesPage />} />
              <Route path="/chat" element={<RealtimeChat />} />
              <Route path="/members" element={<MembersPage />} />
              <Route path="/companies/new" element={<CreateCompany />} />
              <Route path="/company-profile" element={<CompanyProfile />} />
              <Route path="/company-verification" element={<CompanyVerification />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/invites" element={<InvitesPage />} />
              <Route path="/menu" element={<PhoneMenu />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/users/:username" element={<PublicProfile />} />
              <Route path="/companies/:companyId" element={<PublicCompanyPage />} />
              <Route path="/superadmin" element={<SuperAdmin />} />
              {/* Unknown address: keep the app chrome and say so, instead of silently redirecting. */}
              <Route path="*" element={<NotFound />} />
            </Route>

          </Routes>
        </Suspense>
      </ConfirmProvider>
      </AuthProvider>
    </>
  );
}

// One catch-all route: the screens stay declared above, and hooks/useUnsaved.js can hold back a navigation.
const router = createBrowserRouter([{ path: '*', element: <ErrorBoundary fullScreen><Screens /></ErrorBoundary> }]);

export default function App() {
  return <RouterProvider router={router} />;
}
