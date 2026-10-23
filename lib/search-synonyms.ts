import { prisma } from './prisma';

// FR-5.4: recognise common sector synonyms/abbreviations in search (e.g.
// "AT&C loss" === "aggregate technical and commercial loss").
// FR-5.6: Admin-extensible without a rebuild — SearchSynonym is a real
// table, CRUD'd from app/admin/search-synonyms/page.tsx, so adding a new
// equivalence is a data change, never a code change.

export interface SynonymRow {
  term: string;
  synonyms: string[];
}

function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Pure expansion function: given a raw query string and the current synonym
 * table, returns every phrase that should be OR'd together in the search
 * (the original query plus any matched canonical term's full synonym group).
 * Matching is substring-based on the normalized query so both single words
 * ("AT&C") and multi-word phrases ("aggregate technical and commercial
 * loss") are recognised, and expansion is symmetric: matching on a synonym
 * pulls in the canonical term and every other synonym too.
 */
export function expandQueryTerms(query: string, synonymRows: SynonymRow[]): string[] {
  const normalizedQuery = normalize(query);
  const terms = new Set<string>();
  if (normalizedQuery.length > 0) terms.add(normalizedQuery);

  for (const row of synonymRows) {
    const group = [row.term, ...row.synonyms].map(normalize).filter((t) => t.length > 0);
    const matched = group.some((variant) => normalizedQuery.includes(variant));
    if (matched) {
      for (const variant of group) terms.add(variant);
    }
  }

  return Array.from(terms);
}

export async function listSynonyms(): Promise<SynonymRow[]> {
  const rows = await prisma.searchSynonym.findMany({ orderBy: { term: 'asc' } });
  return rows.map((r) => ({ term: r.term, synonyms: r.synonyms }));
}

export async function upsertSynonym(term: string, synonyms: string[]) {
  const key = normalize(term);
  return prisma.searchSynonym.upsert({
    where: { term: key },
    create: { term: key, synonyms: synonyms.map(normalize) },
    update: { synonyms: synonyms.map(normalize) },
  });
}

export async function deleteSynonym(id: string) {
  await prisma.searchSynonym.delete({ where: { id } });
}
