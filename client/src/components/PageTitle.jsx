/** The one large title of a screen. Every screen has it, in the same place and size. */
export default function PageTitle({ children }) {
  return <h1 className="text-4xl font-medium leading-none tracking-[-0.05em] text-fg">{children}</h1>;
}
