import { Logo } from "./logo";
import { Figure } from "./world/piece";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <main className="flex flex-col justify-start px-6 py-12 sm:px-12 lg:justify-center">
        <div className="mx-auto w-full max-w-md">
          <Logo />
          <h1 className="mt-6 text-3xl lg:mt-10 font-extrabold tracking-tight text-ink">{title}</h1>
          <p className="mt-2 mb-8 text-charcoal/75">{subtitle}</p>
          {children}
        </div>
      </main>
      <div aria-hidden className="bg-logs-on-dark relative hidden flex-col justify-end overflow-hidden bg-forest lg:flex">
        {/* Decorative: the builder and the cast standing together at the bottom of the panel. */}
        <Figure name="together" sizes="50vw" className="mx-auto mb-6 w-4/5 max-w-xl" />
      </div>
    </div>
  );
}
