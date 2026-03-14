/**
 * @agentbench/cli public API.
 * Re-exports the types and utilities needed by adapter authors.
 */
export type {
  AgentAdapter,
  AgentInfo,
  BenchmarkConfig,
  BenchmarkRun,
  CategoryScore,
  JudgeConfig,
  Task,
  TaskCategory,
  TaskDifficulty,
  TaskResult,
  TaskStatus,
  ScoringMode,
} from './types.js';

export { evaluate } from './evaluator.js';
export { runTask, runAllTasks } from './runner.js';
export { scoreResult, scoreExactMatch, scoreRegexMatch, scoreLlmJudge } from './scoring.js';
export { loadAllTasks, loadBuiltInTasks, loadTasksFromFile, loadTasksFromDirectory } from './tasks/loader.js';
export { writeJsonReport, readJsonReport, compareRuns } from './report/json.js';
export { writeHtmlReport, writeComparisonHtmlReport } from './report/html.js';
export { createLangChainAdapter } from './adapters/langchain.js';
export { createCrewAIAdapter, createCrewAIHttpAdapter } from './adapters/crewai.js';
export { createOpenAIAssistantAdapter, createOpenAIChatAdapter } from './adapters/openai.js';
