/**
 * CrewAI adapter wrapper.
 * Wraps a CrewAI Crew into the AgentAdapter interface.
 * CrewAI is a Python framework; this adapter is for JS/TS wrappers or HTTP proxies.
 */
import type { AgentAdapter } from '../types.js';

/**
 * Minimal interface for a CrewAI-compatible crew (JS wrapper or HTTP proxy).
 */
interface CrewAICompatible {
  kickoff(inputs?: Record<string, unknown>): Promise<unknown>;
}

/**
 * Wrap a CrewAI crew into an AgentAdapter.
 * The task string is passed as `{ task: taskString }` to kickoff().
 *
 * @example
 * ```ts
 * // Assuming you have a JS wrapper around a CrewAI HTTP endpoint
 * const crew = new CrewProxy('http://localhost:8000');
 * const adapter = createCrewAIAdapter(crew);
 * ```
 */
export function createCrewAIAdapter(
  crew: CrewAICompatible,
  inputKey = 'task'
): AgentAdapter {
  return async (task: string): Promise<string> => {
    const result = await crew.kickoff({ [inputKey]: task });

    if (typeof result === 'string') {
      return result;
    }
    if (result && typeof result === 'object') {
      const obj = result as Record<string, unknown>;
      if (typeof obj['output'] === 'string') return obj['output'];
      if (typeof obj['result'] === 'string') return obj['result'];
      if (typeof obj['final_output'] === 'string') return obj['final_output'];
      return JSON.stringify(result);
    }
    return String(result);
  };
}

/**
 * Create an HTTP-based CrewAI adapter that calls a running CrewAI server.
 * The server should accept POST /run with { task: string } and return { output: string }.
 */
export function createCrewAIHttpAdapter(baseUrl: string): AgentAdapter {
  return async (task: string): Promise<string> => {
    const response = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task }),
    });

    if (!response.ok) {
      throw new Error(`CrewAI server error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data['output'] === 'string') return data['output'];
    if (typeof data['result'] === 'string') return data['result'];
    return JSON.stringify(data);
  };
}
