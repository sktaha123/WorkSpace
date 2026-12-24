import { createContext, useContext } from 'react';

export const LiveContext = createContext({ reviews: 0, inbox: 0, chat: 0 });

/** How many things wait for this person: tasks to review, unread notifications and unread messages. */
export const useCounts = () => useContext(LiveContext);
