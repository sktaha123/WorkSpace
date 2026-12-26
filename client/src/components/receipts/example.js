// The customer's page with made-up data, at /r/example. Shown to people who do not use Goalstrand yet.
export const EXAMPLE = 'example';

export const exampleReceipt = () => {
  const at = (hour, minute) => { const day = new Date(); day.setHours(hour, minute, 0, 0); return day.toISOString(); };
  return {
    company: { name: 'Patil Cooling', logo: null },
    customer: 'Sharma Clinic',
    title: 'Air conditioner repaired',
    message: 'The drain pipe was blocked. It is clean now and the water has stopped.',
    date: at(11, 0),
    done_by: 'Ravi Patil',
    checked_by: 'Meera Patil',
    answer: null,
    photos: [
      { id: 'before', kind: 'BEFORE', url: '/example/before.webp', taken_at: at(10, 12) },
      { id: 'after', kind: 'AFTER', url: '/example/after.webp', taken_at: at(11, 40) },
    ],
  };
};
