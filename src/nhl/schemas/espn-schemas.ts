// Packages
import { z } from 'zod';

/**
 * One injury on ESPN's league-wide injury report.
 */
export const EspnInjurySchema = z.looseObject({
  id: z.string(),
  status: z.string(),
  date: z.string(),
  shortComment: z.string().optional(),
  longComment: z.string().optional(),
  athlete: z.looseObject({
    displayName: z.string(),
    position: z.looseObject({
      abbreviation: z.string(),
    }).optional(),
    team: z.looseObject({
      displayName: z.string(),
    }).optional(),
  }),
  details: z.looseObject({
    type: z.string().optional(),
    detail: z.string().optional(),
    side: z.string().optional(),
    returnDate: z.string().optional(),
  }).optional(),
});

export type EspnInjury = z.infer<typeof EspnInjurySchema>;

/**
 * Response of ESPN's NHL injuries endpoint, grouped by team.
 */
export const EspnInjuriesSchema = z.looseObject({
  injuries: z.array(z.looseObject({
    displayName: z.string(),
    injuries: z.array(EspnInjurySchema),
  })).default([]),
});

export type EspnInjuries = z.infer<typeof EspnInjuriesSchema>;

/**
 * One article from ESPN's NHL news feed.
 */
export const EspnArticleSchema = z.looseObject({
  headline: z.string(),
  description: z.string().optional(),
  published: z.string(),
  type: z.string().optional(),
  links: z.looseObject({
    web: z.looseObject({
      href: z.string(),
    }).optional(),
  }).optional(),
  categories: z.array(z.looseObject({
    type: z.string().optional(),
    description: z.string().optional(),
  })).default([]),
});

export type EspnArticle = z.infer<typeof EspnArticleSchema>;

/**
 * Response of ESPN's NHL news endpoint.
 */
export const EspnNewsSchema = z.looseObject({
  articles: z.array(EspnArticleSchema).default([]),
});

export type EspnNews = z.infer<typeof EspnNewsSchema>;

/**
 * Response of ESPN's NHL teams endpoint.
 */
export const EspnTeamsSchema = z.looseObject({
  sports: z.array(z.looseObject({
    leagues: z.array(z.looseObject({
      teams: z.array(z.looseObject({
        team: z.looseObject({
          id: z.string(),
          abbreviation: z.string(),
          displayName: z.string(),
        }),
      })),
    })),
  })),
});

export type EspnTeams = z.infer<typeof EspnTeamsSchema>;
