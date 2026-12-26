import { Link } from 'react-router-dom';
import { Logo } from '../components/Brand';
import useScrollTop from '../hooks/useScrollTop';

const CHANGED = '26 December 2026';

// Each line says what the app really does. Change it in the same pull request as the behaviour.
const PAGES = {
  privacy: {
    title: 'Privacy',
    intro: 'What Goalstrand keeps, who sees it, and where it is.',
    parts: [
      ['What we keep', [
        'Your account: name, email address and username, and a photo, phone number and short bio if you add them.',
        'Your password is stored only in scrambled form. If you sign in with Google, we get your name, email address and picture from Google, never your password.',
        'Your company’s work: goals, projects, tasks, photos of finished work, messages, voice messages, files, attendance and leave.',
        'When a screen crashes: the kind of error, the place in our code, the page and the kind of phone or browser. Not who you are, and nothing you wrote.',
        'For customers: the name the company typed, when their page was first opened, and what they answered.',
      ]],
      ['What we do not do', [
        'We do not sell your data, show ads or use trackers.',
        'We do not save where you are. Photos taken with the camera in the app carry no location.',
      ]],
      ['Who can see it', [
        'People in your company, as far as their role allows. Owners, admins and managers see more than employees.',
        'Direct messages are shown only to the two people in them.',
        'Other people on Goalstrand can find your name, username and photo by searching. In your profile you choose who sees your bio, skills, phone number and companies.',
        'A customer sees only the page the company sends. Anyone who has that link can open it for 90 days, unless the company turns it off.',
        'The people who run Goalstrand can reach the stored data to keep it working and fix problems.',
      ]],
      ['Where it is', [
        'The database, files and sign-in are with Supabase in Singapore, the server is with Render in Singapore, and the website is with Vercel. Fonts come from Google. These companies see your internet address when your device connects to them.',
        'Phone alerts travel through the maker of your browser, such as Google or Apple.',
        'Your phone keeps you signed in and keeps a copy of screens you opened, so they work without internet. Signing out removes the copy.',
      ]],
      ['How long', [
        'Work stays while the company uses Goalstrand. An owner can clear old chat files, and people who may delete a task delete its photos with it.',
        'An owner can remove you from the company at any time. The work you did there stays with the company.',
        'You can delete your account in your profile. It closes at once, and you have 7 days to change your mind. Then your login, email address, phone number, photo, bio, skills, notifications and followers are removed for good.',
        'Work you did stays with the company after that: tasks, photos, approvals, attendance, leave and messages. Your name stays on it, marked as left.',
        'If you own a company, hand it to someone else or close it before you delete your account.',
        'When an owner closes a company, nobody can open it any more. The owner has 30 days to open it again. Then its tasks, photos, chats, goals, attendance and files are deleted for good.',
      ]],
    ],
  },
  terms: {
    title: 'Terms',
    intro: 'The rules for using Goalstrand, kept short.',
    parts: [
      ['Your account', [
        'Use your real name and keep your password to yourself.',
        'You are responsible for what is done with your account.',
      ]],
      ['Your work stays yours', [
        'What you and your company put in Goalstrand belongs to you. We use it only to run the service for you.',
        'The owner of a company decides who joins it and what they may do.',
      ]],
      ['Photos and customers', [
        'Tell people when you photograph them, their home or their things, and send a customer only what you are allowed to share.',
        'The time on a photo helps you trust it. It is not a legal certificate, and a photo can still be misleading.',
      ]],
      ['Please do not', [
        'Break the law with it, harm or trick anyone, or upload things that are not yours to share.',
        'Try to get into other companies’ data, overload the service or get around its limits.',
        'We can suspend accounts and companies that do this.',
      ]],
      ['What to expect', [
        'Goalstrand is free right now. If paid plans come, you will be told before anything costs money.',
        'We work to keep it running and correct, but it can stop or make mistakes. Keep your own copy of anything you cannot lose.',
        'If these rules change, the date below changes too.',
      ]],
    ],
  },
};

export default function LegalPage({ page }) {
  const { title, intro, parts } = PAGES[page];
  const other = page === 'privacy' ? 'terms' : 'privacy';
  const top = useScrollTop(page);
  return (
    // The page root never scrolls (see index.css), so this does.
    <div ref={top} className="fixed inset-0 overflow-y-auto bg-canvas text-fg">
      <div className="mx-auto max-w-2xl px-5 pb-16 pt-5 sm:px-8">
        <Link to="/" className="inline-flex min-h-11 items-center" aria-label="Goalstrand home"><Logo className="h-[1.375rem]" /></Link>
        <main>
          <h1 className="mt-10 font-display text-4xl font-medium tracking-[-0.025em]">{title}</h1>
          <p className="mt-2 text-lg text-fg-2">{intro}</p>
          {parts.map(([heading, lines]) => (
            <section key={heading} className="mt-10 border-t border-line pt-5">
              <h2 className="text-lg font-semibold">{heading}</h2>
              <ul className="mt-3 space-y-3 text-base leading-relaxed text-fg-2">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
            </section>
          ))}
        </main>
        <p className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-fg-3">
          Last changed {CHANGED}
          <Link to={`/${other}`} className="inline-flex min-h-11 items-center text-fg-2 underline underline-offset-4 hover:text-fg">{PAGES[other].title}</Link>
        </p>
      </div>
    </div>
  );
}
