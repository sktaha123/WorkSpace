import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X } from 'lucide-react';
import { sentPreview } from '../../services/chatMemory';
import { messageTime } from '../../utils/chat';

/** A photo from a conversation over the whole screen. The preview shows until the full picture is here. */
export default function PhotoView({ msg, me, onClose }) {
  const [full, setFull] = useState(null); // the address that has loaded
  const closeRef = useRef(null);
  const open = Boolean(msg);

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
  }, [open, onClose]);

  if (!msg) return null;
  const small = sentPreview(msg.id) || msg.file_meta?.preview;
  const button = 'flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Photo" className="fixed inset-0 z-50 flex animate-fade-in flex-col bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="flex shrink-0 items-center gap-1 px-2 py-1.5">
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close photo" className={button}><X className="h-5 w-5" aria-hidden="true" /></button>
        <p className="min-w-0 flex-1 truncate text-sm text-white">
          {msg.sender_id === me ? 'You' : msg.sender?.name || 'Team member'} <span className="text-white/60">{messageTime(msg)}</span>
        </p>
        <a href={msg.file_url} target="_blank" rel="noreferrer" aria-label="Open in the browser" className={button}><ExternalLink className="h-5 w-5" aria-hidden="true" /></a>
      </div>
      <div className="relative min-h-0 flex-1" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {small && full !== msg.file_url && <img src={small} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />}
        <img src={msg.file_url} alt={msg.content || 'Photo'} onLoad={() => setFull(msg.file_url)} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
      </div>
      {msg.content && <p className="max-h-32 shrink-0 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 text-sm text-white">{msg.content}</p>}
    </div>,
    document.body,
  );
}
