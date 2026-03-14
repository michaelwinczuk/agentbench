/**
 * JSON report generator — writes benchmark results to a JSON file.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { BenchmarkRun } from '../types.js';

export interface JsonReportOptions {
  outputDir: string;
  filename?: string;
  pretty?: boolean;
}

/**
 * Write a benchmark run to a JSON file.
 * Returns the path to the written file.
 */
export function writeJsonReport(
  run: BenchmarkRun,
  options: JsonReportOptions
): string {
  const { outputDir, filename, pretty = true } = options;

  // Ensure output directory exists
  fs.mkdirSync(outputDir, { recursive: true });

  const reportFilename =
    filename ??
    `agentbench-${run.agent.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-${new Date(run.started_at)
      .toISOString()
      .slice(0, 19)
      .replace(/[T:]/g, '-')}.json`;

  const filePath = path.join(outputDir, reportFilename);
  const content = pretty
    ? JSON.stringify(run, null, 2)
    : JSON.stringify(run);

  fs.writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

/**
 * Read a benchmark run from a JSON file.
 */
export function readJsonReport(filePath: string): BenchmarkRun {
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content) as BenchmarkRun;
}

/**
 * Compare two benchmark runs and return a diff summary.
 */
export function compareRuns(
  runA: BenchmarkRun,
  runB: BenchmarkRun
): ComparisonResult {
  const scoreDiff = runB.overall_score - runA.overall_score;
  const latencyDiff = runB.avg_latency_ms - runA.avg_latency_ms;

  const categoryComparisons: Record<
    string,
    { a: number; b: number; diff: number }
  > = {};

  const allCategories = new Set([
    ...Object.keys(runA.category_scores),
    ...Object.keys(runB.category_scores),
  ]);

  for (const cat of allCategories) {
    const scoreA = runA.category_scores[cat as keyof typeof runA.category_scores]?.score ?? 0;
    const scoreB = runB.category_scores[cat as keyof typeof runB.category_scores]?.score ?? 0;
    categoryComparisons[cat] = { a: scoreA, b: scoreB, diff: scoreB - scoreA };
  }

  return {
    agentA: runA.agent,
    agentB: runB.agent,
    overall: {
      a: runA.overall_score,
      b: runB.overall_score,
      diff: scoreDiff,
      winner: scoreDiff > 0 ? 'b' : scoreDiff < 0 ? 'a' : 'tie',
    },
    latency: {
      a: runA.avg_latency_ms,
      b: runB.avg_latency_ms,
      diff: latencyDiff,
      winner: latencyDiff < 0 ? 'b' : latencyDiff > 0 ? 'a' : 'tie',
    },
    categories: categoryComparisons,
  };
}

export interface ComparisonResult {
  agentA: BenchmarkRun['agent'];
  agentB: BenchmarkRun['agent'];
  overall: { a: number; b: number; diff: number; winner: 'a' | 'b' | 'tie' };
  latency: { a: number; b: number; diff: number; winner: 'a' | 'b' | 'tie' };
  categories: Record<string, { a: number; b: number; diff: number }>;
}
