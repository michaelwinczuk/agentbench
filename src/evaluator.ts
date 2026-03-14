/**
 * Evaluator — orchestrates a full benchmark run and computes aggregate scores.
 */
import type {
  AgentAdapter,
  AgentInfo,
  BenchmarkRun,
  BenchmarkConfig,
  CategoryScore,
  Task,
  TaskCategory,
  TaskResult,
} from './types.js';
import { runAllTasks } from './runner.js';
import { loadAllTasks } from './tasks/loader.js';
import { randomUUID } from 'crypto';

export interface EvaluatorCallbacks {
  onTaskStart?: (task: Task) => void;
  onTaskComplete?: (result: TaskResult, index: number, total: number) => void;
  onProgress?: (completed: number, total: number) => void;
}

/**
 * Run a full benchmark evaluation.
 */
export async function evaluate(
  adapter: AgentAdapter,
  config: BenchmarkConfig,
  agentInfo: AgentInfo,
  callbacks: EvaluatorCallbacks = {}
): Promise<BenchmarkRun> {
  const startedAt = new Date().toISOString();
  const startTime = Date.now();

  // Load tasks
  const tasks = loadAllTasks(config.task_dirs ?? [], {
    categories: config.categories,
    difficulties: config.difficulties,
  });

  if (tasks.length === 0) {
    throw new Error('No tasks found matching the specified filters');
  }

  let completedCount = 0;

  // Run all tasks
  const results = await runAllTasks(adapter, tasks, {
    concurrency: config.concurrency,
    onTaskStart: callbacks.onTaskStart,
    onTaskComplete: (result) => {
      completedCount++;
      callbacks.onTaskComplete?.(result, completedCount, tasks.length);
      callbacks.onProgress?.(completedCount, tasks.length);
    },
  });

  const completedAt = new Date().toISOString();
  const durationMs = Date.now() - startTime;

  // Compute aggregate statistics
  const stats = computeStats(results);

  return {
    id: randomUUID(),
    agent: agentInfo,
    started_at: startedAt,
    completed_at: completedAt,
    duration_ms: durationMs,
    tasks_total: results.length,
    tasks_passed: stats.passed,
    tasks_failed: stats.failed,
    tasks_errored: stats.errored,
    overall_score: stats.overallScore,
    category_scores: stats.categoryScores,
    avg_latency_ms: stats.avgLatency,
    results,
  };
}

/**
 * Compute aggregate statistics from task results.
 */
export function computeStats(results: TaskResult[]): {
  passed: number;
  failed: number;
  errored: number;
  overallScore: number;
  categoryScores: Record<TaskCategory, CategoryScore>;
  avgLatency: number;
} {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const errored = results.filter(
    (r) => r.status === 'error' || r.status === 'timeout'
  ).length;

  const overallScore =
    results.length > 0
      ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length)
      : 0;

  const avgLatency =
    results.length > 0
      ? Math.round(results.reduce((sum, r) => sum + r.latency_ms, 0) / results.length)
      : 0;

  // Group by category
  const categories: TaskCategory[] = [
    'tool-use',
    'reasoning',
    'code-gen',
    'research',
    'multi-step',
  ];

  const categoryScores = {} as Record<TaskCategory, CategoryScore>;

  for (const cat of categories) {
    const catResults = results.filter((r) => r.category === cat);
    if (catResults.length === 0) {
      categoryScores[cat] = {
        score: 0,
        pass_rate: 0,
        tasks_run: 0,
        tasks_passed: 0,
        avg_latency_ms: 0,
      };
      continue;
    }

    const catPassed = catResults.filter((r) => r.status === 'pass').length;
    categoryScores[cat] = {
      score: Math.round(
        catResults.reduce((sum, r) => sum + r.score, 0) / catResults.length
      ),
      pass_rate: Math.round((catPassed / catResults.length) * 100),
      tasks_run: catResults.length,
      tasks_passed: catPassed,
      avg_latency_ms: Math.round(
        catResults.reduce((sum, r) => sum + r.latency_ms, 0) / catResults.length
      ),
    };
  }

  return { passed, failed, errored, overallScore, categoryScores, avgLatency };
}
