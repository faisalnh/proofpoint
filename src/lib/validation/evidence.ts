import { z } from "zod";

const evidenceSchema = z.object({
  description: z.string().min(1, "Evidence description is required"),
  url: z
    .string()
    .url({ message: "Evidence URL must be valid" })
    .optional(),
});

export const scoreInputSchema = z.object({
  sectionTitle: z.string().min(1, "Section title is required"),
  indicatorCode: z.string().min(1, "Indicator code is required"),
  indicatorLabel: z.string().min(1, "Indicator label is required"),
  value: z
    .number()
    .int()
    .min(0, "Score must be between 0 and 4")
    .max(4, "Score must be between 0 and 4"),
  comment: z.string().optional(),
  evidences: z.array(evidenceSchema).default([]),
});

export const scoresWithEvidenceSchema = z
  .array(scoreInputSchema)
  .min(1, "At least one score is required")
  .superRefine((scores, ctx) => {
    scores.forEach((score, idx) => {
      const needsEvidence = score.value <= 1 || score.value >= 3;
      if (needsEvidence && score.evidences.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Evidence required for scores in the U-shaped range (0-1 or 3-4)",
          path: [idx, "evidences"],
        });
      }
    });
  });

export type ScoreInput = z.infer<typeof scoreInputSchema>;

export function validateScores(input: unknown) {
  return scoresWithEvidenceSchema.parse(input);
}
