import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { Outlet, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import PhoneTabBar from '../components/phone/PhoneTabBar';
import PhoneTopBar from '../components/phone/PhoneTopBar';
import PullToRefresh from '../components/phone/PullToRefresh';
import SavedNotice from '../components/phone/SavedNotice';
import Welcome from '../components/phone/Welcome';
import SectionTabs from '../components/SectionTabs';
import CompanyGate from '../components/CompanyGate';
import { useAuth } from '../context/AuthContext';
import { TourProvider } from '../context/TourContext';
import TourGuide from '../components/TourGuide';
import { useIsPhone } from '../hooks/useIsPhone';
import useAlertLinks from '../hooks/useAlertLinks';
import StartingUp from '../components/StartingUp';
import { RouteSkeleton } from '../components/SkeletonLoader';
import { LiveProvider } from '../context/LiveContext';
import { joining } from '../services/joining';
import { clearComeBack, comeBackTo } from '../services/comeBack';
import AccountClosing from '../components/account/AccountClosing';
import { fetchPages } from '../pages/main';
import { SIDE_HOST } from '../components/ui/SidePanel';
import Aurora from '../components/Aurora';

const CommandPalette = lazy(() => import('../components/CommandPalette'));

export default function MainLayout() {
  const { user, loading, activeCompany } = useAuth();
  const location = useLocation();
  const isChat = location.pathname.includes('/chat');
  const isPhone = useIsPhone();
  // On a phone a screen opened from another one (a project, a goal) slides in, going back slides the other way, and
  // top-level screens fade. Decided once per screen: a change inside it must not play it again.
  const move = useNavigationType(); // also POP for the screen the app opens with
  const begun = useRef(false);
  useEffect(() => { begun.current = true; }, []);
  const isDetail = location.pathname.split('/').filter(Boolean).length > 1;
  const entrance = useMemo(() => (
    !isPhone ? 'animate-fade-in' : move === 'POP' && begun.current ? 'ws-screen-back' : isDetail ? 'ws-screen-push' : 'animate-fade-in'
  ), [location.pathname, isPhone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [searched, setSearched] = useState(false); // fetched with the first search
  if (isCommandOpen && !searched) setSearched(true);
  const openCommand = useCallback(() => setIsCommandOpen(true), []);
  const closeCommand = useCallback(() => setIsCommandOpen(false), []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const mainContentRef = useRef(null);

  // Once, for the screen the app opened with: the others follow by themselves.
  useEffect(() => { fetchPages(window.location.pathname); }, []);

  useAlertLinks();

  // Back where they were before signing in with Google again.
  useEffect(() => { if (user && comeBackTo() === location.pathname) clearComeBack(); }, [user, location.pathname]);

  // Each screen starts at its top.
  useEffect(() => { mainContentRef.current?.scrollTo?.(0, 0); }, [location.pathname, activeCompany?.id]);

  if (loading) {
    return <StartingUp />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.closes_on) return <AccountClosing />;

  // Signed in on the way to joining a company: back to the invite link.
  const invite = joining();
  if (invite) return <Navigate to={`/join/${invite.token}`} replace />;
  const back = comeBackTo();
  if (back && back !== location.pathname) return <Navigate to={back} replace />;

  return (
    <LiveProvider>
    <TourProvider>
      <div className="fixed inset-0 flex h-dvh w-screen overflow-hidden ws-ambient ws-app text-fg antialiased">
        {!isPhone && <Aurora />}
        {!isPhone && <Sidebar onSearch={openCommand} />}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* A conversation brings its own header, so chat does not get a second one. */}
          {isPhone ? !isChat && <PhoneTopBar scrollRef={mainContentRef} onSearch={openCommand} /> : <Navbar />}
          {isPhone && <SavedNotice atTop={isChat} />}
          {isPhone && <PullToRefresh scrollRef={mainContentRef} />}

          <main
            ref={mainContentRef}
            className={`min-h-0 flex-1 ${isChat ? 'overflow-hidden max-lg:pt-[env(safe-area-inset-top)]' : 'overflow-y-auto overscroll-contain'}`}
            id="main-content"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* The outer element stays put; only the inner one re-animates per page. */}
            <div className={`w-full ${isChat ? 'h-full' : 'mx-auto min-h-full max-w-[1280px]'}`}>
              <SectionTabs />
              {/* A new company is a new screen: nothing from the last one may stay, or arrive late. */}
              <div key={`${activeCompany?.id}${location.pathname}`} className={`w-full ${entrance} ${isChat ? 'h-full' : ''}`}>
                <ErrorBoundary resetKey={location.pathname}>
                  <Suspense fallback={<RouteSkeleton />}>
                    <CompanyGate>
                      <Outlet />
                    </CompanyGate>
                  </Suspense>
                </ErrorBoundary>
              </div>
            </div>
          </main>

          {isPhone && <PhoneTabBar />}
        </div>

        {/* What was opened from a list, beside it (components/ui/SidePanel.jsx). Empty otherwise. */}
        {!isPhone && <div id={SIDE_HOST} className="relative z-20 shrink-0" />}

        {searched && <Suspense fallback={null}><CommandPalette isOpen={isCommandOpen} onClose={closeCommand} /></Suspense>}

        {/* The tour points at the sidebar, so it is desktop only. Phones get a few steps of their own. */}
        {isPhone ? activeCompany && <Welcome /> : <TourGuide />}
      </div>
    </TourProvider>
    </LiveProvider>
  );
}
