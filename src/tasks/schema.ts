/**
 * Zod schema for validating YAML task definitions.
 */
import { z } from 'zod';

export const TaskCategorySchema = z.enum([
  'tool-use',
  'reasoning',
  'code-gen',
  'research',
  'multi-step',
]);

export const TaskDifficultySchema = z.enum(['easy', 'medium', 'hard']);

export const ScoringModeSchema = z.enum(['exact-match', 'regex-match', 'llm-judge']);

export const TaskSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9-_]+$/, 'Task ID must be lowercase alphanumeric with hyphens/underscores'),
  name: z.string().min(1).max(200),
  description: z.string().min(1),
  prompt: z.string().min(1),
  category: TaskCategorySchema,
  difficulty: TaskDifficultySchema,
  timeout_ms: z.number().int().min(1000).max(300_000).default(30_000),
  scoring_mode: ScoringModeSchema,
  expected_output: z.string().optional(),
  expected_pattern: z.string().optional(),
  evaluation_criteria: z.string().optional(),
  tags: z.array(z.string()).optional().default([]),
}).refine(
  (data) => {
    if (data.scoring_mode === 'exact-match' && !data.expected_output) {
      return false;
    }
    if (data.scoring_mode === 'regex-match' && !data.expected_pattern) {
      return false;
    }
    if (data.scoring_mode === 'llm-judge' && !data.evaluation_criteria) {
      return false;
    }
    return true;
  },
  {
    message:
      'exact-match requires expected_output, regex-match requires expected_pattern, llm-judge requires evaluation_criteria',
  }
);

export const TaskFileSchema = z.object({
  tasks: z.array(TaskSchema),
});

export type TaskInput = z.input<typeof TaskSchema>;
export type TaskOutput = z.output<typeof TaskSchema>;
