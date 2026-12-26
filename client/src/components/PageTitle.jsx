/** The one large title of a screen. Every screen has it, in the same place and size. */
export default function PageTitle({ children }) {
  return <h1 className="font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg">{children}</h1>;
}
