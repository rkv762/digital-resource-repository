import { z } from 'zod';

// FR-1.1: registration captures the Discom's official email, a desired User
// ID and a password meeting complexity requirements (checked separately via
// lib/password-policy so the error messages stay specific).
export const registerSchema = z.object({
  organisationEmail: z.string().email().max(255),
  userId: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, 'User ID may only contain letters, numbers, dot, underscore and hyphen'),
  password: z.string().min(12).max(256),
  organisationName: z.string().trim().min(2).max(255),
  captchaToken: z.string().optional(),
});

export const loginSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
  deviceId: z.string().trim().min(8).max(128),
});

export const mfaVerifySchema = z.object({
  challengeId: z.string().min(1),
  code: z.string().trim().min(6).max(10),
});

// FR-1.2: CAPTCHA also protects password-reset requests.
export const resetRequestSchema = z.object({
  organisationEmail: z.string().email().max(255),
  captchaToken: z.string().optional(),
});

export const resetConfirmSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(12).max(256),
});

export const recognisedDiscomSchema = z.object({
  name: z.string().trim().min(2).max(255),
  officialEmailDomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter a bare domain, e.g. discom.gov.in'),
});

export const createPrivilegedAccountSchema = z.object({
  loginType: z.enum(['ADMIN', 'REVIEWER', 'APPROVER']),
  userId: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email().max(255),
  isAlternateFor: z.string().trim().max(64).optional(),
});

// ---------------------------------------------------------------------------
// FR-3 / FR-4 / FR-10: content taxonomy, submission and workflow
// ---------------------------------------------------------------------------

const moduleKeySchema = z.enum([
  'RESEARCH_STUDY_REPORTS',
  'BEST_PRACTICES',
  'CASE_STUDIES',
  'TRAINING_MATERIAL',
  'EXPERTS',
  'GO_TO_DISCOM_PARTNER',
  'TECH_GALLERY',
]);

const functionalGroupSchema = z.enum([
  'ASSET_OPERATIONS',
  'NETWORK_OPERATIONS',
  'SYSTEM_OPERATIONS',
  'BUSINESS_OPERATIONS',
  'CUSTOMER_EXPERIENCE',
  'CYBERSECURITY',
]);

// FR-3.1/3.2/3.4/3.6/3.8/3.9: the submission form's required classification
// and attribution fields. Access Tier and jurisdiction are captured here
// (admin-only visibility is enforced at render time by lib/visibility.ts,
// never at capture time).
export const contentDraftSchema = z
  .object({
    module: moduleKeySchema,
    subcategoryId: z.string().min(1).optional(),
    title: z.string().trim().min(3).max(300),
    summary: z.string().trim().min(10).max(1000), // 2-4 lines, FR-3.4
    functionalGroup: functionalGroupSchema.optional(),
    accessTier: z.enum(['PUBLIC', 'RESTRICTED']),
    jurisdictionOrDiscom: z.string().trim().max(255).optional(),
    sourceOrganisationName: z.string().trim().min(2).max(255), // FR-3.6
    yearOfOriginalPublication: z.number().int().min(1900).max(new Date().getFullYear()),
    isExternalLink: z.boolean().default(false),
    externalUrl: z.string().url().max(2048).optional(),
    rightsDeclaration: z.literal(true, {
      errorMap: () => ({ message: 'You must confirm the right-to-share / public-domain declaration (FR-3.9).' }),
    }),
  })
  .refine((v) => !v.isExternalLink || !!v.externalUrl, {
    message: 'External Link items require a URL (FR-3.8).',
    path: ['externalUrl'],
  });

