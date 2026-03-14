/**
 * Tests for the task loader.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { loadTasksFromFile, loadTasksFromDirectory, loadBuiltInTasks } from '../src/tasks/loader.js';

describe('loadTasksFromFile', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentbench-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('loads a valid task file with tasks array', () => {
    const yaml = `
tasks:
  - id: test-task-1
    name: Test Task
    description: A test task
    prompt: What is 2+2?
    category: reasoning
    difficulty: easy
    timeout_ms: 10000
    scoring_mode: exact-match
    expected_output: "4"
`;
    const filePath = path.join(tmpDir, 'test.yaml');
    fs.writeFileSync(filePath, yaml);

    const tasks = loadTasksFromFile(filePath);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].id).toBe('test-task-1');
    expect(tasks[0].name).toBe('Test Task');
    expect(tasks[0].category).toBe('reasoning');
    expect(tasks[0].scoring_mode).toBe('exact-match');
    expect(tasks[0].expected_output).toBe('4');
  });

  it('loads a bare array task file', () => {
    const yaml = `
- id: bare-task
  name: Bare Task
  description: A bare array task
  prompt: Hello?
  category: tool-use
  difficulty: easy
  timeout_ms: 5000
  scoring_mode: exact-match
  expected_output: "Hello!"
`;
    const filePath = path.join(tmpDir, 'bare.yaml');
    fs.writeFileSync(filePath, yaml);

    const tasks = loadTasksFromFile(filePath);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].id).toBe('bare-task');
  });

  it('throws on invalid YAML', () => {
    const filePath = path.join(tmpDir, 'invalid.yaml');
    fs.writeFileSync(filePath, 'tasks: [invalid: yaml: here');
    expect(() => loadTasksFromFile(filePath)).toThrow();
  });

  it('throws on missing required fields', () => {
    const yaml = `
tasks:
  - id: incomplete
    name: Incomplete Task
    # missing required fields
`;
    const filePath = path.join(tmpDir, 'incomplete.yaml');
    fs.writeFileSync(filePath, yaml);
    expect(() => loadTasksFromFile(filePath)).toThrow(/validation failed/i);
  });

  it('throws when exact-match task has no expected_output', () => {
    const yaml = `
tasks:
  - id: no-expected
    name: No Expected
    description: Missing expected output
    prompt: What?
    category: reasoning
    difficulty: easy
    timeout_ms: 5000
    scoring_mode: exact-match
`;
    const filePath = path.join(tmpDir, 'no-expected.yaml');
    fs.writeFileSync(filePath, yaml);
    expect(() => loadTasksFromFile(filePath)).toThrow();
  });

  it('applies default timeout_ms when not specified', () => {
    const yaml = `
tasks:
  - id: default-timeout
    name: Default Timeout
    description: Uses default timeout
    prompt: Test?
    category: reasoning
    difficulty: easy
    scoring_mode: exact-match
    expected_output: "yes"
`;
    const filePath = path.join(tmpDir, 'default-timeout.yaml');
    fs.writeFileSync(filePath, yaml);

    const tasks = loadTasksFromFile(filePath);
    expect(tasks[0].timeout_ms).toBe(30_000);
  });
});

describe('loadTasksFromDirectory', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentbench-dir-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns empty array for non-existent directory', () => {
    const tasks = loadTasksFromDirectory('/non/existent/path');
    expect(tasks).toHaveLength(0);
  });

  it('loads tasks from multiple YAML files', () => {
    const yaml1 = `tasks:
  - id: task-a
    name: Task A
    description: First task
    prompt: A?
    category: reasoning
    difficulty: easy
    scoring_mode: exact-match
    expected_output: "a"`;

    const yaml2 = `tasks:
  - id: task-b
    name: Task B
    description: Second task
    prompt: B?
    category: code-gen
    difficulty: medium
    scoring_mode: llm-judge
    evaluation_criteria: "Should return b"`;

    fs.writeFileSync(path.join(tmpDir, 'a.yaml'), yaml1);
    fs.writeFileSync(path.join(tmpDir, 'b.yaml'), yaml2);

    const tasks = loadTasksFromDirectory(tmpDir);
    expect(tasks).toHaveLength(2);
    const ids = tasks.map((t) => t.id).sort();
    expect(ids).toEqual(['task-a', 'task-b']);
  });

  it('ignores non-YAML files', () => {
    const yaml = `tasks:
  - id: only-task
    name: Only Task
    description: The only task
    prompt: Only?
    category: research
    difficulty: easy
    scoring_mode: exact-match
    expected_output: "only"`;

    fs.writeFileSync(path.join(tmpDir, 'tasks.yaml'), yaml);
    fs.writeFileSync(path.join(tmpDir, 'readme.md'), '# readme');
    fs.writeFileSync(path.join(tmpDir, 'config.json'), '{}');

    const tasks = loadTasksFromDirectory(tmpDir);
    expect(tasks).toHaveLength(1);
  });
});

describe('loadBuiltInTasks', () => {
  it('loads built-in tasks without error', () => {
    // This test verifies the built-in YAML files are valid
    // It may return 0 tasks in test environment if built-in dir is not present
    expect(() => loadBuiltInTasks()).not.toThrow();
  });

  it('returns Task objects with required fields', () => {
    const tasks = loadBuiltInTasks();
    for (const task of tasks) {
      expect(task.id).toBeTruthy();
      expect(task.name).toBeTruthy();
      expect(task.prompt).toBeTruthy();
      expect(['tool-use', 'reasoning', 'code-gen', 'research', 'multi-step']).toContain(task.category);
      expect(['easy', 'medium', 'hard']).toContain(task.difficulty);
      expect(['exact-match', 'regex-match', 'llm-judge']).toContain(task.scoring_mode);
    }
  });
});
