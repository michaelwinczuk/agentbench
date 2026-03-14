/**
 * `agentbench tasks` — list available benchmark tasks.
 */
import { Command } from 'commander';
import chalk from 'chalk';
import { loadAllTasks } from '../tasks/loader.js';
import type { TaskCategory, TaskDifficulty } from '../types.js';

export function tasksCommand(): Command {
  return new Command('tasks')
    .description('List available benchmark tasks')
    .option('-c, --category <cat>', 'Filter by category')
    .option('-d, --difficulty <diff>', 'Filter by difficulty')
    .option('--task-dir <dir>', 'Additional task directory to include')
    .option('--json', 'Output as JSON')
    .action((options: {
      category?: string;
      difficulty?: string;
      taskDir?: string;
      json?: boolean;
    }) => {
      try {
        const tasks = loadAllTasks(
          options.taskDir ? [options.taskDir] : [],
          {
            categories: options.category
              ? [options.category as TaskCategory]
              : undefined,
            difficulties: options.difficulty
              ? [options.difficulty as TaskDifficulty]
              : undefined,
          }
        );

        if (options.json) {
          console.log(JSON.stringify(tasks, null, 2));
          return;
        }

        console.log('');
        console.log(chalk.bold(`📋 AgentBench Tasks (${tasks.length} total)`));
        console.log('');

        // Group by category
        const byCategory = new Map<string, typeof tasks>();
        for (const task of tasks) {
          const cat = task.category;
          if (!byCategory.has(cat)) byCategory.set(cat, []);
          byCategory.get(cat)!.push(task);
        }

        const categoryColors: Record<string, (s: string) => string> = {
          'tool-use': chalk.blue,
          'reasoning': chalk.magenta,
          'code-gen': chalk.green,
          'research': chalk.yellow,
          'multi-step': chalk.red,
        };

        for (const [cat, catTasks] of byCategory) {
          const colorFn = categoryColors[cat] ?? chalk.white;
          console.log(colorFn(chalk.bold(`  ${cat.toUpperCase()} (${catTasks.length})`)));

          for (const task of catTasks) {
            const diffColor =
              task.difficulty === 'easy'
                ? chalk.green
                : task.difficulty === 'medium'
                ? chalk.yellow
                : chalk.red;

            console.log(
              `    ${chalk.gray(task.id.padEnd(35))} ` +
              `${diffColor(task.difficulty.padEnd(8))} ` +
              `${chalk.gray(task.scoring_mode.padEnd(14))} ` +
              task.name
            );
          }
          console.log('');
        }

        console.log(chalk.gray(`  Scoring modes: exact-match | regex-match | llm-judge`));
        console.log(chalk.gray(`  Use --category or --difficulty to filter`));
        console.log('');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(`Error: ${message}`));
        process.exit(1);
      }
    });
}
