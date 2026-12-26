import { Megaphone } from 'lucide-react';
import Avatar from '../ui/Avatar';

const DOTS = { xs: 'h-2 w-2', md: 'h-2.5 w-2.5', lg: 'h-3 w-3' };

/** The picture of a person, with a dot when they are online. */
export function PersonFace({ name, src, online, size = 'lg' }) {
  return (
    <span className="relative flex shrink-0">
      <Avatar name={name} src={src} size={size} />
      {online && <span className={`absolute bottom-0 right-0 rounded-full bg-ok ring-2 ring-surface ${DOTS[size]}`} title="Online" />}
    </span>
  );
}

/** What a chat is recognised by: round for a person, square for a chat of many. That of the whole company carries its mark, its announcements a megaphone. */
export default function ChatFace({ chat, company, person, online, size = 'lg' }) {
  if (chat.type === 'ANNOUNCEMENT') return <span className={`flex shrink-0 items-center justify-center rounded-[14px] bg-surface-3 text-fg-2 ${size === 'lg' ? 'h-10 w-10' : 'h-9 w-9'}`}><Megaphone className="h-5 w-5" aria-hidden="true" /></span>;
  return chat.type === 'DIRECT'
    ? <PersonFace name={chat.name} src={chat.recipient?.avatar_url || person?.avatar_url} online={online} size={size} />
    : <Avatar name={chat.type === 'COMPANY' ? company?.name : chat.name} src={chat.type === 'COMPANY' ? company?.logo : null} size={size} square className="!rounded-[14px]" />;
}
