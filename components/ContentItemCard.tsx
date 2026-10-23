import AidaEndorsedBadge from './AidaEndorsedBadge';

// FR-6.3: every item displays date posted, year of original publication,
// source organisation, the AIDA Endorsed tag where applicable, and the
// submitter's brief summary. FR-6.4: visible total download count.
export interface ContentItemCardData {
  id: string;
  title: string;
  summary?: string | null;
  sourceOrganisationName: string;
  yearOfOriginalPublication: number;
  datePosted?: string | null;
  aidaEndorsed?: boolean;
  downloadCount?: number;
  viewCount?: number;
  // FR-13.3: a Restricted item with publicTeaser=YES is rendered as a teaser
  // to an anonymous visitor — title/Category/Subcategory/source
  // organisation/year/summary only, pointing at login rather than the item.
  isTeaser?: boolean;
  teaserLabel?: string;
}

export default function ContentItemCard({ item }: { item: ContentItemCardData }) {
  if (item.isTeaser) {
    return (
      <a
        href="/login"
        className="block rounded border border-dashed border-slate-300 bg-slate-50 p-4 hover:border-brand-400"
      >
        <h3 className="font-semibold text-slate-700">{item.title}</h3>
        {item.summary && <p className="mt-1 text-sm text-slate-600">{item.summary}</p>}
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <div><dt className="inline font-medium">Original publication: </dt><dd className="inline">{item.yearOfOriginalPublication}</dd></div>
          <div><dt className="inline font-medium">Source: </dt><dd className="inline">{item.sourceOrganisationName}</dd></div>
        </dl>
        <p className="mt-2 text-xs font-medium text-brand-700">{item.teaserLabel ?? 'Available to member Discoms — log in'}</p>
      </a>
    );
  }

  return (
    <a
      href={`/items/${item.id}`}
      className="block rounded border border-slate-200 p-4 hover:border-brand-400 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{item.title}</h3>
        {item.aidaEndorsed && <AidaEndorsedBadge />}
      </div>
      {item.summary && <p className="mt-1 text-sm text-slate-600">{item.summary}</p>}
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <div>
          <dt className="inline font-medium">Posted: </dt>
          <dd className="inline">{item.datePosted ? new Date(item.datePosted).toLocaleDateString() : '—'}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Original publication: </dt>
          <dd className="inline">{item.yearOfOriginalPublication}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Source: </dt>
          <dd className="inline">{item.sourceOrganisationName}</dd>
        </div>
        {typeof item.downloadCount === 'number' && (
          <div>
            <dt className="inline font-medium">Downloads: </dt>
            <dd className="inline">{item.downloadCount}</dd>
          </div>
        )}
      </dl>
    </a>
  );
}
