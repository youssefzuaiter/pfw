import type { ReactNode } from "react";
import { EngravingCanvas } from "../note/engraving-canvas";

type Props = {
  /** The page's one h1. */
  title: string;
  /** One line under the title: what this page is for. */
  subtitle?: string;
  children?: ReactNode;
  /** The links under the form (sign in, register, back to sign in). */
  footer?: ReactNode;
};

/**
 * The frame every signed-out page sits in: the PFW Note (AGENTS.md §3uuuu)
 * as a form. Same printed face, double rule and engraved rosette as the
 * dashboard's Safe-to-Spend note, with the app's name set in engraved
 * capitals above a numeral-face title. The rosette is decoration
 * (`aria-hidden`, drawn once under reduced motion); everything it frames is
 * ordinary text and form controls.
 *
 * A server component: only the canvas inside it is client code.
 */
export function AuthNote({ title, subtitle, children, footer }: Props) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="relative isolate w-full max-w-md overflow-hidden rounded-3xl border border-engrave/50 bg-note shadow-2xl shadow-black/40 after:pointer-events-none after:absolute after:inset-2.5 after:rounded-2xl after:border after:border-engrave/30 after:content-['']">
        <EngravingCanvas share={0.6} phase={0.25} />
        <div className="relative z-10 px-6 py-9 sm:px-10">
          <p className="text-center font-caps text-sm tracking-[0.45em] text-accent">PFW</p>
          <p className="mt-1 text-center font-caps text-[0.6875rem] tracking-[0.3em] text-engrave">Personal finance</p>
          <div className="mx-auto mt-4 h-px w-16 bg-accent/60" aria-hidden="true" />
          <h1 className="mt-5 text-center font-numeral text-3xl font-bold text-accent">{title}</h1>
          {subtitle ? <p className="mt-2 text-center text-sm text-muted">{subtitle}</p> : null}
          {children}
          {footer ? <div className="mt-6 border-t border-engrave/25 pt-4 text-center text-sm text-muted">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
