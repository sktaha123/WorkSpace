import { createContext, useContext } from 'react';

export const LiveContext = createContext({ reviews: 0, inbox: 0 });

/** How many things wait for this person: tasks to review and unread notifications. */
export const useCounts = () => useContext(LiveContext);
