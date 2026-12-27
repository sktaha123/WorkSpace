// Where the tour stops. The words are those of the places themselves (utils/places.js); a place this person does not have is left out.
const STOPS = ['tasks', 'customers', 'projects', 'chat', 'people', 'leave', 'pay', 'goals', 'settings'];

const COMPANY = { target: '.tour-company', title: 'Your company', body: 'Its name is always here. In more than one company, switch from here.' };
const GUIDE = { target: '.tour-guide', title: 'What you can do', body: 'Not sure where something is? This lists everything, and takes you there.' };

export default function tourSteps(places) {
  const stops = STOPS.map((id) => places.find((place) => place.id === id)).filter(Boolean);
  return [COMPANY, ...stops.map((place) => ({ target: `.tour-${place.id}`, title: place.label, body: place.text })), GUIDE];
}
