// Where to go on after signing in with Google again, which leaves the app and comes back at its front door.
const KEY = 'ws_come_back';

export const comeBackTo = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
export const setComeBack = (path) => { try { sessionStorage.setItem(KEY, path); } catch { /* they find the way themselves */ } };
export const clearComeBack = () => { try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } };
