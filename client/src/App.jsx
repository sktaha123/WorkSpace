import React, { Suspense, lazy, useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useLocation } from 'react-router-dom';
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

import MainLayout from './layouts/MainLayout';
import { mainPages, openPages } from './pages/main';
import { screen } from './utils/screens';

// Every screen is its own file
const AuthLayout = screen(openPages.login);
const ForgotPassword = screen(() => import('./pages/ForgotPassword'));
const ResetPassword = screen(() => import('./pages/ResetPassword'));
const Home = screen(mainPages.dashboard);
const Dashboard = screen(() => import('./pages/Dashboard'));
const DaySummary = screen(() => import('./pages/DaySummary'));
const WeeklySummary = screen(() => import('./pages/WeeklySummary'));
const CalendarPage = screen(mainPages.calendar);
const Projects = screen(mainPages.projects);
const ProjectDetail = screen(() => import('./pages/ProjectDetail'));
const DailyCount = screen(() => import('./pages/DailyCount'));
const Guide = screen(() => import('./pages/Guide'));
const Pay = screen(() => import('./pages/Pay'));
const Customers = screen(() => import('./pages/Customers'));
const WorkSetup = screen(() => import('./pages/WorkSetup'));
const CustomerDetail = screen(() => import('./pages/CustomerDetail'));
const Okrs = screen(mainPages.okrs);
const ObjectiveDetail = screen(() => import('./pages/ObjectiveDetail'));
const ReadyMade = screen(() => import('./pages/ReadyMade'));
const Tasks = screen(mainPages.tasks);
const Departments = screen(mainPages.departments);
const AttendancePage = screen(mainPages.attendance);
const LeavesPage = screen(mainPages.leaves);
const RealtimeChat = screen(mainPages.chat);
const MembersPage = screen(mainPages.members);
const CreateCompany = screen(() => import('./pages/CreateCompany'));
const Profile = screen(() => import('./pages/Profile'));
const SuperAdmin = screen(() => import('./pages/SuperAdmin'));

// New pages
const CompanyProfile = screen(() => import('./pages/CompanyProfile'));
const CompanyVerification = screen(() => import('./pages/CompanyVerification'));
const NotificationsPage = screen(mainPages.notifications);
const InvitesPage = screen(() => import('./pages/InvitesPage'));
const PublicProfile = screen(() => import('./pages/PublicProfile'));
const PublicCompanyPage = screen(() => import('./pages/PublicCompanyPage'));
const TaskVerifications = screen(mainPages.verifications);
const PhoneMenu = screen(() => import('./pages/PhoneMenu'));
const JoinPage = screen(openPages.join);
const ReceiptPage = screen(openPages.r);
const DayPage = screen(openPages.d);
const CustomerDay = screen(() => import('./pages/CustomerDay'));
const LegalPage = screen(() => import('./pages/LegalPage'));
const FieldPickers = lazy(() => import('./components/ui/FieldPickers'));
const NotFound = screen(() => import('./pages/NotFound'));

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
              background: 'var(--ws-inverse)',
              color: 'var(--ws-inverse-fg)',
              borderRadius: '14px',
              fontFamily: 'var(--font-sans)',
              fontSize: '15px',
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
            {/* "/" is the website, a page of its own (index.html). The app is only here without a connection. */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />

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
              <Route path="/setup/ready" element={<ReadyMade />} />
              <Route path="/work-setup" element={<WorkSetup />} />
              <Route path="/counts" element={<DailyCount />} />
              <Route path="/guide" element={<Guide />} />
              <Route path="/pay" element={<Pay />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/customers/:customerId" element={<CustomerDetail />} />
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
