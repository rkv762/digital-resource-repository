// FR-1.3/1.6: the master list of real Indian power-distribution companies
// (DISCOMs) used to (a) seed/bulk-import RecognisedDiscom rows and (b)
// populate the public Member Registration dropdown (app/api/discoms,
// app/(public)/register/page.tsx).
//
// `officialEmailDomain` is the bare domain a genuine official email from
// that DISCOM would use — this is what app/api/auth/register/route.ts
// actually checks a registrant's email against (FR-1.3), so getting this
// wrong is not cosmetic: a wrong domain either blocks real officials or
// lets the wrong domain through.
//
// Each entry below was checked against public sources (Wikipedia infoboxes,
// the DISCOM's own site where reachable, secondary citations) rather than
// guessed, but NONE of these were verified by actually emailing the
// organisation or checking a live DNS/MX record — before relying on this
// list for a real production verification gate, an Admin who actually
// works with these DISCOMs should confirm each domain via the existing
// Admin > Recognised Discoms UI (app/admin/discoms), which already
// supports editing/removing any entry.
//
// Deliberately excluded rather than guessed: DISCOMs whose official domain
// could not be confirmed with reasonable confidence (e.g. Kerala State
// Electricity Board, Gujarat's four Vij Company DISCOMs, most Rajasthan/
// Bihar/Jharkhand/Chhattisgarh/Himachal/J&K/northeast DISCOMs, Tata Power
// Delhi Distribution, Adani Electricity Mumbai, Torrent Power). Add those
// once a real domain is confirmed, via the Admin UI or by extending this
// list.
//
// Known limitation: BSES Rajdhani Power Limited and BSES Yamuna Power
// Limited (the two Delhi discoms under the BSES/Reliance group) both
// operate under the single domain bsesdelhi.com in practice (distinguished
// by URL path, not by domain) — RecognisedDiscom.officialEmailDomain is
// @unique per the schema, so only one of the two can be a distinct
// recognised entry here without a schema change. BSES Rajdhani (BRPL) is
// included below as the larger of the two; BSES Yamuna is left out rather
// than silently given a fabricated, unverified domain.
export const INDIAN_DISCOMS: Array<{ name: string; officialEmailDomain: string }> = [
  { name: 'Uttar Pradesh Power Corporation Limited', officialEmailDomain: 'uppcl.org' },
  { name: 'Maharashtra State Electricity Distribution Co. Ltd. (MSEDCL)', officialEmailDomain: 'mahadiscom.in' },
  { name: 'BSES Rajdhani Power Limited', officialEmailDomain: 'bsesdelhi.com' },
  { name: 'CESC Limited (Kolkata)', officialEmailDomain: 'cesc.co.in' },
  { name: 'Bangalore Electricity Supply Company (BESCOM)', officialEmailDomain: 'bescom.co.in' },
  { name: 'Tamil Nadu Generation and Distribution Corporation (TANGEDCO)', officialEmailDomain: 'tangedco.gov.in' },
  { name: 'Dakshin Haryana Bijli Vitran Nigam (DHBVN)', officialEmailDomain: 'dhbvn.org.in' },
  { name: 'Punjab State Power Corporation Limited (PSPCL)', officialEmailDomain: 'pspcl.in' },
  { name: 'West Bengal State Electricity Distribution Company Limited (WBSEDCL)', officialEmailDomain: 'wbsedcl.in' },
  { name: 'Assam Power Distribution Company Limited (APDCL)', officialEmailDomain: 'apdcl.org' },
  { name: 'Uttarakhand Power Corporation Limited (UPCL)', officialEmailDomain: 'upcl.uk.gov.in' },
  { name: 'Telangana State Southern Power Distribution Company (TSSPDCL)', officialEmailDomain: 'tssouthernpower.com' },
];
