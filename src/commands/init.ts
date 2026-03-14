/**
 * `agentbench init` — scaffold an agent adapter file.
 */
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';

const ADAPTER_TEMPLATE = `/**
 * AgentBench adapter for my agent.
 * Implement the AgentAdapter interface: (task: string) => Promise<string>
 */

// Example: simple OpenAI chat completion adapter
// import OpenAI from 'openai';
// import { createOpenAIChatAdapter } from '@agentbench/cli/adapters/openai';
// const client = new OpenAI();
// export default createOpenAIChatAdapter(client, 'gpt-4o');

// Or implement your own:
export default async function myAgent(task: string): Promise<string> {
  // TODO: implement your agent here
  // The task parameter is the prompt string from the benchmark task
  // Return the agent's response as a string
  throw new Error('Agent not implemented. Edit this file to add your agent.');
}
`;

const CONFIG_TEMPLATE = `/**
 * AgentBench configuration.
 * Run: npx agentbench run --config agentbench.config.ts
 */
import type { BenchmarkConfig } from '@agentbench/cli';

const config: BenchmarkConfig = {
  adapter: './my-agent.ts',
  concurrency: 3,
  output_dir: './agentbench-results',
  html_report: true,
  agent: {
    name: 'My Agent',
    framework: 'custom',
    model: 'gpt-4o',
  },
  // Optionally filter tasks:
  // categories: ['reasoning', 'code-gen'],
  // difficulties: ['easy', 'medium'],
};

export default config;
`;

export function initCommand(): Command {
  return new Command('init')
    .description('Scaffold an agent adapter file and config')
    .option('-o, --output <dir>', 'Output directory', '.')
    .option('--name <name>', 'Agent name', 'my-agent')
    .action((options: { output: string; name: string }) => {
      const outputDir = path.resolve(options.output);
      const adapterFile = path.join(outputDir, `${options.name}.ts`);
      const configFile = path.join(outputDir, 'agentbench.config.ts');

      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      if (fs.existsSync(adapterFile)) {
        console.log(chalk.yellow(`⚠  ${adapterFile} already exists, skipping`));
      } else {
        fs.writeFileSync(adapterFile, ADAPTER_TEMPLATE, 'utf-8');
        console.log(chalk.green(`✓  Created ${adapterFile}`));
      }

      if (fs.existsSync(configFile)) {
        console.log(chalk.yellow(`⚠  ${configFile} already exists, skipping`));
      } else {
        fs.writeFileSync(configFile, CONFIG_TEMPLATE, 'utf-8');
        console.log(chalk.green(`✓  Created ${configFile}`));
      }

      console.log('');
      console.log(chalk.bold('Next steps:'));
      console.log(`  1. Edit ${chalk.cyan(adapterFile)} to implement your agent`);
      console.log(`  2. Run ${chalk.cyan('npx agentbench run')} to start benchmarking`);
      console.log('');
    });
}
