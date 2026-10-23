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
