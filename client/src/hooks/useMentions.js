import { useRef, useState } from 'react';
import { matching, mentionAt, mentionsIn } from '../utils/mentions';

/**
 * Mentioning people while writing. `people`: [{ id, name, username, avatar_url }] who can be mentioned here; empty
 * switches it off. `list` is what to choose from now, or empty; `onKey` returns true when it used the key.
 */
export default function useMentions({ people, text, setText, field }) {
  const [caret, setCaret] = useState(0);
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(null); // the "@" whose list was closed with Escape
  const picked = useRef(new Set());

  const typing = people.length ? mentionAt(text, caret) : null;
  const found = typing && typing.start !== closed ? matching(people, typing.query) : [];
  // The whole name is there already.
  const list = found.some((p) => p.name.toLowerCase() === typing.query.toLowerCase()) ? [] : found;
  const active = Math.min(index, list.length - 1);

  const pick = (person) => {
    const before = `${text.slice(0, typing.start)}@${person.name} `;
    picked.current.add(person.id);
    setText(before + text.slice(caret).replace(/^ /, ''));
    setCaret(before.length);
    setIndex(0);
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(before.length, before.length); });
  };

  return {
    list,
    active,
    pick,
    onCaret: (e) => {
      const at = e.target.selectionStart;
      if (at === caret) return;
      setCaret(at);
      setIndex(0);
      if (closed !== null && mentionAt(e.target.value, at)?.start !== closed) setClosed(null);
    },
    onKey: (e) => {
      if (!list.length || e.nativeEvent.isComposing) return false;
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) setIndex((active + step + list.length) % list.length);
      else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') pick(list[active]);
      else if (e.key === 'Escape') setClosed(typing.start);
      else return false;
      e.preventDefault();
      return true;
    },
    /** Who `content` mentions. `before`: the mentions of a message that is being edited. */
    read: (content, before = []) => mentionsIn(content, people, new Set([...picked.current, ...before.map((m) => m.id)])),
    reset: () => { picked.current = new Set(); setClosed(null); setIndex(0); },
  };
}
