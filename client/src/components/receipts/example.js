// The customer's page with made-up data, at /r/example. Shown to people who do not use Goalstrand yet.
export const EXAMPLE = 'example';

export const exampleReceipt = () => {
  const at = (hour, minute) => { const day = new Date(); day.setHours(hour, minute, 0, 0); return day.toISOString(); };
  return {
    company: { name: 'Nila Studio', logo: null },
    customer: 'Lotus Dental',
    title: 'Your waiting area is ready',
    message: 'The table and the chairs are in place. You can use the room from today.',
    date: at(11, 0),
    done_by: 'Ravi Menon',
    checked_by: 'Meera Rao',
    answer: null,
    photos: [
      { id: 'after', kind: 'AFTER', url: '/site/proof.webp', taken_at: at(11, 40) },
    ],
  };
};
