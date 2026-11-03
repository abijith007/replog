import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters for your username.")
  .max(30, "Use no more than 30 characters for your username.")
  .regex(
    /^[a-z0-9_]+$/,
    "Use only letters, numbers, and underscores for your username.",
  );
