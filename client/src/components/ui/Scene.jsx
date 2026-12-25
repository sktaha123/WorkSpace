// Small drawings for screens that have nothing in them yet. Each is a plain grey outline and one red thread that
// finishes it, like the icons and the logo's G. `line` is the outline, `thread` the red part, `dots` small filled points.
const SCENES = {
  // A sheet of paper; the thread runs through it as a tick.
  tasks: {
    line: 'M58 26h44a8 8 0 0 1 8 8v54a8 8 0 0 1-8 8H58a8 8 0 0 1-8-8V34a8 8 0 0 1 8-8zM64 44h32M64 82h20',
    thread: 'M4 78C20 66 34 80 48 70c6-4 10-10 14-8l12 9c3 2 5 1 7-2l19-23c10-12 24 6 56-14',
  },
  // Three layers held together by a thread around them.
  projects: {
    line: 'M80 20l36 16-36 16-36-16zM44 54l36 16 36-16M44 72l36 16 36-16',
    thread: 'M4 66c16-12 26-22 40-30M44 36v36c0 8 36 24 36 24s36-14 36-24V36c14 8 24 18 40 8',
  },
  // Two open rings, and the thread reaching the middle.
  goals: {
    line: 'M112 40a38 38 0 1 0 5 20M97 50a20 20 0 1 0 3 10',
    thread: 'M156 34c-14 18-24 8-34 18s-20 8-42 8', dots: [[80, 60]],
  },
  // A photo with a hill in it; the thread frames it and ends in a tick.
  reviews: {
    line: 'M58 30h44a8 8 0 0 1 8 8v36a8 8 0 0 1-8 8H58a8 8 0 0 1-8-8V38a8 8 0 0 1 8-8zM52 74l15-17a4 4 0 0 1 6 0l11 12 6-6a4 4 0 0 1 6 0l12 12',
    thread: 'M4 98c22-8 40 2 62-2 10-2 12-6 17-2l9 8c3 2 5 1 7-1l16-18c12-12 22 4 41-6', dots: [[97, 45]],
  },
  // Two people talking, joined by the thread.
  chat: {
    line: 'M38 24h40a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H54L42 68V58h-4a8 8 0 0 1-8-8V32a8 8 0 0 1 8-8zM96 48h26a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8h-4v10L106 82H82a8 8 0 0 1-8-8v-6',
    thread: 'M4 46c14-10 22 6 38-5h28c20 0 8 24 28 24h20c16 0 24-14 38-7',
  },
  // An envelope; the thread is its flap.
  inbox: {
    line: 'M108 38a8 8 0 0 1 2 6v36a8 8 0 0 1-8 8H58a8 8 0 0 1-8-8V44a8 8 0 0 1 2-6',
    thread: 'M4 58c14-14 30-24 48-20l24 24c3 3 5 3 8 0l24-24c16-4 30 16 48 4',
  },
  // A month; the thread crosses it and ties a knot on one day.
  calendar: {
    line: 'M56 30h48a8 8 0 0 1 8 8v46a8 8 0 0 1-8 8H56a8 8 0 0 1-8-8V38a8 8 0 0 1 8-8zM64 22v14M96 22v14M48 48h64',
    thread: 'M4 76c18-10 30 2 48-6 12-5 22-4 30-4a7 7 0 1 1 7 7c-8 0-8-8 2-8 22 0 34 12 65-2',
  },
  // A hammock between two posts, under a low sun.
  leave: {
    line: 'M34 28v66M126 28v66M20 94h28M112 94h28M70 38a12 12 0 0 1 24 0M82 18v-4M62 24l-3-3M102 24l3-3',
    thread: 'M34 44c16 34 76 34 92 0M34 44c18 46 74 46 92 0',
  },
  // Three people; one thread makes all their shoulders.
  people: {
    line: 'M50 46a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM91 36a11 11 0 1 1-22 0 11 11 0 0 1 22 0zM128 46a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    thread: 'M4 90c14 2 18-2 20-10 4-18 30-18 34 0 2 8 2 8 3 0 3-28 35-28 38 0 1 8 1 8 3 0 4-18 30-18 34 0 2 8 6 12 20 10',
  },
  // A cup of tea; the thread is its steam. For lists where everything is dealt with.
  rest: {
    line: 'M50 56h52v18a18 18 0 0 1-18 18H68a18 18 0 0 1-18-18zM102 62h6a9 9 0 0 1 0 18h-7M42 100h68',
    thread: 'M66 48c-8-10 8-14 0-26M78 48c-8-12 10-18 0-34M90 48c-8-10 8-14 0-26',
  },
  // The thread has come apart. For things that did not load.
  broken: {
    line: 'M40 88h80',
    thread: 'M4 62c18-14 28 10 44 0 10-6 14-16 22-10M156 58c-18 14-28-12-44-2-9 6-12 16-21 9', dots: [[80, 44]],
  },
};

export default function Scene({ name, className = 'h-28 w-40' }) {
  const { line, thread, dots = [] } = SCENES[name];
  return (
    <svg viewBox="0 0 160 110" fill="none" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={line} className="stroke-line-strong" strokeWidth="2" />
      <path d={thread} pathLength="1" className="ws-scene-thread" strokeWidth="2.2" />
      {dots.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" className="ws-scene-dot" />)}
    </svg>
  );
}