export const contentMinorEditSchema = z.object({
  title: z.string().trim().min(3).max(300).optional(),
  summary: z.string().trim().min(10).max(1000).optional(),
  functionalGroup: functionalGroupSchema.optional(),
  externalUrl: z.string().url().max(2048).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const contentSubstantiveEditSchema = z.object({
  module: moduleKeySchema.optional(),
  subcategoryId: z.string().min(1).optional(),
  accessTier: z.enum(['PUBLIC', 'RESTRICTED']).optional(),
  fileReplaced: z.boolean().optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const adminForwardSchema = z.object({
  edit: contentMinorEditSchema.optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const reviewerDecisionSchema = z.object({
  decision: z.enum(['FORWARD', 'RETURN']),
  edit: contentMinorEditSchema.optional(),
  comment: z.string().trim().max(2000).optional(),
  // FR-9.2: Reviewer may flag a candidate for AIDA Endorsed; only the
  // Approver can confirm it (see approverDecisionSchema below).
  aidaEndorsedCandidate: z.boolean().optional(),
  // FR-13.4: Reviewer must set this (YES/NO) on a Restricted item before
  // forwarding to Approver — lib/public-teaser-gate.ts enforces it as a hard
  // gate regardless of whether the UI actually sends this field.
  publicTeaser: z.enum(['YES', 'NO']).optional(),
});

export const approverDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'RETURN']),
  aidaEndorsed: z.boolean().optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const reviewDateProposeSchema = z.object({
  nextReviewDate: z.string().datetime(),
});

export const reassessSchema = z.object({
  outcome: z.enum(['RETAIN_AS_CURRENT', 'ROUTE_FOR_UPDATE']),
  newNextReviewDate: z.string().datetime().optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const subcategoryCreateSchema = z.object({
  module: moduleKeySchema,
  name: z.string().trim().min(2).max(150),
});

export const subcategoryUpdateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  isActive: z.boolean().optional(),
});

export const offeredFunctionalGroupsSchema = z.object({
  groups: z.array(functionalGroupSchema).min(1),
});

export const fileLimitsSchema = z.object({
  DOCUMENT: z.number().int().positive().optional(),
  IMAGE: z.number().int().positive().optional(),
  MEDIA: z.number().int().positive().optional(),
});

// ---------------------------------------------------------------------------
// FR-5 / FR-6: search synonyms, feedback, member settings
// ---------------------------------------------------------------------------

export const searchSynonymSchema = z.object({
  term: z.string().trim().min(1).max(150),
  synonyms: z.array(z.string().trim().min(1).max(150)).min(1).max(20),
});

export const itemFeedbackSchema = z.object({
  useful: z.boolean(),
  comment: z.string().trim().max(2000).optional(),
});

export const memberSettingsSchema = z.object({
  alternateNotificationEmail: z.string().email().max(255).nullable().optional(),
  notifyPerItem: z.boolean().optional(),
});

export const uploadPresignSchema = z.object({
  contentItemId: z.string().min(1),
  filename: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  mimeType: z.string().trim().min(1).max(255),
});

// ---------------------------------------------------------------------------
// FR-7: Technology Demonstration Gallery — Admin enters on provider's behalf.
// ---------------------------------------------------------------------------

export const techListingCreateSchema = z.object({
  solutionName: z.string().trim().min(2).max(255),
  providerOrganisation: z.string().trim().min(2).max(255),
  subjectArea: z.string().trim().min(2).max(150), // doubles as the FR-7.6 "category"
  profileText: z.string().trim().min(10).max(5000), // provider's written profile
  fieldDeploymentEvidence: z.string().trim().max(5000).optional(),
  technicalValidationSummary: z.string().trim().max(5000).optional(),
  feeTerms: z.string().trim().max(2000).optional(), // FR-7.4 paid-placement disclosure terms
});

export const techListingEditSchema = techListingCreateSchema.partial();

export const techListingWorkflowActionSchema = z.object({
  action: z.enum(['forward', 'return', 'reject', 'publish']),
  comment: z.string().trim().max(2000).optional(),
  edit: techListingEditSchema.optional(),
});

export const financialInterestDeclarationSchema = z.object({
  // A deliberate, affirmative record — not a default-checked box (FR-7.7).
  declared: z.literal(true, {
    errorMap: () => ({ message: 'You must affirmatively record the "no financial interest" declaration.' }),
  }),
});

// ---------------------------------------------------------------------------
// FR-8: Experts and Go-To Discom Partner.
// ---------------------------------------------------------------------------

export const expertProfileCreateSchema = z.object({
  name: z.string().trim().min(2).max(255),
  presentOrganisation: z.string().trim().min(2).max(255),
  isDiscomOrganisation: z.boolean().default(false),
  yearsOfExperience: z.number().int().min(0).max(80),
  email: z.string().email().max(255),
  areasOfExpertise: z.array(z.string().trim().min(1).max(100)).min(1).max(20),
  supportingCredentials: z.string().trim().max(2000).optional(),
  // FR-8.2: Admin records which fields the expert consented to display.
  consentFields: z
    .array(z.enum(['name', 'presentOrganisation', 'yearsOfExperience', 'email', 'areasOfExpertise', 'supportingCredentials']))
    .min(1),
});

export const expertProfileEditSchema = expertProfileCreateSchema.partial().extend({
  underUpdate: z.boolean().optional(),
});

export const expertWorkflowActionSchema = z.object({
  action: z.enum(['forward', 'return', 'reject', 'publish']),
  comment: z.string().trim().max(2000).optional(),
  edit: expertProfileEditSchema.optional(),
});

export const expertConsentWithdrawSchema = z.object({
  confirm: z.literal(true),
});

export const discomWorkListingCreateSchema = z.object({
  organisationId: z.string().min(1),
  areaOfWork: z.enum(['RESEARCH', 'PILOT', 'DEPLOYMENT', 'OTHER']),
  workTitle: z.string().trim().min(2).max(255),
  pointOfContactEmail: z.string().email().max(255),
});

export const discomWorkListingEditSchema = discomWorkListingCreateSchema.partial();

export const discomWorkListingWorkflowActionSchema = z.object({
  action: z.enum(['forward', 'return', 'reject', 'publish']),
  comment: z.string().trim().max(2000).optional(),
  edit: discomWorkListingEditSchema.optional(),
});

export const memberWebsiteLinkSchema = z.object({
  organisationName: z.string().trim().min(2).max(255),
  websiteUrl: z.string().url().max(2048),
});
