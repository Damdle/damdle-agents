import { Mascot } from "@/components/mascot";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { Logo } from "@/components/logo";
import { homePath } from "@/lib/modules";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16 sm:flex-row sm:items-center">
      <Mascot pose="thinking" sizes="160px" className="mx-auto h-auto w-40 shrink-0 sm:mx-0" />
      <div>
        <Logo />
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-ink">This piece is missing.</h1>
        <p className="mt-3 text-charcoal/75">
          The page you&rsquo;re looking for has moved or never existed. Let&rsquo;s get you back to building.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/" variant="secondary">Back to the homepage</ButtonLink>
          <Link href={homePath()} className="self-center text-sm font-semibold text-ink underline">{homePath() === "/overseer" ? "Open the Overseer" : "Open My Build"}</Link>
        </div>
      </div>
    </main>
  );
}
