/**
 * `agentbench run` — execute a benchmark run.
 */
import { Command } from 'commander';
import * as path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import type { AgentAdapter, AgentInfo, BenchmarkConfig, Task, TaskResult } from '../types.js';
import { evaluate } from '../evaluator.js';
import { writeJsonReport } from '../report/json.js';
import { writeHtmlReport } from '../report/html.js';

export function runCommand(): Command {
  return new Command('run')
    .description('Run a benchmark against an agent adapter')
    .option('-a, --adapter <path>', 'Path to the agent adapter module')
    .option('-n, --name <name>', 'Agent name', 'My Agent')
    .option('--framework <framework>', 'Agent framework (e.g. langchain, crewai)')
    .option('--model <model>', 'Model name (e.g. gpt-4o)')
    .option('-c, --categories <cats>', 'Comma-separated categories to run (tool-use,reasoning,code-gen,research,multi-step)')
    .option('-d, --difficulties <diffs>', 'Comma-separated difficulties (easy,medium,hard)')
    .option('--concurrency <n>', 'Max concurrent tasks', '3')
    .option('-o, --output <dir>', 'Output directory', './agentbench-results')
    .option('--no-html', 'Skip HTML report generation')
    .option('--task-dir <dir>', 'Additional task directory')
    .option('--judge-key <key>', 'OpenAI API key for LLM judge scoring')
    .action(async (options: {
      adapter?: string;
      name: string;
      framework?: string;
      model?: string;
      categories?: string;
      difficulties?: string;
      concurrency: string;
      output: string;
      html: boolean;
      taskDir?: string;
      judgeKey?: string;
    }) => {
      try {
        // Resolve adapter
        const adapterPath = options.adapter
          ? path.resolve(options.adapter)
          : null;

        if (!adapterPath) {
          console.error(chalk.red('Error: --adapter <path> is required'));
          console.error('  Example: agentbench run --adapter ./my-agent.ts');
          process.exit(1);
        }

        // Load adapter module
        let adapter: AgentAdapter;
        try {
          const mod = await import(adapterPath) as { default?: AgentAdapter } | AgentAdapter;
          if (typeof mod === 'function') {
            adapter = mod;
          } else if (mod && typeof (mod as { default?: AgentAdapter }).default === 'function') {
            adapter = (mod as { default: AgentAdapter }).default;
          } else {
            throw new Error('Adapter module must export a default function');
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(chalk.red(`Error loading adapter: ${message}`));
          process.exit(1);
        }

        const agentInfo: AgentInfo = {
          name: options.name,
          framework: options.framework,
          model: options.model,
        };

        const config: BenchmarkConfig = {
          adapter: adapterPath,
          categories: options.categories
            ? (options.categories.split(',').map((c) => c.trim()) as BenchmarkConfig['categories'])
            : undefined,
          difficulties: options.difficulties
            ? (options.difficulties.split(',').map((d) => d.trim()) as BenchmarkConfig['difficulties'])
            : undefined,
          task_dirs: options.taskDir ? [options.taskDir] : [],
          concurrency: parseInt(options.concurrency, 10) || 3,
          output_dir: path.resolve(options.output),
          html_report: options.html,
          judge: options.judgeKey
            ? { provider: 'openai', model: 'gpt-4o-mini', api_key: options.judgeKey }
            : undefined,
        };

        console.log('');
        console.log(chalk.bold('🤖 AgentBench'));
        console.log(`   Agent: ${chalk.cyan(agentInfo.name)}`);
        if (agentInfo.framework) console.log(`   Framework: ${chalk.cyan(agentInfo.framework)}`);
        if (agentInfo.model) console.log(`   Model: ${chalk.cyan(agentInfo.model)}`);
        console.log(`   Concurrency: ${chalk.cyan(String(config.concurrency))}`);
        console.log('');

        const spinner = ora('Loading tasks...').start();
        let taskCount = 0;
        let completedCount = 0;

        const run = await evaluate(adapter, config, agentInfo, {
          onTaskStart: (task: Task) => {
            taskCount++;
            spinner.text = `Running tasks... [${completedCount}/${taskCount}] ${task.name}`;
          },
          onTaskComplete: (result: TaskResult, index: number, total: number) => {
            completedCount = index;
            const icon = result.status === 'pass' ? chalk.green('✓') : result.status === 'fail' ? chalk.red('✗') : chalk.yellow('!');
            spinner.text = `Running tasks... [${index}/${total}] ${icon} ${result.task_name} (${result.score}/100)`;
          },
        });

        spinner.succeed(`Completed ${run.tasks_total} tasks in ${(run.duration_ms / 1000).toFixed(1)}s`);
        console.log('');

        // Print summary
        console.log(chalk.bold('Results:'));
        console.log(`  Overall Score:  ${chalk.bold(scoreColor(run.overall_score, String(run.overall_score)))}/100`);
        console.log(`  Pass Rate:      ${chalk.green(String(run.tasks_passed))}/${run.tasks_total} tasks`);
        console.log(`  Avg Latency:    ${chalk.cyan(formatMs(run.avg_latency_ms))}`);
        console.log('');
        console.log(chalk.bold('Category Scores:'));
        for (const [cat, score] of Object.entries(run.category_scores)) {
          if (score.tasks_run > 0) {
            console.log(`  ${cat.padEnd(12)} ${scoreColor(score.score, String(score.score).padStart(3))}/100  (${score.tasks_passed}/${score.tasks_run} passed)`);
          }
        }
        console.log('');

        // Write reports
        const jsonPath = writeJsonReport(run, { outputDir: config.output_dir });
        console.log(chalk.green(`✓ JSON report: ${jsonPath}`));

        if (config.html_report) {
          const htmlPath = writeHtmlReport(run, { outputDir: config.output_dir });
          console.log(chalk.green(`✓ HTML report: ${htmlPath}`));
        }

        console.log('');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(`\nError: ${message}`));
        if (err instanceof Error && err.stack) {
          console.error(chalk.gray(err.stack));
        }
        process.exit(1);
      }
    });
}

function scoreColor(score: number, text: string): string {
  if (score >= 80) return chalk.green(text);
  if (score >= 60) return chalk.yellow(text);
  if (score >= 40) return chalk.hex('#f97316')(text);
  return chalk.red(text);
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
