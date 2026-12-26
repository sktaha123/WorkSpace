// The customer's page with made-up data, at /r/example. Shown to people who do not use Goalstrand yet.
export const EXAMPLE = 'example';

export const exampleReceipt = () => {
  const at = (hour, minute, daysAgo = 0) => { const day = new Date(); day.setDate(day.getDate() - daysAgo); day.setHours(hour, minute, 0, 0); return day.toISOString(); };
  return {
    company: { name: 'Nila Studio', logo: null },
    customer: 'Café Marigold',
    title: 'Your café is ready',
    message: 'Everything is in place, the plants by the window too. You can open tomorrow.',
    date: at(11, 0),
    done_by: 'Ravi Menon',
    checked_by: 'Meera Rao',
    answer: null,
    photos: [
      { id: 'before', kind: 'BEFORE', url: '/example/before.webp', taken_at: at(10, 12, 29) },
      { id: 'after', kind: 'AFTER', url: '/example/after.webp', taken_at: at(11, 40) },
    ],
  };
};
