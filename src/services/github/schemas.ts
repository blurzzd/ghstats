import { z } from 'zod';

const yearParamSchema = z.coerce
  .number()
  .int()
  .min(2008)
  .max(2100)
  .refine((val) => val <= new Date().getUTCFullYear() + 1, {
    message: 'Year cannot be more than one year in the future.',
  })
  .optional();

export const statsQuerySchema = z.object({
  year: yearParamSchema,
  includePrivate: z
    .union([z.boolean(), z.string()])
    .transform((val) => val === true || val === 'true' || val === '1')
    .optional()
    .default(false),
  refresh: z
    .union([z.boolean(), z.string()])
    .transform((val) => val === true || val === 'true' || val === '1')
    .optional()
    .default(false),
});

export const svgQuerySchema = z.object({
  theme: z.enum(['dark', 'light']).default('dark'),
  year: yearParamSchema,
  compact: z
    .union([z.boolean(), z.string()])
    .transform((val) => val === true || val === 'true' || val === '1')
    .optional()
    .default(false),
  limit: z.coerce.number().int().min(1).max(12).optional().default(6),
});

export const markdownSectionIdSchema = z.enum([
  'profileOverview',
  'generalStatistics',
  'contributionGraph',
  'commitStatistics',
  'contributionStreak',
  'programmingLanguages',
  'topRepositories',
  'pullRequestStatistics',
  'issueStatistics',
  'activityCharts',
  'accountInformation',
]);

export const markdownConfigSchema = z.object({
  sections: z.object({
    profileOverview: z.boolean(),
    generalStatistics: z.boolean(),
    contributionGraph: z.boolean(),
    commitStatistics: z.boolean(),
    contributionStreak: z.boolean(),
    programmingLanguages: z.boolean(),
    topRepositories: z.boolean(),
    pullRequestStatistics: z.boolean(),
    issueStatistics: z.boolean(),
    activityCharts: z.boolean(),
    accountInformation: z.boolean(),
  }),
  sectionOrder: z.array(markdownSectionIdSchema).min(1).max(11),
  theme: z.enum(['dark', 'light']),
  layout: z.enum(['detailed', 'compact']),
  repoCount: z.number().int().min(1).max(12),
  selectedYear: z.number().int().min(2008).max(2100),
  badgeStyle: z.enum(['flat', 'flat-square', 'for-the-badge', 'plastic', 'social']),
  includeMarkers: z.boolean(),
  includeSvgCharts: z.boolean(),
  siteBaseUrl: z.string().max(300),
});

export const readmePublishRequestSchema = z.object({
  generatedMarkdown: z.string().min(10).max(120_000),
  confirmPublish: z.literal(true),
  prTitle: z.string().min(3).max(120).optional(),
  commitMessage: z.string().min(3).max(120).optional(),
});

export const readmePreviewRequestSchema = z.object({
  generatedMarkdown: z.string().min(1).max(120_000),
});

export const sessionLoginSchema = z.object({
  accessToken: z.string().min(1).max(512),
});
