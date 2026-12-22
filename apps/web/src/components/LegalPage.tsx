'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Centered } from './Centered';
import { Icon } from './Icons';

const CONTACT = 'estemsolmw@yahoo.com';
const DOCS = [
  { href: '/privacy', icon: 'lock', label: 'Privacy Policy' },
  { href: '/terms', icon: 'file', label: 'Terms of Use' },
];

type Toc = { id: string; label: string };
export type Highlight = { icon: string; title: string; text: string };

const slug = (s: string) => s.toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Privacy Policy and Terms of Use: one panel with a menu of the document's sections on the left
   (it follows you as you scroll) and the text on the right. The menu is built from the <h2> headings. */
export function LegalPage({ title, updated, highlights, children }: {
  title: string; updated: string; highlights?: Highlight[]; children: React.ReactNode;
}) {
  const pathname = (usePathname() ?? '').replace(/\/$/, '');
  const body = useRef<HTMLDivElement>(null);
  const [toc, setToc] = useState<Toc[]>([]);
  const [active, setActive] = useState('');

  useEffect(() => {
    const hs = Array.from(body.current?.querySelectorAll('h2') ?? []);
    const items = hs.map((h) => {
      if (!h.id) h.id = slug(h.textContent ?? '');
      return { id: h.id, label: (h.textContent ?? '').replace(/^\d+\.\s*/, '') };
    });
    setToc(items);
    if (!items.length) return;
    setActive(items[0].id);
    // Highlight the section being read: the last heading that has scrolled past the top third of the screen.
    const onScroll = () => {
      let cur = items[0].id;
      for (const h of hs) if (h.getBoundingClientRect().top < window.innerHeight * 0.33) cur = h.id;
      setActive(cur);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <Centered width="max-w-5xl">
      <div className="text-left bg-white rounded-[2rem] shadow-xl shadow-ink/5 ring-1 ring-ink/5 overflow-clip">
        {/* Top bar: switch between the two documents */}
        <div className="flex flex-wrap items-center gap-3 px-5 sm:px-8 py-4 border-b border-ink/5">
          <div role="tablist" aria-label="Legal documents" className="bg-sand rounded-full p-1 flex gap-1">
            {DOCS.map((d) => {
              const on = pathname === d.href;
              return (
                <Link key={d.href} href={d.href} role="tab" aria-selected={on}
                  className={`h-9 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition ${on ? 'bg-ink text-white' : 'text-ink/60 hover:text-ink'}`}>
                  <Icon name={d.icon} className="w-3.5 h-3.5" /> {d.label}
                </Link>
              );
            })}
          </div>
          <span className="flex-1" />
          <a href={`mailto:${CONTACT}`} className="h-9 px-4 rounded-full border border-ink/10 hover:bg-sand text-sm font-semibold inline-flex items-center gap-1.5">
            <Icon name="chat" className="w-3.5 h-3.5" /> Questions? Contact us
          </a>
        </div>

        <div className="md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
          {/* Section menu (computers only; it stays in view while you read) */}
          <nav aria-label="On this page" className="hidden md:block border-r border-ink/5 px-5 py-8">
            <div className="sticky top-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40 pb-2 mb-1.5 border-b border-ink/5">On this page</p>
              <ul className="space-y-0.5 max-h-[calc(100vh-6rem)] overflow-y-auto">
                {toc.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}
                      className={`flex items-center gap-2.5 min-h-9 px-3 py-1.5 rounded-xl text-sm leading-snug transition ${active === s.id ? 'bg-sand font-bold text-ink' : 'font-medium text-ink/60 hover:bg-sand/60 hover:text-ink'}`}>
                      <span className={`w-5 text-[11px] tabular-nums shrink-0 ${active === s.id ? 'text-brand-dark' : 'text-ink/35'}`}>{String(i + 1).padStart(2, '0')}</span>
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          <article className="px-5 sm:px-8 md:px-10 py-8 md:py-10 min-w-0">
            <header className="mb-6">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
              <p className="text-sm text-ink/50 mt-1.5 inline-flex items-center gap-1.5"><Icon name="clock" className="w-3.5 h-3.5" /> Last updated {updated}</p>
            </header>

            {highlights && highlights.length > 0 && (
              <section aria-label="In short" className="mb-8">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2">In short</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {highlights.map((h) => (
                    <div key={h.title} className="flex items-start gap-3 rounded-2xl border border-brand/25 bg-brand/10 px-4 py-3.5">
                      <span className="w-9 h-9 rounded-xl bg-white text-brand-dark grid place-items-center shrink-0"><Icon name={h.icon} className="w-4 h-4" /></span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[15px] leading-tight">{h.title}</p>
                        <p className="text-[13px] text-ink/60 mt-0.5 leading-snug">{h.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div ref={body}
              className="max-w-2xl space-y-4 leading-relaxed text-[15px] text-ink/80 [&_strong]:text-ink [&_h2]:scroll-mt-6 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:tracking-tight [&_h2]:text-ink [&_h2]:pt-7 [&_h2]:mt-8 [&_h2]:border-t [&_h2]:border-ink/5 [&_ul]:space-y-2 [&_ul]:pl-0 [&_li]:relative [&_li]:pl-5 [&_li]:before:content-[''] [&_li]:before:absolute [&_li]:before:left-1 [&_li]:before:top-[0.6em] [&_li]:before:w-1.5 [&_li]:before:h-1.5 [&_li]:before:rounded-full [&_li]:before:bg-brand [&_a]:underline [&_a]:font-semibold [&_a]:text-ink">
              {children}
            </div>
          </article>
        </div>
      </div>
    </Centered>
  );
}
