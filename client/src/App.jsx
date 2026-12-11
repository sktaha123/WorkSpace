import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Toaster } from 'react-hot-toast';
import { PageSkeleton } from './components/SkeletonLoader';

import AuthLayout from './layouts/AuthLayout';
import MainLayout from './layouts/MainLayout';

// React Code-Splitting using React.lazy for major routes
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Okrs = lazy(() => import('./pages/Okrs'));
const ObjectiveDetail = lazy(() => import('./pages/ObjectiveDetail'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Departments = lazy(() => import('./pages/Departments'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const LeavesPage = lazy(() => import('./pages/LeavesPage'));
const RealtimeChat = lazy(() => import('./pages/RealtimeChat'));
const MembersPage = lazy(() => import('./pages/MembersPage'));
const CreateCompany = lazy(() => import('./pages/CreateCompany'));
const Profile = lazy(() => import('./pages/Profile'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));

// New pages
const LandingPage = lazy(() => import('./pages/LandingPage'));
const CompanyProfile = lazy(() => import('./pages/CompanyProfile'));
const CompanyVerification = lazy(() => import('./pages/CompanyVerification'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const InvitesPage = lazy(() => import('./pages/InvitesPage'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const PublicCompanyPage = lazy(() => import('./pages/PublicCompanyPage'));
const TaskVerifications = lazy(() => import('./pages/TaskVerifications'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#18181b',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '16px',
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontSize: '13px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
              fontWeight: 600,
            },
            success: {
              iconTheme: { primary: '#a3e635', secondary: '#18181b' },
            },
            error: {
              iconTheme: { primary: '#ef4444', secondary: '#ffffff' },
            },
          }}
        />
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            {/* Landing Route */}
            {/* <Route path="/" element={<LandingPage />} /> */}
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Public Auth Routes */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>

            {/* Password recovery. Outside AuthLayout on purpose: a recovery link signs the user in briefly,
                and AuthLayout would redirect them to the dashboard before they set a new password. */}
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected App Routes */}
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:projectId" element={<ProjectDetail />} />
              <Route path="/okrs" element={<Okrs />} />
              <Route path="/okrs/:objectiveId" element={<ObjectiveDetail />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/verifications" element={<TaskVerifications />} />
              <Route path="/departments" element={<Departments />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/leaves" element={<LeavesPage />} />
              <Route path="/chat" element={<RealtimeChat />} />
              <Route path="/members" element={<MembersPage />} />
              <Route path="/companies/new" element={<CreateCompany />} />
              <Route path="/company-profile" element={<CompanyProfile />} />
              <Route path="/company-verification" element={<CompanyVerification />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/invites" element={<InvitesPage />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/users/:username" element={<PublicProfile />} />
              <Route path="/companies/:companyId" element={<PublicCompanyPage />} />
              <Route path="/superadmin" element={<SuperAdmin />} />
            </Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
