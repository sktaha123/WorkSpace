import Avatar from '../ui/Avatar';

const DOTS = { xs: 'h-2 w-2', md: 'h-2.5 w-2.5', lg: 'h-3 w-3' };

/** The picture of a person, with a dot when they are online. */
export function PersonFace({ name, src, online, size = 'lg' }) {
  return (
    <span className="relative flex shrink-0">
      <Avatar name={name} src={src} size={size} />
      {online && <span className={`absolute bottom-0 right-0 rounded-full bg-ok ring-2 ring-canvas ${DOTS[size]}`} title="Online" />}
    </span>
  );
}

/** What a chat is recognised by: round for a person, square for a chat of many. That of the whole company carries its mark. */
export default function ChatFace({ chat, company, person, online, size = 'lg' }) {
  return chat.type === 'DIRECT'
    ? <PersonFace name={chat.name} src={chat.recipient?.avatar_url || person?.avatar_url} online={online} size={size} />
    : <Avatar name={chat.type === 'COMPANY' ? company?.name : chat.name} src={chat.type === 'COMPANY' ? company?.logo : null} size={size} square />;
}
