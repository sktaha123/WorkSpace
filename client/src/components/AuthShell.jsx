import { Logo as Wordmark } from './Brand';

const Logo = ({ className = '' }) => (
  <a href="/" className={`inline-flex min-h-11 items-center text-fg ${className}`} aria-label="Goalstrand home">
    <Wordmark className="h-[1.375rem]" />
  </a>
);

/**
 * The frame for signing in, signing up and resetting a password: the website's red cloth on one side,
 * the form on the other. On phones the cloth is a band above the form. It never redirects, because a recovery
 * link signs the person in briefly while they choose a new password.
 */
export default function AuthShell({ title, subtitle, children }) {
  return (
    // The page root never scrolls (see index.css), so this frame scrolls itself.
    <div className="fixed inset-0 overflow-y-auto bg-surface text-fg">
      <div className="flex min-h-full flex-col lg:grid lg:grid-cols-[1.35fr_1fr]">
        <div className="ws-dark relative h-[clamp(120px,22svh,210px)] shrink-0 text-fg lg:sticky lg:top-0 lg:h-[100svh]">
          <div aria-hidden="true" className="absolute inset-0 bg-[#7d1a2a] bg-[image:linear-gradient(rgb(42_7_14/0.36),rgb(42_7_14/0.36)),url(/site/cloth-720.webp)] bg-cover bg-center lg:bg-[image:linear-gradient(rgb(42_7_14/0.36),rgb(42_7_14/0.36)),url(/site/cloth.webp)]" />
          <div className="pointer-events-none relative flex h-full flex-col p-5 sm:p-8 lg:p-12">
            <Logo className="pointer-events-auto self-start" />
            <p className="mt-auto hidden text-[clamp(3rem,5.4vw,5.5rem)] font-medium leading-[0.96] tracking-[-0.052em] lg:block">One app<br />to run your<br />whole team.</p>
          </div>
        </div>
        <main className="flex flex-1 justify-center px-5 pb-12 pt-8 sm:px-8 lg:items-center lg:py-12">
          <div className="ws-enter w-full max-w-[400px]">
            <h1 className="text-4xl font-medium leading-none tracking-[-0.05em]">{title}</h1>
            {subtitle && <p className="mt-2 text-base text-fg-2">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
