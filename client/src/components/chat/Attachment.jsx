import { useState } from 'react';
import { FileText } from 'lucide-react';
import { sentPreview } from '../../services/chatMemory';
import { VoicePlayer } from './Voice';
import { fileSize } from '../../utils/files';

const MAX_WIDTH = 240;
const MAX_HEIGHT = 300;

// The space is kept before the picture is here, so the conversation does not jump.
const box = ({ width, height }) => {
  if (!width || !height) return { width: MAX_WIDTH, height: MAX_WIDTH * 0.75 };
  const scale = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height, 1);
  return { width: Math.max(72, Math.round(width * scale)), height: Math.max(48, Math.round(height * scale)) };
};

/** The photo, file or voice of a message. */
export default function Attachment({ msg, mine, onOpen }) {
  const { file_name: name, file_url: url, file_meta: meta } = msg;
  const [broken, setBroken] = useState(null);
  if (meta?.removed) return <p className="px-2 pt-1 text-sm italic leading-relaxed text-fg-2">{name}, removed to free space</p>;
  if (!url) return <p className="px-2 pt-1 text-sm italic leading-relaxed text-fg-2">{name || 'File'} is not available</p>;

  if (meta?.type?.startsWith('audio/') && meta.duration) return <VoicePlayer url={url} duration={meta.duration} levels={meta.levels} mine={mine} />;

  const source = sentPreview(msg.id) || meta?.preview || url;
  if (meta?.type?.startsWith('image/') && broken !== source) {
    return (
      <button type="button" onClick={() => onOpen(msg)} aria-label="Open photo" style={box(meta)} className="my-1 block max-w-full overflow-hidden rounded-xl bg-fg/5">
        <img src={source} alt="" draggable="false" loading="lazy" decoding="async" onError={() => setBroken(source)} className={`h-full w-full object-cover ${msg._unsent ? 'opacity-70' : ''}`} />
      </button>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" draggable="false" className="my-1 flex w-64 max-w-full items-center gap-3 rounded-xl bg-fg/5 px-3 py-2.5 hover:bg-fg/10">
      <FileText className="h-5 w-5 shrink-0 text-fg-3" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-fg">{name || 'File'}</span>
        {meta?.size > 0 && <span className="block text-xs text-fg-3">{fileSize(meta.size)}</span>}
      </span>
    </a>
  );
}
