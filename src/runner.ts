/**
 * Task runner — executes agent adapters against tasks with timeout and concurrency control.
 */
import type { AgentAdapter, Task, TaskResult, TaskStatus } from './types.js';
import { scoreResult } from './scoring.js';

export interface RunnerOptions {
  concurrency?: number;
  onTaskStart?: (task: Task) => void;
  onTaskComplete?: (result: TaskResult) => void;
}

/**
 * Run a single task against an agent adapter.
 * Captures output, latency, and handles timeouts/errors.
 */
export async function runTask(
  adapter: AgentAdapter,
  task: Task
): Promise<TaskResult> {
  const startTime = Date.now();
  let output = '';
  let status: TaskStatus = 'pass';
  let error: string | undefined;

  try {
    // Race the adapter call against a timeout
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Task timed out after ${task.timeout_ms}ms`));
      }, task.timeout_ms);
      // Allow Node.js to exit if this is the only thing running
      if (typeof timer.unref === 'function') timer.unref();
    });

    output = await Promise.race([adapter(task.prompt), timeoutPromise]);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('timed out')) {
      status = 'timeout';
    } else {
      status = 'error';
    }
    error = message;
    output = '';
  }

  const latency_ms = Date.now() - startTime;

  // Score the result
  const { score, judgeReasoning } = await scoreResult(task, output, status);

  // Determine final pass/fail based on score (only if no error/timeout)
  if (status !== 'timeout' && status !== 'error') {
    status = score >= 50 ? 'pass' : 'fail';
  }

  return {
    task_id: task.id,
    task_name: task.name,
    category: task.category,
    difficulty: task.difficulty,
    status,
    score,
    output,
    expected: task.expected_output ?? task.expected_pattern ?? task.evaluation_criteria,
    latency_ms,
    error,
    judge_reasoning: judgeReasoning,
  };
}

/**
 * Run all tasks against an agent adapter with concurrency control.
 */
export async function runAllTasks(
  adapter: AgentAdapter,
  tasks: Task[],
  options: RunnerOptions = {}
): Promise<TaskResult[]> {
  const { concurrency = 3, onTaskStart, onTaskComplete } = options;
  const results: TaskResult[] = [];
  const queue = [...tasks];
  const inFlight = new Set<Promise<void>>();

  return new Promise((resolve, reject) => {
    function scheduleNext() {
      while (inFlight.size < concurrency && queue.length > 0) {
        const task = queue.shift()!;
        onTaskStart?.(task);

        const promise = runTask(adapter, task)
          .then((result) => {
            results.push(result);
            onTaskComplete?.(result);
            inFlight.delete(promise);
            scheduleNext();

            if (inFlight.size === 0 && queue.length === 0) {
              resolve(results);
            }
          })
          .catch((err) => {
            inFlight.delete(promise);
            reject(err);
          });

        inFlight.add(promise);
      }

      // Handle empty task list
      if (inFlight.size === 0 && queue.length === 0) {
        resolve(results);
      }
    }

    scheduleNext();
  });
}
