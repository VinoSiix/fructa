/**
 * Issue execution schemas — policy, stages, participants, monitor policy and
 * the required-quality-review contract.
 *
 * Split out of issue.ts so graphs that only need the execution-policy schema
 * (e.g. the dashboard's new-issue dialog policy builder) do not drag the full
 * issue-validator chunk into their load; issue.ts re-exports these symbols, so
 * deep-path and barrel consumers are unchanged. issue.ts imports the schemas
 * it still embeds (policy, principal, required quality review) from here.
 */

import { z } from "zod";
import {
  ISSUE_EXECUTION_MONITOR_KINDS,
  ISSUE_EXECUTION_MONITOR_RECOVERY_POLICIES,
  ISSUE_EXECUTION_POLICY_MODES,
  ISSUE_EXECUTION_STAGE_TYPES,
  ISSUE_MONITOR_SCHEDULED_BY,
} from "../constants.js";
import {
  lowTrustReviewPresetPolicySchema,
  trustAuthorizationPolicySchema,
} from "./trust-policy.js";

const issueExecutionStagePrincipalBaseSchema = z.object({
  type: z.enum(["agent", "user"]),
  agentId: z.string().guid().optional().nullable(),
  userId: z.string().optional().nullable(),
});

export const issueExecutionStagePrincipalSchema =
  issueExecutionStagePrincipalBaseSchema.superRefine((value, ctx) => {
    if (value.type === "agent") {
      if (!value.agentId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Agent participants require agentId",
          path: ["agentId"],
        });
      }
      if (value.userId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Agent participants cannot set userId",
          path: ["userId"],
        });
      }
      return;
    }
    if (!value.userId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "User participants require userId",
        path: ["userId"],
      });
    }
    if (value.agentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "User participants cannot set agentId",
        path: ["agentId"],
      });
    }
  });

export const issueExecutionStageParticipantSchema =
  issueExecutionStagePrincipalBaseSchema
    .extend({
      id: z.string().guid().optional(),
    })
    .superRefine((value, ctx) => {
      if (value.type === "agent") {
        if (!value.agentId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Agent participants require agentId",
            path: ["agentId"],
          });
        }
        if (value.userId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Agent participants cannot set userId",
            path: ["userId"],
          });
        }
        return;
      }
      if (!value.userId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "User participants require userId",
          path: ["userId"],
        });
      }
      if (value.agentId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "User participants cannot set agentId",
          path: ["agentId"],
        });
      }
    });

export const issueExecutionStageSchema = z.object({
  id: z.string().guid().optional(),
  type: z.enum(ISSUE_EXECUTION_STAGE_TYPES),
  approvalsNeeded: z.literal(1).optional().default(1),
  participants: z.array(issueExecutionStageParticipantSchema).default([]),
});

export const issueExecutionMonitorPolicySchema = z.object({
  nextCheckAt: z.string().datetime(),
  notes: z.string().max(500).optional().nullable().default(null),
  scheduledBy: z
    .enum(ISSUE_MONITOR_SCHEDULED_BY)
    .optional()
    .default("assignee"),
  kind: z
    .enum(ISSUE_EXECUTION_MONITOR_KINDS)
    .optional()
    .nullable()
    .default(null),
  serviceName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .nullable()
    .default(null),
  externalRef: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .nullable()
    .default(null),
  timeoutAt: z.string().datetime().optional().nullable().default(null),
  maxAttempts: z
    .number()
    .int()
    .positive()
    .max(100)
    .optional()
    .nullable()
    .default(null),
  recoveryPolicy: z
    .enum(ISSUE_EXECUTION_MONITOR_RECOVERY_POLICIES)
    .optional()
    .nullable()
    .default(null),
});

export const requiredQualityReviewSchema = z.object({
  version: z.literal(1),
  deliverables: z.array(z.object({
    key: z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/),
    label: z.string().trim().min(1).max(120),
  }).strict()).min(1).max(10),
}).strict().superRefine((value, ctx) => {
  if (new Set(value.deliverables.map(item => item.key)).size !== value.deliverables.length)
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Quality review deliverable keys must be unique", path: ["deliverables"] });
});

export const issueExecutionPolicySchema = z.object({
  requiredQualityReview: requiredQualityReviewSchema.optional(),
  mode: z.enum(ISSUE_EXECUTION_POLICY_MODES).optional().default("normal"),
  commentRequired: z.boolean().optional().default(true),
  stages: z.array(issueExecutionStageSchema).default([]),
  monitor: issueExecutionMonitorPolicySchema.optional().nullable(),
  reviewPreset: lowTrustReviewPresetPolicySchema.optional(),
  authorizationPolicy: trustAuthorizationPolicySchema.optional(),
  maxReviewRounds: z
    .number()
    .int()
    .positive()
    .max(50)
    .optional()
    .nullable()
    .default(null),
});
