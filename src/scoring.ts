/**
 * Scoring engine — supports exact-match, regex-match, and llm-judge modes.
 */
import type { Task, TaskStatus } from './types.js';

export interface ScoreResult {
  score: number; // 0–100
  judgeReasoning?: string;
}

/**
 * Score a task result based on the task's scoring mode.
 */
export async function scoreResult(
  task: Task,
  output: string,
  status: TaskStatus
): Promise<ScoreResult> {
  // Errors and timeouts always score 0
  if (status === 'error' || status === 'timeout') {
    return { score: 0 };
  }

  switch (task.scoring_mode) {
    case 'exact-match':
      return scoreExactMatch(task, output);
    case 'regex-match':
      return scoreRegexMatch(task, output);
    case 'llm-judge':
      return scoreLlmJudge(task, output);
    default:
      return { score: 0 };
  }
}

/**
 * Exact-match scoring: 100 if output matches expected, 0 otherwise.
 * Trims whitespace and normalizes line endings before comparison.
 */
export function scoreExactMatch(task: Task, output: string): ScoreResult {
  if (!task.expected_output) {
    return { score: 0, judgeReasoning: 'No expected_output defined for exact-match task' };
  }

  const normalizedOutput = output.trim().replace(/\r\n/g, '\n');
  const normalizedExpected = task.expected_output.trim().replace(/\r\n/g, '\n');

  const match = normalizedOutput === normalizedExpected;
  return {
    score: match ? 100 : 0,
    judgeReasoning: match
      ? 'Exact match'
      : `Expected: "${normalizedExpected}" | Got: "${normalizedOutput.slice(0, 100)}"`,
  };
}

/**
 * Regex-match scoring: 100 if output matches the pattern, 0 otherwise.
 */
export function scoreRegexMatch(task: Task, output: string): ScoreResult {
  if (!task.expected_pattern) {
    return { score: 0, judgeReasoning: 'No expected_pattern defined for regex-match task' };
  }

  let regex: RegExp;
  try {
    regex = new RegExp(task.expected_pattern, 'i');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { score: 0, judgeReasoning: `Invalid regex pattern: ${message}` };
  }

  const match = regex.test(output.trim());
  return {
    score: match ? 100 : 0,
    judgeReasoning: match
      ? `Matched pattern: ${task.expected_pattern}`
      : `Did not match pattern: ${task.expected_pattern} | Got: "${output.trim().slice(0, 100)}"`,
  };
}

/**
 * LLM-judge scoring: uses a configurable LLM to score response quality 0–100.
 * Falls back to a heuristic score if no LLM is configured.
 */
export async function scoreLlmJudge(
  task: Task,
  output: string,
  judgeConfig?: { apiKey: string; model?: string }
): Promise<ScoreResult> {
  if (!task.evaluation_criteria) {
    return { score: 0, judgeReasoning: 'No evaluation_criteria defined for llm-judge task' };
  }

  // If no judge config, use heuristic scoring
  if (!judgeConfig?.apiKey) {
    return scoreHeuristic(task, output);
  }

  try {
    return await callLlmJudge(task, output, judgeConfig);
  } catch (err) {
    // Fall back to heuristic on LLM failure
    const message = err instanceof Error ? err.message : String(err);
    const heuristic = scoreHeuristic(task, output);
    return {
      ...heuristic,
      judgeReasoning: `LLM judge failed (${message}), using heuristic. ${heuristic.judgeReasoning ?? ''}`,
    };
  }
}

/**
 * Heuristic scoring for llm-judge tasks when no LLM is available.
 * Checks output length and basic quality signals.
 */
export function scoreHeuristic(task: Task, output: string): ScoreResult {
  const trimmed = output.trim();

  if (!trimmed) {
    return { score: 0, judgeReasoning: 'Empty output' };
  }

  // Basic quality signals
  let score = 50; // Base score for non-empty output

  // Reward longer, more detailed responses (up to a point)
  if (trimmed.length > 50) score += 10;
  if (trimmed.length > 200) score += 10;
  if (trimmed.length > 500) score += 5;

  // Penalize very short responses
  if (trimmed.length < 10) score -= 20;

  // Check if output contains keywords from evaluation criteria
  if (task.evaluation_criteria) {
    const criteriaWords = task.evaluation_criteria
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 4);
    const outputLower = trimmed.toLowerCase();
    const matchCount = criteriaWords.filter((w) => outputLower.includes(w)).length;
    const matchRate = criteriaWords.length > 0 ? matchCount / criteriaWords.length : 0;
    score += Math.round(matchRate * 25);
  }

  return {
    score: Math.min(100, Math.max(0, score)),
    judgeReasoning: 'Heuristic score (no LLM judge configured)',
  };
}

/**
 * Call an LLM to judge the response quality.
 */
async function callLlmJudge(
  task: Task,
  output: string,
  config: { apiKey: string; model?: string }
): Promise<ScoreResult> {
  const model = config.model ?? 'gpt-4o-mini';

  const prompt = `You are an objective evaluator for AI agent responses.

Task: ${task.name}
Task Prompt: ${task.prompt}

Evaluation Criteria:
${task.evaluation_criteria}

Agent Response:
${output}

Score the response from 0 to 100 based on how well it meets the evaluation criteria.
- 100: Perfect, fully meets all criteria
- 75: Good, meets most criteria with minor issues
- 50: Partial, meets some criteria
- 25: Poor, barely meets criteria
- 0: Fails, does not meet criteria at all

Respond with JSON: { "score": <number 0-100>, "reasoning": "<brief explanation>" }`;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    throw new Error(`LLM judge API error: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
  };

  const content = data.choices[0]?.message?.content;
  if (!content) throw new Error('Empty response from LLM judge');

  const parsed = JSON.parse(content) as { score: number; reasoning: string };

  if (typeof parsed.score !== 'number' || parsed.score < 0 || parsed.score > 100) {
    throw new Error(`Invalid score from LLM judge: ${parsed.score}`);
  }

  return {
    score: Math.round(parsed.score),
    judgeReasoning: parsed.reasoning,
  };
}
