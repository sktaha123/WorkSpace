// Goalstrand's icons, drawn like the logo's G: one smooth line that is left open, and one short
// "thread" that finishes it. 24px grid, round ends, no fills. The thread takes the accent where a
// parent sets --ws-ic-thread (the open tab), and the icon's own colour everywhere else.
function icon(line, thread) {
  return function Icon({ className = 'w-4 h-4' }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`ws-ic ${className}`} aria-hidden="true">
        <path d={line} />
        <path d={thread} className="ws-ic-thread" />
      </svg>
    );
  };
}

export const HomeIcon = icon('M4.5 19.5v-7.3a3 3 0 0 1 1.1-2.3l4.5-3.7a3 3 0 0 1 3.8 0l4.5 3.7a3 3 0 0 1 1.1 2.3v7.3', 'M9 19.5h6');
export const GoalsIcon = icon('M18.4 6.6A8.4 8.4 0 1 0 20.4 12M14.8 9.4A3.8 3.8 0 1 0 15.8 12', 'M20.4 12H12');
export const ProjectsIcon = icon('M10.6 4.9 4.9 7.8a.8.8 0 0 0 0 1.4l5.7 2.9a3 3 0 0 0 2.8 0l5.7-2.9a.8.8 0 0 0 0-1.4l-5.7-2.9a3 3 0 0 0-2.8 0z', 'M4.5 14.6l6.1 3.1a3 3 0 0 0 2.8 0l6.1-3.1');
export const TasksIcon = icon('M19.5 13v2.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4h6', 'M9 11.4l3 3 7.5-8');
export const ReviewIcon = icon('M4.5 13v2.5a4 4 0 0 0 4 4h7a4 4 0 0 0 4-4V13', 'M8 9l3.2 3.2L17 5.5');
export const DepartmentsIcon = icon('M6 19.5V17a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2.5M12 13V8.5', 'M9 4.5h6');
export const AttendanceIcon = icon('M15.6 4.5A8.4 8.4 0 1 0 20 9.4', 'M12 7.8V12l2.8 1.8');
export const CalendarIcon = icon('M19.5 13v2.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4h7a4 4 0 0 1 4 2.6M8.5 4v2.5M15.5 4v2.5', 'M8.5 12.5h4');
export const LeaveIcon = icon('M7 15.5a5 5 0 0 1 10 0M12 4.5v2.2M4.6 8.1l1.6 1.6M19.4 8.1l-1.6 1.6', 'M4 19.5h16');
export const ChatIcon = icon('M17 5.8A8 8 0 0 0 5.2 16.2L4.2 19.8l3.8-1A8 8 0 0 0 20 12.5', 'M9.3 12h5');
export const PeopleIcon = icon('M12.4 8.3a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0zM3 19.5a6 6 0 0 1 12 0', 'M16 5.4a3.4 3.4 0 0 1 0 5.8M18.2 14.6a6 6 0 0 1 2.8 4.9');
export const CustomersIcon = icon('M18.5 12v4.5a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3M14 9.6a2 2 0 1 1-4 0 2 2 0 0 1 4 0z', 'M8.8 16.2a3.3 3.3 0 0 1 6.4 0');
export const CountIcon = icon('M6 19.5V6M10 19.5V6M14 19.5V6M18 19.5V6', 'M3.8 16.2 20.2 9');
export const PayIcon = icon('M20 12.5v3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3h10a3 3 0 0 1 2.6 1.5', 'M14.2 12a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0z');
export const ReportsIcon = icon('M5.5 19.5v-5M12 19.5v-10', 'M18.5 19.5v-15');
export const CompanyIcon = icon('M5 19.5V8a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v11.5M14 11h2a3 3 0 0 1 3 3v5.5', 'M8.2 10h2.6');
export const SettingsIcon = icon('M4 8h4.6M13.4 8H20M13.4 8a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0z', 'M4 16h8.6M17.4 16H20M17.4 16a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0z');
export const MenuIcon = icon('M4.5 9h15', 'M4.5 15h9');
export const SearchIcon = icon('M17.2 9.4a6.6 6.6 0 1 1-3.7-4', 'M15.9 15.9l3.6 3.6');
export const PlusIcon = icon('M5 12h14', 'M12 5v14');
export const ShieldIcon = icon('M19 9.5V12c0 4-3 6.7-7 8-4-1.3-7-4-7-8V7.3a1 1 0 0 1 .7-1L12 4l3.5 1.3', 'M9 11.3l2.8 2.8L19 6.5');
export const CameraIcon = icon('M19.6 12v3.5a3 3 0 0 1-3 3H7.4a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3h1l1.3-2h4.6l1.3 2h1a3 3 0 0 1 2.3 1', 'M15 12.8a3 3 0 1 1-3-3');
export const BoxIcon = icon('M12 12.4v6.8l-6.6-3.3a1 1 0 0 1-.6-.9V9M12 19.2l6.6-3.3a1 1 0 0 0 .6-.9V9M4.8 8.4 12 4.8l7.2 3.6', 'M4.8 8.6 12 12.2l7.2-3.6');
export const AwayIcon = icon('M13.4 8.3a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0zM4 19.5a6 6 0 0 1 12 0', 'M16.6 10.4l4 4M20.6 10.4l-4 4');
export const HelpIcon = icon('M18.4 6.6A8.4 8.4 0 1 0 20.4 12', 'M9.5 9.7a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.8M12 16.7v.1');
export const WriteIcon = icon('M4.8 19.2l.8-3.9L15.4 5.5a2.2 2.2 0 0 1 3.1 3.1L8.7 18.4z', 'M13.5 19.4h6');
export const BellIcon = icon('M17.3 8.3A5.7 5.7 0 0 0 6.3 10.3v2.5c0 1.6-1.6 2.2-1.6 4.2h14.6c0-2-1.6-2.6-1.6-4.2v-.8', 'M10 20.2h4');
