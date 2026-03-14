/**
 * OpenAI Assistants adapter wrapper.
 * Wraps the OpenAI Assistants API into the AgentAdapter interface.
 */
import type { AgentAdapter } from '../types.js';

/**
 * Minimal OpenAI client interface (duck-typed to avoid hard dependency).
 */
interface OpenAIClient {
  beta: {
    threads: {
      create(): Promise<{ id: string }>;
      messages: {
        create(threadId: string, params: Record<string, unknown>): Promise<unknown>;
        list(threadId: string): Promise<{ data: Array<{ role: string; content: Array<{ type: string; text?: { value: string } }> }> }>;
      };
      runs: {
        createAndPoll(threadId: string, params: Record<string, unknown>): Promise<{ status: string }>;
      };
    };
  };
  chat: {
    completions: {
      create(params: Record<string, unknown>): Promise<{
        choices: Array<{ message: { content: string | null } }>;
      }>;
    };
  };
}

/**
 * Wrap an OpenAI Assistant into an AgentAdapter.
 *
 * @example
 * ```ts
 * import OpenAI from 'openai';
 * import { createOpenAIAssistantAdapter } from '@agentbench/cli/adapters/openai';
 *
 * const client = new OpenAI();
 * const adapter = createOpenAIAssistantAdapter(client, 'asst_abc123');
 * ```
 */
export function createOpenAIAssistantAdapter(
  client: OpenAIClient,
  assistantId: string
): AgentAdapter {
  return async (task: string): Promise<string> => {
    // Create a new thread for each task
    const thread = await client.beta.threads.create();

    // Add the task as a user message
    await client.beta.threads.messages.create(thread.id, {
      role: 'user',
      content: task,
    });

    // Run the assistant and wait for completion
    const run = await client.beta.threads.runs.createAndPoll(thread.id, {
      assistant_id: assistantId,
    });

    if (run.status !== 'completed') {
      throw new Error(`Assistant run ended with status: ${run.status}`);
    }

    // Retrieve the assistant's response
    const messages = await client.beta.threads.messages.list(thread.id);
    const assistantMessage = messages.data.find((m) => m.role === 'assistant');

    if (!assistantMessage) {
      throw new Error('No assistant message found in thread');
    }

    const textContent = assistantMessage.content.find((c) => c.type === 'text');
    if (!textContent || !textContent.text) {
      throw new Error('No text content in assistant message');
    }

    return textContent.text.value;
  };
}

/**
 * Wrap the OpenAI Chat Completions API into an AgentAdapter.
 * Simpler than the Assistants API — no thread management needed.
 *
 * @example
 * ```ts
 * import OpenAI from 'openai';
 * import { createOpenAIChatAdapter } from '@agentbench/cli/adapters/openai';
 *
 * const client = new OpenAI();
 * const adapter = createOpenAIChatAdapter(client, 'gpt-4o');
 * ```
 */
export function createOpenAIChatAdapter(
  client: OpenAIClient,
  model = 'gpt-4o',
  systemPrompt?: string
): AgentAdapter {
  return async (task: string): Promise<string> => {
    const messages: Array<{ role: string; content: string }> = [];

    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: task });

    const response = await client.chat.completions.create({
      model,
      messages,
      temperature: 0.7,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in OpenAI response');
    }
    return content;
  };
}
