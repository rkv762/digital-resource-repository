// FR-5.5: duplicate/version detection heuristic. Pure function over plain
// data so it's unit testable without a DB. Two independent signals, either
// of which flags a candidate as a likely duplicate/version of the new item:
//
//  1. Exact file match: the same SHA-256 checksum (lib/file-validation.ts
//     already computes/stores ContentFile.checksumSha256) — this is a true
//     duplicate, byte-for-byte, regardless of metadata.
//  2. Probable version/duplicate: same normalized title + same source
//     organisation + publication years within 1 of each other (catches a
//     resubmitted or lightly-revised edition of the same report without
//     requiring an exact title match across years).
//
// This is intentionally a simple heuristic (per the task brief), not a
// content-similarity model — documented here and in
// docs/implementation-status.md rather than oversold as fuzzy matching.

export interface DuplicateCandidate {
  id: string;
  title: string;
  sourceOrganisationName: string;
  yearOfOriginalPublication: number;
  checksumSha256?: string | null;
}

export interface DuplicateMatch {
  candidateId: string;
  reason: 'CHECKSUM_MATCH' | 'TITLE_ORG_YEAR_MATCH';
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findDuplicateCandidates(
  newItem: {
    title: string;
    sourceOrganisationName: string;
    yearOfOriginalPublication: number;
    checksumSha256?: string | null;
  },
  existing: DuplicateCandidate[],
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  const newTitle = normalizeTitle(newItem.title);
  const newOrg = newItem.sourceOrganisationName.trim().toLowerCase();

  for (const candidate of existing) {
    if (
      newItem.checksumSha256 &&
      candidate.checksumSha256 &&
      candidate.checksumSha256 === newItem.checksumSha256
    ) {
      matches.push({ candidateId: candidate.id, reason: 'CHECKSUM_MATCH' });
      continue;
    }

    const sameTitle = normalizeTitle(candidate.title) === newTitle;
    const sameOrg = candidate.sourceOrganisationName.trim().toLowerCase() === newOrg;
    const yearGap = Math.abs(candidate.yearOfOriginalPublication - newItem.yearOfOriginalPublication);

    if (sameTitle && sameOrg && yearGap <= 1) {
      matches.push({ candidateId: candidate.id, reason: 'TITLE_ORG_YEAR_MATCH' });
    }
  }

  return matches;
}
