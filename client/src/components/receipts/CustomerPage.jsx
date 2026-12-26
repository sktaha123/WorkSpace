import { Logo, Mark, Spinner } from '../Brand';

export const BIG = 'min-h-[54px] w-full !text-base';

function Note({ title, children }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <h1 className="text-2xl font-medium leading-[1.1] tracking-[-0.04em]">{title}</h1>
      <div className="mt-2 max-w-xs text-base text-fg-2">{children}</div>
    </div>
  );
}

/** Around every page a customer opens without an account. `gone`: why there is nothing to see. `company`: once it is known. */
export default function CustomerPage({ company, loading, failed, gone, onRetry, notice, children }) {
  return (
    // White for everyone: it is the company's page, not our app. The page root never scrolls, so this does.
    <div className="ws-light fixed inset-0 overflow-y-auto bg-white text-fg">
      <main className="mx-auto w-full max-w-lg px-5 pb-10 pt-6" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        {loading ? (
          <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center text-base text-fg-2" role="status"><Spinner className="w-8" />Opening your page. This can take half a minute.</div>
        ) : failed ? (
          <Note title="This page did not open">Check your connection.<button type="button" onClick={onRetry} className={`ws-btn-primary mt-5 ${BIG}`}>Try again</button></Note>
        ) : gone ? <Note title="Nothing to see here">{gone}</Note> : (
          <div className="ws-enter">
            {notice && <p className="mb-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg-2">{notice}</p>}
            <header className="flex items-center gap-3 border-b border-line pb-4">
              {company.logo && <img src={company.logo} alt="" className="h-10 w-10 rounded-lg object-cover" />}
              <p className="min-w-0 break-words text-lg font-semibold">{company.name}</p>
            </header>
            {children}
          </div>
        )}
        <footer className="mt-10 text-center text-sm text-fg-3">
          <a href="/" className="mx-auto flex min-h-11 w-fit items-center gap-2"><Mark className="w-6" />Made with <Logo className="h-3.5" /></a>
          <a href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Privacy</a>
        </footer>
      </main>
    </div>
  );
}
