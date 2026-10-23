// FR-8.2: "only consented fields appear on the published profile" — enforced
// at render time, not just at entry time, so a direct API call against the
// detail route can never leak a field the expert did not consent to display,
// even if some future edit path forgot to re-check consent before saving.
//
// FR-8.6: "org change ... profile shows 'under update' until approved" is a
// display-state concern layered on top of this same redaction, not a
// separate gate.

export const CONSENTABLE_EXPERT_FIELDS = [
  'name',
  'presentOrganisation',
  'yearsOfExperience',
  'email',
  'areasOfExpertise',
  'supportingCredentials',
] as const;

export type ConsentableExpertField = (typeof CONSENTABLE_EXPERT_FIELDS)[number];

export interface ExpertProfileLike {
  id: string;
  name: string;
  presentOrganisation: string;
  isDiscomOrganisation: boolean;
  yearsOfExperience: number;
  email: string;
  areasOfExpertise: string[];
  supportingCredentials: string | null;
  consentFields: string[];
  state: string;
  underUpdate: boolean;
  consentWithdrawnAt: Date | string | null;
}

export interface RedactedExpertProfile {
  id: string;
  state: string;
  underUpdate: boolean; // FR-8.6
  isDiscomOrganisation: boolean; // routing field (FR-8.5), not itself a consentable PII field
  name?: string;
  presentOrganisation?: string;
  yearsOfExperience?: number;
  email?: string;
  areasOfExpertise?: string[];
  supportingCredentials?: string;
}

/**
 * Drops every field the expert did not consent to display. A withdrawn
 * consent (consentWithdrawnAt set) is treated as "no fields consented" —
 * FR-8.3's "profile hidden immediately" — regardless of what consentFields
 * still says, since withdrawal supersedes the original grant.
 */
export function redactExpertProfileForViewer(profile: ExpertProfileLike): RedactedExpertProfile {
  const result: RedactedExpertProfile = {
    id: profile.id,
    state: profile.state,
    underUpdate: profile.underUpdate,
    isDiscomOrganisation: profile.isDiscomOrganisation,
  };

  if (profile.consentWithdrawnAt) {
    return result;
  }

  for (const field of CONSENTABLE_EXPERT_FIELDS) {
    if (profile.consentFields.includes(field)) {
      (result as unknown as Record<string, unknown>)[field] = profile[field];
    }
  }

  return result;
}

/** True if a profile has had consent withdrawn and should never be shown as published. */
export function isConsentWithdrawn(profile: Pick<ExpertProfileLike, 'consentWithdrawnAt'>): boolean {
  return profile.consentWithdrawnAt !== null && profile.consentWithdrawnAt !== undefined;
}
