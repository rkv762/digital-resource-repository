import { describe, expect, it } from 'vitest';
import { findDuplicateCandidates, type DuplicateCandidate } from '../lib/duplicate-detection';

const existing: DuplicateCandidate[] = [
  { id: 'c1', title: 'AT&C Loss Reduction Report', sourceOrganisationName: 'MSEDCL', yearOfOriginalPublication: 2022, checksumSha256: 'abc123' },
  { id: 'c2', title: 'Unrelated Report', sourceOrganisationName: 'Tata Power', yearOfOriginalPublication: 2020, checksumSha256: 'zzz999' },
];

describe('lib/duplicate-detection#findDuplicateCandidates (FR-5.5)', () => {
  it('flags an exact checksum match regardless of metadata', () => {
    const matches = findDuplicateCandidates(
      { title: 'Totally Different Title', sourceOrganisationName: 'Someone Else', yearOfOriginalPublication: 1999, checksumSha256: 'abc123' },
      existing,
    );
    expect(matches).toEqual([{ candidateId: 'c1', reason: 'CHECKSUM_MATCH' }]);
  });

  it('flags same title + org + year within 1 as a probable version/duplicate', () => {
    const matches = findDuplicateCandidates(
      { title: 'AT&C Loss Reduction Report', sourceOrganisationName: 'MSEDCL', yearOfOriginalPublication: 2023, checksumSha256: 'different' },
      existing,
    );
    expect(matches).toEqual([{ candidateId: 'c1', reason: 'TITLE_ORG_YEAR_MATCH' }]);
  });

  it('is case/whitespace-insensitive on title and organisation', () => {
    const matches = findDuplicateCandidates(
      { title: '  at&c loss reduction report  ', sourceOrganisationName: 'msedcl', yearOfOriginalPublication: 2022 },
      existing,
    );
    expect(matches).toHaveLength(1);
  });

  it('does not flag a same-title item from a different organisation', () => {
    const matches = findDuplicateCandidates(
      { title: 'AT&C Loss Reduction Report', sourceOrganisationName: 'Adani Electricity', yearOfOriginalPublication: 2022 },
      existing,
    );
    expect(matches).toEqual([]);
  });

  it('does not flag a same-title/org item more than 1 year apart', () => {
    const matches = findDuplicateCandidates(
      { title: 'AT&C Loss Reduction Report', sourceOrganisationName: 'MSEDCL', yearOfOriginalPublication: 2025 },
      existing,
    );
    expect(matches).toEqual([]);
  });

  it('returns no matches against an unrelated corpus', () => {
    const matches = findDuplicateCandidates(
      { title: 'Something New', sourceOrganisationName: 'BEST', yearOfOriginalPublication: 2024 },
      existing,
    );
    expect(matches).toEqual([]);
  });
});
