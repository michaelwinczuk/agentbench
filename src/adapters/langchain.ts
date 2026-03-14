/**
 * LangChain adapter wrapper.
 * Wraps a LangChain Runnable/Chain into the AgentAdapter interface.
 */
import type { AgentAdapter } from '../types.js';

/**
 * Minimal interface for a LangChain Runnable.
 * We use duck-typing so callers don't need to install langchain as a peer dep.
 */
interface LangChainRunnable {
  invoke(input: Record<string, unknown> | string): Promise<unknown>;
}

/**
 * Wrap a LangChain chain or agent into an AgentAdapter.
 *
 * @example
 * ```ts
 * import { ChatOpenAI } from '@langchain/openai';
 * import { createLangChainAdapter } from '@agentbench/cli/adapters/langchain';
 *
 * const llm = new ChatOpenAI({ model: 'gpt-4o' });
 * const adapter = createLangChainAdapter(llm);
 * ```
 */
export function createLangChainAdapter(
  chain: LangChainRunnable,
  inputKey = 'input'
): AgentAdapter {
  return async (task: string): Promise<string> => {
    const result = await chain.invoke({ [inputKey]: task });

    // Handle various LangChain output shapes
    if (typeof result === 'string') {
      return result;
    }
    if (result && typeof result === 'object') {
      const obj = result as Record<string, unknown>;
      // AIMessage shape
      if (typeof obj['content'] === 'string') {
        return obj['content'];
      }
      // { output: string } shape
      if (typeof obj['output'] === 'string') {
        return obj['output'];
      }
      // { text: string } shape
      if (typeof obj['text'] === 'string') {
        return obj['text'];
      }
      return JSON.stringify(result);
    }
    return String(result);
  };
}
