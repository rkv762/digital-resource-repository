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
