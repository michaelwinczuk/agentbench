/**
 * Tests for the scoring engine.
 */
import { describe, it, expect } from 'vitest';
import { scoreExactMatch, scoreRegexMatch, scoreHeuristic } from '../src/scoring.js';
import type { Task } from '../src/types.js';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'test-task',
    name: 'Test Task',
    description: 'A test task',
    prompt: 'What is 2+2?',
    category: 'reasoning',
    difficulty: 'easy',
    timeout_ms: 10000,
    scoring_mode: 'exact-match',
    tags: [],
    ...overrides,
  };
}

describe('scoreExactMatch', () => {
  it('returns 100 for exact match', () => {
    const task = makeTask({ expected_output: '4' });
    const result = scoreExactMatch(task, '4');
    expect(result.score).toBe(100);
  });

  it('returns 0 for non-match', () => {
    const task = makeTask({ expected_output: '4' });
    const result = scoreExactMatch(task, '5');
    expect(result.score).toBe(0);
  });

  it('trims whitespace before comparing', () => {
    const task = makeTask({ expected_output: '4' });
    const result = scoreExactMatch(task, '  4  \n');
    expect(result.score).toBe(100);
  });

  it('returns 0 when no expected_output', () => {
    const task = makeTask({ scoring_mode: 'exact-match' });
    const result = scoreExactMatch(task, '4');
    expect(result.score).toBe(0);
  });
});

describe('scoreRegexMatch', () => {
  it('returns 100 when pattern matches', () => {
    const task = makeTask({ scoring_mode: 'regex-match', expected_pattern: '^\\d+$' });
    const result = scoreRegexMatch(task, '42');
    expect(result.score).toBe(100);
  });

  it('returns 0 when pattern does not match', () => {
    const task = makeTask({ scoring_mode: 'regex-match', expected_pattern: '^\\d+$' });
    const result = scoreRegexMatch(task, 'hello');
    expect(result.score).toBe(0);
  });

  it('returns 0 for invalid regex', () => {
    const task = makeTask({ scoring_mode: 'regex-match', expected_pattern: '[invalid' });
    const result = scoreRegexMatch(task, 'test');
    expect(result.score).toBe(0);
  });
});

describe('scoreHeuristic', () => {
  it('returns 0 for empty output', () => {
    const task = makeTask({ scoring_mode: 'llm-judge', evaluation_criteria: 'Be helpful' });
    const result = scoreHeuristic(task, '');
    expect(result.score).toBe(0);
  });

  it('returns higher score for longer output', () => {
    const task = makeTask({ scoring_mode: 'llm-judge', evaluation_criteria: 'Be helpful' });
    const short = scoreHeuristic(task, 'Hi');
    const long = scoreHeuristic(task, 'This is a much longer and more detailed response that covers the topic thoroughly.');
    expect(long.score).toBeGreaterThan(short.score);
  });

  it('penalizes very short responses', () => {
    const task = makeTask({ scoring_mode: 'llm-judge', evaluation_criteria: 'Be helpful' });
    const result = scoreHeuristic(task, 'Hi');
    expect(result.score).toBeLessThan(50);
  });
});
