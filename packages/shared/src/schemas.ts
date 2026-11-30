import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export const idSchema = z.string().min(1).max(64);
export const isoTimestampSchema = z.iso.datetime({ offset: true });
export const nonEmptyTextSchema = z.string().trim().min(1);

/** An e-mail address as the auth screens accept it. */
export const emailSchema = z.email();

/** A password as the auth screens accept it (Supabase's 72-byte limit). */
export const passwordSchema = z.string().min(8).max(72);

/* ------------------------------------------------------------------ */
/* Auth & profile request schemas                                      */
/* ------------------------------------------------------------------ */

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  // The register screen has always required at least two characters — a
  // single letter is a typo, not a name — so the rule lives here, where both
  // apps and any future client get it for free.
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().max(32).optional(),
});

export const profileUpdateSchema = z.object({
  fullName: nonEmptyTextSchema.max(120).optional(),
  phone: z.string().max(32).nullable().optional(),
});
