/**
 * Task loader — reads YAML task files and returns validated Task objects.
 */
import * as fs from 'fs';
import * as path from 'path';
import { parse as parseYaml } from 'yaml';
import { TaskFileSchema } from './schema.js';
import type { Task, TaskCategory, TaskDifficulty } from '../types.js';

/** Directory containing built-in tasks */
const BUILT_IN_DIR = path.join(__dirname, 'built-in');

/**
 * Load all built-in tasks.
 */
export function loadBuiltInTasks(): Task[] {
  return loadTasksFromDirectory(BUILT_IN_DIR);
}

/**
 * Load tasks from a directory (recursively finds all .yaml/.yml files).
 */
export function loadTasksFromDirectory(dir: string): Task[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const tasks: Task[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      tasks.push(...loadTasksFromDirectory(fullPath));
    } else if (entry.isFile() && /\.ya?ml$/i.test(entry.name)) {
      try {
        const fileTasks = loadTasksFromFile(fullPath);
        tasks.push(...fileTasks);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to load tasks from ${fullPath}: ${message}`);
      }
    }
  }

  return tasks;
}

/**
 * Load tasks from a single YAML file.
 */
export function loadTasksFromFile(filePath: string): Task[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  let raw: unknown;

  try {
    raw = parseYaml(content);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`YAML parse error in ${filePath}: ${message}`);
  }

  // Support both { tasks: [...] } and bare array formats
  const normalized = Array.isArray(raw) ? { tasks: raw } : raw;

  const result = TaskFileSchema.safeParse(normalized);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Task validation failed in ${filePath}:\n${issues}`);
  }

  return result.data.tasks as Task[];
}

/**
 * Load tasks from multiple sources and merge them.
 * Deduplicates by task ID (later sources override earlier ones).
 */
export function loadAllTasks(
  extraDirs: string[] = [],
  filters?: {
    categories?: TaskCategory[];
    difficulties?: TaskDifficulty[];
  }
): Task[] {
  const taskMap = new Map<string, Task>();

  // Load built-in tasks first
  for (const task of loadBuiltInTasks()) {
    taskMap.set(task.id, task);
  }

  // Load extra task directories (override built-ins if same ID)
  for (const dir of extraDirs) {
    for (const task of loadTasksFromDirectory(dir)) {
      taskMap.set(task.id, task);
    }
  }

  let tasks = Array.from(taskMap.values());

  // Apply filters
  if (filters?.categories && filters.categories.length > 0) {
    tasks = tasks.filter((t) => filters.categories!.includes(t.category));
  }
  if (filters?.difficulties && filters.difficulties.length > 0) {
    tasks = tasks.filter((t) => filters.difficulties!.includes(t.difficulty));
  }

  return tasks;
}
