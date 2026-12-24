import { useCallback, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { MAX_FILE_MB, documentType, fileSize } from '../utils/files';
import { PhotoError, photoWithPreview } from '../utils/photo';

const MAX = 10; // at once

const prepare = async (file) => {
  const type = documentType(file.name);
  if (!type) {
    if (!file.type.startsWith('image/')) throw new PhotoError(`${file.name} cannot be sent. Photos, PDF, Word, Excel, PowerPoint and text files can.`);
    const photo = await photoWithPreview(file);
    if (photo.file.size <= MAX_FILE_MB * 1024 * 1024) return { ...photo, photo: true, url: URL.createObjectURL(photo.preview || photo.file) };
  } else if (file.size <= MAX_FILE_MB * 1024 * 1024) {
    return { file: new File([file], file.name, { type }) };
  }
  throw new PhotoError(`${file.name} is ${fileSize(file.size)}. Files can be up to ${MAX_FILE_MB} MB.`);
};

/** Photos and files chosen for the next message of a conversation, made ready while the person is still typing. */
export default function useAttachments(chatId) {
  const [chosen, setChosen] = useState([]); // [{ id, chatId, name, ready }]
  const ids = useRef(0);
  const items = chosen.filter((item) => item.chatId === chatId);

  const drop = useCallback((id) => setChosen((list) => list.filter((item) => item.id !== id)), []);

  const add = async (files) => {
    if (!chatId || !files.length) return;
    const room = MAX - items.length;
    if (files.length > room) toast(`You can send ${MAX} at a time.`);
    const added = files.slice(0, room).map((file) => { ids.current += 1; return { id: ids.current, chatId, name: file.name, source: file }; });
    setChosen((list) => [...list, ...added.map(({ id, name }) => ({ id, chatId, name }))]);
    // One after the other: several large photos together can be too much for a phone's memory.
    for (const { id, source } of added) {
      try {
        const ready = await prepare(source);
        setChosen((list) => list.map((item) => (item.id === id ? { ...item, ready } : item)));
      } catch (err) {
        drop(id);
        toast.error(err instanceof PhotoError ? err.message : `Could not open ${source.name}.`);
      }
    }
  };

  const clear = useCallback(() => setChosen((list) => list.filter((item) => item.chatId !== chatId)), [chatId]);

  return { items, waiting: items.some((item) => !item.ready), add, drop, clear };
}
