import { useLocation } from 'react-router-dom';
import useSection from '../hooks/useSection';

// Placeholders shaped like the page that is about to appear, so nothing jumps when the data lands.
// The sweep itself is `skeleton-shimmer` in index.css.

const Bone = ({ className = '' }) => <span className={`skeleton-shimmer block ${className}`} />;

const times = (n) => Array.from({ length: n }, (_, i) => i);

// Name lines vary a little, so rows do not read as a striped block.
const WIDTHS = ['w-40', 'w-32', 'w-48', 'w-36', 'w-44', 'w-28'];

function Row({ i }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
      <Bone className="h-9 w-9 shrink-0 !rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Bone className={`h-3.5 max-w-full ${WIDTHS[i % WIDTHS.length]}`} />
        <Bone className="h-3 w-24" />
      </div>
      <Bone className="h-6 w-16 shrink-0" />
    </div>
  );
}

const Rows = ({ rows = 5 }) => (
  <div className="ws-section divide-y divide-line overflow-hidden">
    {times(rows).map((i) => <Row key={i} i={i} />)}
  </div>
);

const Panel = ({ lines = 4 }) => (
  <div className="ws-section space-y-3 p-4 sm:p-5">
    <Bone className="h-4 w-40" />
    {times(lines).map((i) => <Bone key={i} className={`h-3 ${i % 2 ? 'w-4/5' : 'w-full'}`} />)}
  </div>
);

// Phones: list screens open with a sentence, a bar and its counts (components/phone/Overview.jsx).
const OverviewBones = () => (
  <div className="ws-section p-4 lg:hidden">
    <Bone className="h-4 w-52" />
    <Bone className="mt-4 h-2.5 w-full !rounded-[2px]" />
    <div className="mt-4 flex gap-8">
      {times(3).map((i) => <div key={i} className="space-y-2"><Bone className="h-4 w-8" /><Bone className="h-3 w-14" /></div>)}
    </div>
  </div>
);

const SHAPES = {
  // One list of people or things
  rows: ({ rows }) => <Rows rows={rows} />,
  // List on the left, the chosen item on the right
  split: () => (
    <div className="grid items-start gap-y-3 lg:gap-y-4 lg:gap-x-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Rows rows={3} />
      <Panel lines={6} />
    </div>
  ),
  // Main column with a side column
  columns: () => (
    <div className="grid items-start gap-y-3 lg:gap-y-4 lg:gap-x-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Rows rows={4} />
      <Panel lines={5} />
    </div>
  ),
  // Charts and figures
  cards: () => (
    <div className="grid gap-4 md:grid-cols-2">
      <Panel lines={5} />
      <Panel lines={5} />
    </div>
  ),
  // People by days
  sheet: ({ rows = 4 }) => (
    <div className="ws-section divide-y divide-line overflow-hidden">
      <div className="p-4"><Bone className="h-4 w-36" /></div>
      {times(rows).map((i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Bone className="h-7 w-7 shrink-0 !rounded-full" />
          <Bone className="h-3 w-24 shrink-0" />
          <Bone className="h-4 flex-1" />
        </div>
      ))}
    </div>
  ),
  // Label and field rows
  settings: () => (
    <div className="ws-section divide-y divide-line overflow-hidden">
      {times(5).map((i) => (
        <div key={i} className="grid gap-2 px-4 py-4 sm:px-5 md:grid-cols-[220px_minmax(0,1fr)] md:gap-6">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-9 w-full max-w-md" />
        </div>
      ))}
    </div>
  ),
};

/** Placeholder for the content of a page whose header is already on screen. */
export function SkeletonBody({ shape = 'rows', rows, overview = false }) {
  const Shape = SHAPES[shape];
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      {overview && <OverviewBones />}
      <Shape rows={rows} />
    </div>
  );
}

/** Placeholder for a whole page: title, sentence, content. `width` matches the page's own max width. */
export function PageSkeleton({ shape = 'rows', rows, width = '', overview = false }) {
  const Shape = SHAPES[shape];
  const named = useSection(); // its title is on screen already
  return (
    <div role="status" aria-label="Loading" className={`w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8 ${width}`}>
      <div className={`space-y-2 pb-1 ${named ? 'max-lg:hidden' : ''}`}>
        {!named && <Bone className="h-9 w-44" />}
        <Bone className="h-3.5 w-72 max-w-full max-lg:hidden" />
      </div>
      {overview && <OverviewBones />}
      <Shape rows={rows} />
    </div>
  );
}

// What each screen looks like while its code and then its data arrive. The screens use the same entry,
// so a person sees one placeholder, not two.
const ROUTES = {
  '/dashboard': { shape: 'columns' },
  '/dashboard/reports': { shape: 'cards', overview: true },
  '/dashboard/week': { shape: 'cards' },
  '/calendar': { shape: 'sheet' },
  '/tasks': { overview: true },
  '/okrs': { overview: true },
  '/okrs/': { shape: 'columns' },
  '/setup/ready': { rows: 6 },
  '/customers': { rows: 6 },
  '/guide': { shape: 'cards' },
  '/pay': { rows: 5 },
  '/counts': { rows: 5 },
  '/customers/': { shape: 'columns' },
  '/projects': { rows: 4, overview: true },
  '/projects/': { shape: 'columns' },
  '/verifications': { shape: 'split', overview: true },
  '/departments': { shape: 'split', overview: true },
  '/members': { overview: true },
  '/attendance': { shape: 'sheet' },
  '/leaves': { rows: 4, width: 'max-w-4xl' },
  '/work-setup': { shape: 'settings', width: 'max-w-5xl' },
  '/company-profile': { shape: 'settings', width: 'max-w-5xl' },
  '/notifications': { width: 'max-w-3xl' },
  '/invites': { rows: 2, width: 'max-w-3xl' },
};

/** The placeholder for the current screen. */
export function RouteSkeleton() {
  const { pathname } = useLocation();
  if (pathname === '/profile') return <ProfileSkeleton />;
  const parent = pathname.replace(/[^/]+$/, '');
  return <PageSkeleton {...(ROUTES[pathname] || ROUTES[parent])} />;
}

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="w-full max-w-4xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <div className="ws-section flex items-center gap-4 p-5">
        <Bone className="h-20 w-20 shrink-0 !rounded-full" />
        <div className="space-y-2">
          <Bone className="h-5 w-40" />
          <Bone className="h-3.5 w-24" />
        </div>
      </div>
      <Panel lines={3} />
    </div>
  );
}

export default PageSkeleton;
