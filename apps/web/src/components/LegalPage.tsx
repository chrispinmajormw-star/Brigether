import Link from 'next/link';
import { Centered } from './Centered';

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <Centered width="max-w-3xl">
      <article className="card text-left space-y-5 leading-relaxed text-[15px] [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-6 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_a]:underline">
        <header>
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm text-ink/50 mt-1">Last updated {updated}</p>
        </header>
        {children}
      </article>
      <p className="text-sm text-ink/60 text-center mt-6">
        <Link href="/privacy" className="underline">Privacy Policy</Link>
        <span className="mx-2">·</span>
        <Link href="/terms" className="underline">Terms of Use</Link>
        <span className="mx-2">·</span>
        <Link href="/" className="underline">Home</Link>
      </p>
    </Centered>
  );
}
