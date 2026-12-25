import { useEffect, useRef } from 'react';

/** For pages that scroll themselves: back to the top when `key` changes. */
export default function useScrollTop(key) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [key]);
  return ref;
}
