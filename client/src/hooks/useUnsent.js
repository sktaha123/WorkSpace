import { useMemo, useSyncExternalStore } from 'react';
import { subscribe, unsent } from '../services/outbox';
import { sentPreview, setSentPreview } from '../services/chatMemory';

// One address per photo or file for as long as the app is open.
const urls = new Map();
const urlOf = (item) => {
  if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(item.file.file));
  return urls.get(item.id);
};
const previewOf = (item) => {
  if (!sentPreview(item.id)) setSentPreview(item.id, URL.createObjectURL(item.file.preview || item.file.file));
  return sentPreview(item.id);
};

/** This person's unsent messages in the shape of messages: { chatId: [message] }. `_unsent` is 'sending', 'waiting' or 'failed'. */
export default function useUnsent(user) {
  const items = useSyncExternalStore(subscribe, unsent);
  return useMemo(() => {
    const byChat = {};
    for (const item of items) {
      if (item.userId !== user?.id) continue;
      const { file } = item;
      (byChat[item.chatId] ||= []).push({
        id: item.id,
        chat_id: item.chatId,
        _unsent: item.failed ? 'failed' : item.tried ? 'waiting' : 'sending',
        _reason: item.reason,
        content: item.content,
        mentions: item.mentions,
        sender_id: item.userId,
        sender: { name: user.name, avatar_url: user.avatar_url },
        created_at: item.createdAt,
        reactions: [],
        reply: item.reply,
        ...(item.task && { shared_task_id: item.task.id, shared_task: item.task }),
        ...(item.poll && { poll: item.poll }),
        ...(file && {
          file_url: urlOf(item),
          file_name: file.photo ? 'Photo' : file.duration ? 'Voice message' : file.file.name,
          file_meta: { type: file.file.type, size: file.file.size, width: file.width, height: file.height, duration: file.duration, levels: file.levels, ...(file.photo && { preview: previewOf(item) }) },
        }),
      });
    }
    return byChat;
  }, [items, user?.id, user?.name, user?.avatar_url]);
}
