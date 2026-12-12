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
  <div className="ws-card divide-y divide-line overflow-hidden">
    {times(rows).map((i) => <Row key={i} i={i} />)}
  </div>
);

const Panel = ({ lines = 4 }) => (
  <div className="ws-card space-y-3 p-4 sm:p-5">
    <Bone className="h-4 w-40" />
    {times(lines).map((i) => <Bone key={i} className={`h-3 ${i % 2 ? 'w-4/5' : 'w-full'}`} />)}
  </div>
);

const SHAPES = {
  // One list of people or things
  rows: ({ rows }) => <Rows rows={rows} />,
  // List on the left, the chosen item on the right
  split: () => (
    <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Rows rows={3} />
      <Panel lines={6} />
    </div>
  ),
  // Main column with a side column
  columns: () => (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Rows rows={4} />
      <Panel lines={5} />
    </div>
  ),
  // Task board
  board: () => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {times(4).map((column) => (
        <div key={column} className="space-y-3">
          <Bone className="h-4 w-24" />
          {times(column % 2 ? 1 : 2).map((card) => (
            <div key={card} className="ws-card space-y-3 p-3">
              <Bone className="h-3.5 w-4/5" />
              <Bone className="h-3 w-24" />
              <Bone className="h-6 w-full" />
            </div>
          ))}
        </div>
      ))}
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
    <div className="ws-card divide-y divide-line overflow-hidden">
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
    <div className="ws-card divide-y divide-line overflow-hidden">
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
export function SkeletonBody({ shape = 'rows', rows }) {
  const Shape = SHAPES[shape];
  return (
    <div role="status" aria-label="Loading">
      <Shape rows={rows} />
    </div>
  );
}

/** Placeholder for a whole page: title, sentence, content. `width` matches the page's own max width. */
export function PageSkeleton({ shape = 'rows', rows, width = '' }) {
  const Shape = SHAPES[shape];
  return (
    <div role="status" aria-label="Loading" className={`mx-auto w-full space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8 ${width}`}>
      <div className="space-y-2 pb-1">
        <Bone className="h-7 w-44" />
        <Bone className="h-3.5 w-72 max-w-full" />
      </div>
      <Shape rows={rows} />
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto w-full max-w-4xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <div className="ws-card flex items-center gap-4 p-5">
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
