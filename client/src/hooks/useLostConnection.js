import { useEffect, useState } from 'react';

const GRACE_MS = 3000; // a short drop, or the first connection, is not worth mentioning

/** True while the live connection has been down for a few seconds. */
export default function useLostConnection(socket) {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const down = () => { clearTimeout(timer); timer = setTimeout(() => setLost(true), GRACE_MS); };
    const up = () => { clearTimeout(timer); setLost(false); };
    if (!socket.connected) down();
    socket.on('connect', up);
    socket.on('disconnect', down);
    return () => { clearTimeout(timer); socket.off('connect', up); socket.off('disconnect', down); };
  }, [socket]);
  return lost;
}
