import { Link } from 'react-router-dom';
import { Mark } from './Brand';
import ThreadPanel from './auth/ThreadPanel';

const Logo = ({ className = '' }) => (
  <Link to="/" className={`inline-flex items-center gap-2.5 text-fg ${className}`} aria-label="WorkSphere home">
    <Mark className="w-8" />
    <span className="text-[17px] font-semibold tracking-tight">WorkSphere</span>
  </Link>
);

/**
 * The frame for signing in, signing up and resetting a password: the threads on one side, the form on
 * the other. On phones the threads are a band above the form. It never redirects, because a recovery
 * link signs the person in briefly while they choose a new password.
 */
export default function AuthShell({ title, subtitle, progress = 0, children }) {
  return (
    // The page root never scrolls (see index.css), so this frame scrolls itself.
    <div className="fixed inset-0 overflow-y-auto bg-canvas text-fg">
      <div className="flex min-h-full flex-col lg:grid lg:grid-cols-[1.35fr_1fr]">
        <div className="ws-dark relative h-[clamp(120px,22svh,210px)] shrink-0 text-fg lg:sticky lg:top-0 lg:h-[100svh]">
          <ThreadPanel progress={progress} className="absolute inset-0" />
          <div className="pointer-events-none relative flex h-full flex-col p-5 sm:p-8 lg:p-12">
            <Logo className="pointer-events-auto self-start" />
            <p className="mt-[9svh] hidden font-display font-medium text-[clamp(52px,6.3vw,118px)] leading-[0.96] tracking-[-0.035em] lg:block">Know where<br />the work stands.</p>
          </div>
        </div>
        <main className="flex flex-1 justify-center px-5 pb-12 pt-8 sm:px-8 lg:items-center lg:py-12">
          <div className="ws-enter w-full max-w-[400px]">
            <h1 className="font-display font-medium text-[40px] leading-[1.05] tracking-[-0.03em] lg:text-[46px]">{title}</h1>
            {subtitle && <p className="mt-2 text-base text-fg-2">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
