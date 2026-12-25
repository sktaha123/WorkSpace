import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { MAX_SECONDS } from '../../hooks/useVoice';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const SPEEDS = [1, 1.5, 2];

let playing = null; // one at a time

/** A voice message: play, how far it is, and how fast. The sound is fetched when it is first played. */
export function VoicePlayer({ url, duration, levels, mine }) {
  const audio = useRef(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState(1);
  const newest = useRef(url);
  useEffect(() => { newest.current = url; }, [url]);
  useEffect(() => () => { audio.current?.pause(); if (playing === audio.current) playing = null; }, []);

  const play = async () => {
    if (on) { audio.current.pause(); return; }
    if (!audio.current) {
      const sound = new Audio();
      sound.preload = 'auto';
      sound.onplay = () => setOn(true);
      sound.onpause = () => setOn(false);
      sound.ontimeupdate = () => setAt(sound.currentTime);
      sound.onended = () => { setOn(false); setAt(0); };
      audio.current = sound;
    }
    const sound = audio.current;
    // Links work for a while only: an unplayed or broken one is taken anew.
    if (!sound.src || sound.error) sound.src = newest.current;
    if (playing && playing !== sound) playing.pause();
    playing = sound;
    sound.playbackRate = speed;
    try { await sound.play(); } catch (err) {
      if (err.name !== 'AbortError') toast.error('This voice message could not be played.');
    }
  };
  const faster = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  const bars = levels || '1'.repeat(24);
  const reached = (at / duration) * bars.length;
  const Icon = on ? Pause : Play;
  return (
    <div className="flex w-64 max-w-full items-center gap-2.5 py-1 pl-1 pr-2">
      <button type="button" onClick={play} aria-label={on ? 'Pause' : `Play voice message, ${clock(duration)}`} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${mine ? 'bg-accent text-accent-fg' : 'bg-fg/10 text-fg'} active:opacity-70`}>
        <Icon className="h-4 w-4 fill-current" aria-hidden="true" />
      </button>
      <span className="flex h-7 min-w-0 flex-1 items-center gap-px" aria-hidden="true">
        {[...bars].map((bar, i) => <span key={i} className={`min-w-px flex-1 rounded-full ${i < reached ? 'bg-accent-text' : 'bg-fg/25'}`} style={{ height: `${12 + Number(bar) * 9.5}%` }} />)}
      </span>
      {on || at > 0
        ? <button type="button" onClick={faster} aria-label={`Speed ${speed}`} className="h-8 w-9 shrink-0 rounded-md text-center font-mono text-xs text-fg hover:bg-fg/10">{speed}x</button>
        : <span className="w-9 shrink-0 text-center font-mono text-xs text-fg-2">{clock(duration)}</span>}
    </div>
  );
}

/** Takes the place of the writing field while a voice message is recorded. */
export function VoiceRecorder({ voice, onSend }) {
  const { state, seconds, level, cancel } = voice;
  const left = MAX_SECONDS - seconds;
  return (
    <div data-unsent className="flex items-center gap-2 rounded-3xl border border-line-strong bg-surface p-1">
      <button type="button" onClick={cancel} aria-label="Delete the recording" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg"><Trash2 className="h-[18px] w-[18px]" aria-hidden="true" /></button>
      <span className={`h-2 w-2 shrink-0 rounded-full ${state === 'recording' ? 'bg-bad' : 'bg-fg-3'}`} aria-hidden="true" />
      <span className="w-10 shrink-0 font-mono text-sm text-fg">{clock(seconds)}</span>
      {state === 'recording' && left > 10
        ? <span className="flex h-7 min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden" aria-hidden="true">{level.map((v, i) => <span key={i} className="w-0.5 shrink-0 rounded-full bg-fg-3" style={{ height: `${Math.min(100, 10 + v * 400)}%` }} />)}</span>
        : <span className="min-w-0 flex-1 truncate text-sm text-fg-2">{state === 'starting' ? 'Starting the microphone' : state === 'stopped' ? 'Ready to send' : `${Math.ceil(left)} seconds left`}</span>}
      <span role="status" className="sr-only">{state === 'recording' ? 'Recording' : state === 'stopped' ? 'Recording stopped' : ''}</span>
      <button type="button" onClick={onSend} disabled={state === 'starting'} aria-label="Send voice message" className="ws-btn-primary !h-10 !w-10 shrink-0 !rounded-xl !p-0"><Send className="h-4 w-4" aria-hidden="true" /></button>
    </div>
  );
}
