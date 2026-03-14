/**
 * Core types for AgentBench.
 * The AgentAdapter is the minimal interface agents must implement.
 */

// ─── Agent Adapter ────────────────────────────────────────────────────────────

/**
 * The minimal interface any agent must implement.
 * Takes a task prompt string and returns the agent's response.
 */
export type AgentAdapter = (task: string) => Promise<string>;

/**
 * Optional metadata an agent can provide.
 */
export interface AgentInfo {
  name: string;
  framework?: string;
  model?: string;
  version?: string;
  description?: string;
}

// ─── Task Definitions ─────────────────────────────────────────────────────────

export type TaskCategory =
  | 'tool-use'
  | 'reasoning'
  | 'code-gen'
  | 'research'
  | 'multi-step';

export type TaskDifficulty = 'easy' | 'medium' | 'hard';

export type ScoringMode = 'exact-match' | 'regex-match' | 'llm-judge';

export interface Task {
  id: string;
  name: string;
  description: string;
  prompt: string;
  category: TaskCategory;
  difficulty: TaskDifficulty;
  timeout_ms: number;
  scoring_mode: ScoringMode;
  /** For exact-match: the expected string output */
  expected_output?: string;
  /** For regex-match: the pattern to test against */
  expected_pattern?: string;
  /** For llm-judge: criteria description for the judge */
  evaluation_criteria?: string;
  tags?: string[];
}

// ─── Run Results ──────────────────────────────────────────────────────────────

export type TaskStatus = 'pass' | 'fail' | 'timeout' | 'error';

export interface TaskResult {
  task_id: string;
  task_name: string;
  category: TaskCategory;
  difficulty: TaskDifficulty;
  status: TaskStatus;
  score: number; // 0–100
  output: string;
  expected?: string;
  latency_ms: number;
  error?: string;
  judge_reasoning?: string;
}

export interface BenchmarkRun {
  id: string;
  agent: AgentInfo;
  started_at: string;
  completed_at: string;
  duration_ms: number;
  tasks_total: number;
  tasks_passed: number;
  tasks_failed: number;
  tasks_errored: number;
  overall_score: number; // 0–100 weighted average
  category_scores: Record<TaskCategory, CategoryScore>;
  avg_latency_ms: number;
  results: TaskResult[];
}

export interface CategoryScore {
  score: number;
  pass_rate: number;
  tasks_run: number;
  tasks_passed: number;
  avg_latency_ms: number;
}

// ─── CLI Config ───────────────────────────────────────────────────────────────

export interface BenchmarkConfig {
  /** Path to the agent adapter module */
  adapter: string;
  /** Task categories to run (default: all) */
  categories?: TaskCategory[];
  /** Task difficulties to run (default: all) */
  difficulties?: TaskDifficulty[];
  /** Additional task YAML files or directories */
  task_dirs?: string[];
  /** Maximum concurrent task executions */
  concurrency: number;
  /** Output directory for results */
  output_dir: string;
  /** Whether to generate HTML report */
  html_report: boolean;
  /** LLM config for llm-judge scoring */
  judge?: JudgeConfig;
  /** Agent metadata */
  agent?: Partial<AgentInfo>;
}

export interface JudgeConfig {
  provider: 'openai' | 'anthropic';
  model: string;
  api_key?: string;
}
