import { cookies } from 'next/headers';
import { resolveSession, SESSION_COOKIE } from '@/lib/session';
import { getNewlyAddedItems } from '@/lib/newly-added';
import { MEMBER_ONLY_MODULE_PREFIXES } from '@/lib/member-only-gate';
import ContentItemCard, { type ContentItemCardData } from '@/components/ContentItemCard';
import PublicFooter from '@/components/PublicFooter';

// FR-13.1: the real public home page — no login required. Shows the 7
// home-screen modules (4 document modules fully open, Experts/Go-To Discom
// Partner/Tech Gallery as member-only tiles that prompt login on click), a
// central search box, a Newly Added strip (Public items + permitted teasers
// only for an anonymous visitor — lib/newly-added.ts handles that), and
// Member Login / Register buttons.
//
// FR-13.6/FR-7.9/FR-8.5/FR-8.8: which modules are member-only is derived from
// lib/member-only-gate.ts#MEMBER_ONLY_MODULE_PREFIXES, the same list
// middleware.ts/lib/rbac.ts already gate on — never a second, hand-typed list
// that could silently drift from the real gate.
const DOCUMENT_MODULES = [
  { key: 'RESEARCH_STUDY_REPORTS', label: 'Research & Study Reports', href: '/modules/RESEARCH_STUDY_REPORTS' },
  { key: 'BEST_PRACTICES', label: 'Best Practices', href: '/modules/BEST_PRACTICES' },
  { key: 'CASE_STUDIES', label: 'Case Studies', href: '/modules/CASE_STUDIES' },
  { key: 'TRAINING_MATERIAL', label: 'Training Material', href: '/modules/TRAINING_MATERIAL' },
];

const MEMBER_ONLY_TILES = [
  { label: 'Technology Demonstration Gallery', href: '/gallery', prefix: '/gallery', fr: 'FR-7' },
  { label: 'Experts', href: '/experts', prefix: '/experts', fr: 'FR-8' },
  { label: 'Go-To Discom Partner', href: '/go-to-discom-partner', prefix: '/go-to-discom-partner', fr: 'FR-8' },
].filter((tile) => (MEMBER_ONLY_MODULE_PREFIXES as readonly string[]).includes(tile.prefix));

async function isLoggedIn(): Promise<boolean> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return false;
  const resolved = await resolveSession(token).catch(() => null);
  return resolved !== null;
}

export default async function HomePage() {
  const loggedIn = await isLoggedIn();
  let newlyAdded: ContentItemCardData[] = [];
  try {
    newlyAdded = (await getNewlyAddedItems({ loginType: null })) as unknown as ContentItemCardData[];
  } catch (err) {
    // No live Postgres in this sandbox — real query, same caveat as every
    // other DB-backed surface; the home page still renders without it.
    console.error('[home] could not load Newly Added', err instanceof Error ? err.message : err);
  }

  return (
    <div>
      <section className="rounded border border-slate-200 bg-white p-6 text-center">
        <h1 className="text-3xl font-bold text-slate-900">Digital Resource Repository for DISCOMs</h1>
        <p className="mx-auto mt-2 max-w-2xl text-slate-600">
          A shared knowledge platform for India&apos;s electricity distribution sector — research, best practices,
          case studies and training material, open to the public; Experts, Go-To Discom Partner and the Technology
          Demonstration Gallery for registered Discom Members.
        </p>
        <form action="/search" method="get" className="mx-auto mt-4 flex max-w-xl gap-2">
          <label htmlFor="home-search" className="sr-only">
            Search the repository
          </label>
          <input
            id="home-search"
            type="search"
            name="q"
            placeholder="Search the repository…"
            className="flex-1 rounded border border-slate-300 px-3 py-2"
          />
          <button type="submit" className="rounded bg-brand-700 px-4 py-2 text-white">
            Search
          </button>
        </form>
        {!loggedIn && (
          <div className="mt-4 flex justify-center gap-3">
            <a href="/login" className="rounded bg-brand-700 px-4 py-2 text-sm text-white">
              Member Login
            </a>
            <a href="/register" className="rounded border border-brand-700 px-4 py-2 text-sm text-brand-700">
              Register your Discom
            </a>
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Browse by module</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {DOCUMENT_MODULES.map((m) => (
            <a key={m.key} href={m.href} className="block rounded border border-slate-200 p-4 hover:border-brand-400 hover:shadow-sm">
              <h3 className="font-semibold text-slate-900">{m.label}</h3>
              <p className="mt-1 text-xs text-slate-500">Open to everyone</p>
            </a>
          ))}
          {MEMBER_ONLY_TILES.map((m) => (
            <a key={m.href} href={loggedIn ? m.href : '/login'} className="block rounded border border-slate-200 bg-slate-50 p-4 hover:border-brand-400">
              <h3 className="font-semibold text-slate-900">{m.label}</h3>
              <p className="mt-1 text-xs text-slate-500">Member/privileged login required ({m.fr}) — sign in to view.</p>
            </a>
          ))}
        </div>
      </section>

      {newlyAdded.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Newly Added</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {newlyAdded.map((item) => (
              <ContentItemCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      <PublicFooter />
    </div>
  );
}
