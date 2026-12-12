// WorkSphere's navigation icons. 24px grid, 1.6 stroke, and on most of them one solid "node" that
// grows slightly when the row is hovered (styles: .ws-ic in index.css).
function Icon({ className = 'w-4 h-4', children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`ws-ic ${className}`}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const Node = ({ x, y, r = 2 }) => <circle className="node" cx={x} cy={y} r={r} />;

export const HomeIcon = (props) => (
  <Icon {...props}>
    <path d="M4 11 12 4.5 20 11v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" />
    <Node x={12} y={14} r={2.3} />
  </Icon>
);

export const GoalsIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4.8" />
    <Node x={12} y={12} r={1.9} />
  </Icon>
);

export const ProjectsIcon = (props) => (
  <Icon {...props}>
    <path d="M12 3.5 21 8.5l-9 5-9-5z" />
    <path d="M4 13.5l8 4.5 8-4.5" />
    <Node x={12} y={8.5} r={1.8} />
  </Icon>
);

export const TasksIcon = (props) => (
  <Icon {...props}>
    <rect x="3.5" y="4.5" width="15.5" height="15.5" rx="5" />
    <path d="M7.5 12.5l2.7 2.7 5-5.4" />
    <Node x={19.5} y={4.5} r={2.4} />
  </Icon>
);

export const ReviewIcon = (props) => (
  <Icon {...props}>
    <path d="M3.5 13.5 6 5.5h12l2.5 8V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" />
    <path d="M3.5 13.5H9a3 3 0 0 0 6 0h5.5" />
    <Node x={12} y={9} r={1.9} />
  </Icon>
);

export const DepartmentsIcon = (props) => (
  <Icon {...props}>
    <rect x="9" y="3.5" width="6" height="5" rx="1.5" />
    <rect x="3" y="15.5" width="6" height="5" rx="1.5" />
    <rect x="15" y="15.5" width="6" height="5" rx="1.5" />
    <path d="M12 8.5V12M6 15.5V12h12v3.5" />
  </Icon>
);

export const AttendanceIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 7v5l3.4 2" />
    <Node x={12} y={12} r={1.6} />
  </Icon>
);

export const LeaveIcon = (props) => (
  <Icon {...props}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
    <Node x={15.5} y={15.5} r={2} />
  </Icon>
);

export const ChatIcon = (props) => (
  <Icon {...props}>
    <path d="M4 5.5h16V17H10l-6 4z" />
    <Node x={8.5} y={11.3} r={1.2} />
    <Node x={12} y={11.3} r={1.2} />
    <Node x={15.5} y={11.3} r={1.2} />
  </Icon>
);

export const PeopleIcon = (props) => (
  <Icon {...props}>
    <circle cx="9" cy="8.5" r="3.4" />
    <path d="M3 19.5a6 6 0 0 1 12 0M16 13.5a5 5 0 0 1 5 5" />
    <Node x={17} y={8} r={2.4} />
  </Icon>
);

export const CompanyIcon = (props) => (
  <Icon {...props}>
    <path d="M5 20.5v-16h9v16M14 9.5h5v11M3 20.5h18" />
    <path d="M8 8.5h3M8 12h3M8 15.5h3" />
  </Icon>
);

export const SettingsIcon = (props) => (
  <Icon {...props}>
    <path d="M4 7.5h16M4 16.5h16" />
    <Node x={9} y={7.5} r={2.6} />
    <Node x={15} y={16.5} r={2.6} />
  </Icon>
);

export const SearchIcon = (props) => (
  <Icon {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4 4" />
  </Icon>
);

export const PlusIcon = (props) => (
  <Icon {...props}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const ShieldIcon = (props) => (
  <Icon {...props}>
    <path d="M12 3.5 19.5 6v6c0 4.5-3.2 7.3-7.5 8.5C7.7 19.3 4.5 16.5 4.5 12V6z" />
    <path d="M8.8 12.2l2.3 2.3 4.2-4.5" />
  </Icon>
);

export const BellIcon = (props) => (
  <Icon {...props}>
    <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
    <Node x={17.5} y={6} r={2.4} />
  </Icon>
);
