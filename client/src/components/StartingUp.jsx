import { useEffect, useState } from 'react';
import { Loader } from './Brand';

const SLOW_MS = 4000;

/** The first screen while the account loads. After a few seconds it says why it is taking long. */
export default function StartingUp() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <Loader fullScreen label="Loading Goalstrand" />
      {slow && (
        <p role="status" className="animate-fade-in fixed inset-x-6 top-[calc(50%+56px)] text-center text-sm text-fg-3">
          Waking up the server. This can take up to 30 seconds after a quiet period.
        </p>
      )}
    </>
  );
}
