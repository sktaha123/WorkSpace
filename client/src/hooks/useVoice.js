import { useCallback, useEffect, useRef, useState } from 'react';

export const MAX_SECONDS = 120;
const BITS = 24000; // speech stays clear: about 0.2 MB a minute
const LEVELS = 40; // bars kept with a message
const SAMPLE_MS = 100;
// iPhones record the second, the others the first.
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

/** `count` bars from all the samples, as digits from 0 to 9, the loudest at 9. */
const barsOf = (samples, count) => {
  if (!samples.length) return '';
  const loudest = Math.max(...samples, 0.02);
  const bars = Math.min(count, samples.length);
  return Array.from({ length: bars }, (_, i) => {
    const part = samples.slice(Math.floor((i * samples.length) / bars), Math.max(Math.floor(((i + 1) * samples.length) / bars), Math.floor((i * samples.length) / bars) + 1));
    return Math.round((Math.max(...part) / loudest) * 9);
  }).join('');
};

const problemOf = (err) => (err?.name === 'NotAllowedError' ? 'The microphone is off for this app. Turn it on in your browser or phone settings.'
  : err?.name === 'NotFoundError' ? 'No microphone was found.'
  : 'The microphone could not be started. Try again.');

/**
 * Records one voice message. `state`: 'idle' | 'starting' | 'recording' | 'stopped' (the time is up, or something else
 * took the microphone: what was said is kept). `finish()` resolves to { file, duration, levels }, or null when nothing
 * was said. `cancel()` throws it away.
 */
export default function useVoice(onProblem) {
  const [state, setState] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState([]); // the last samples, for the moving bars
  const run = useRef(null);

  const release = (current) => {
    clearInterval(current.timer);
    current.stream?.getTracks().forEach((track) => track.stop());
    current.context?.close().catch(() => {});
  };
  const cancel = useCallback(() => {
    const current = run.current;
    run.current = null;
    if (current) {
      if (current.recorder && current.recorder.state !== 'inactive') current.recorder.stop();
      release(current);
    }
    setState('idle');
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = async () => {
    if (run.current) return;
    const current = { chunks: [], samples: [], ended: null };
    run.current = current;
    setState('starting'); setSeconds(0); setLevel([]);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      current.stream = stream;
      if (run.current !== current) { release(current); return; } // cancelled while the phone was asking
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: BITS });
      current.recorder = recorder;
      current.done = new Promise((resolve) => {
        recorder.onstop = () => {
          current.ended ??= performance.now();
          release(current);
          if (run.current === current) setState('stopped');
          resolve();
        };
      });
      recorder.ondataavailable = (e) => { if (e.data.size) current.chunks.push(e.data); };
      const stop = () => { if (recorder.state !== 'inactive') { current.ended = performance.now(); recorder.stop(); } };
      current.stop = stop;
      stream.getAudioTracks()[0].onended = stop; // a call came in

      let hear = () => 0;
      try {
        current.context = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = current.context.createAnalyser();
        analyser.fftSize = 1024;
        current.context.createMediaStreamSource(stream).connect(analyser);
        const wave = new Uint8Array(analyser.fftSize);
        hear = () => { analyser.getByteTimeDomainData(wave); return Math.sqrt(wave.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / wave.length); };
      } catch { /* the bars stay flat */ }

      recorder.start(1000);
      current.began = performance.now();
      setState('recording');
      current.timer = setInterval(() => {
        const passed = (performance.now() - current.began) / 1000;
        current.samples.push(hear());
        setLevel(current.samples.slice(-LEVELS));
        setSeconds(Math.min(passed, MAX_SECONDS));
        if (passed >= MAX_SECONDS) stop();
      }, SAMPLE_MS);
    } catch (err) {
      console.warn('Microphone:', err?.message);
      if (run.current === current) { cancel(); onProblem(problemOf(err)); }
    }
  };

  const finish = async () => {
    const current = run.current;
    if (!current?.recorder) return null;
    current.stop();
    await current.done;
    if (run.current !== current) return null;
    run.current = null;
    setState('idle');
    const duration = Math.min((current.ended - current.began) / 1000, MAX_SECONDS);
    if (duration < 0.7 || !current.chunks.length) return null;
    const type = (current.recorder.mimeType || current.chunks[0].type || 'audio/webm').split(';')[0];
    return {
      file: new File(current.chunks, `voice.${type.split('/')[1]}`, { type }),
      duration: Math.max(1, Math.round(duration)),
      levels: barsOf(current.samples, LEVELS),
    };
  };

  return { state, seconds, level, start, finish, cancel };
}
