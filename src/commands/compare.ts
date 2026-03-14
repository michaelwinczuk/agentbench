/**
 * `agentbench compare` — compare two benchmark result files.
 */
import { Command } from 'commander';
import * as path from 'path';
import chalk from 'chalk';
import { readJsonReport, compareRuns } from '../report/json.js';
import { writeComparisonHtmlReport } from '../report/html.js';

export function compareCommand(): Command {
  return new Command('compare')
    .description('Compare two benchmark result JSON files')
    .argument('<fileA>', 'First result file (baseline)')
    .argument('<fileB>', 'Second result file (challenger)')
    .option('-o, --output <dir>', 'Output directory for comparison report', './agentbench-results')
    .option('--no-html', 'Skip HTML report generation')
    .action(async (
      fileA: string,
      fileB: string,
      options: { output: string; html: boolean }
    ) => {
      try {
        const pathA = path.resolve(fileA);
        const pathB = path.resolve(fileB);

        console.log('');
        console.log(chalk.bold('📊 AgentBench Comparison'));
        console.log(`   Baseline:   ${chalk.cyan(pathA)}`);
        console.log(`   Challenger: ${chalk.cyan(pathB)}`);
        console.log('');

        const runA = readJsonReport(pathA);
        const runB = readJsonReport(pathB);
        const comparison = compareRuns(runA, runB);

        // Print comparison table
        console.log(chalk.bold('Overall Scores:'));
        console.log(`  ${comparison.agentA.name.padEnd(20)} ${String(comparison.overall.a).padStart(3)}/100`);
        console.log(`  ${comparison.agentB.name.padEnd(20)} ${String(comparison.overall.b).padStart(3)}/100`);

        const diff = comparison.overall.diff;
        const diffStr = diff > 0 ? chalk.green(`+${diff}`) : diff < 0 ? chalk.red(String(diff)) : chalk.gray('0');
        console.log(`  ${'Difference'.padEnd(20)} ${diffStr}`);
        console.log('');

        const winner =
          comparison.overall.winner === 'a'
            ? chalk.green(`🏆 ${comparison.agentA.name}`)
            : comparison.overall.winner === 'b'
            ? chalk.green(`🏆 ${comparison.agentB.name}`)
            : chalk.yellow('🤝 Tie');
        console.log(`  Winner: ${winner}`);
        console.log('');

        console.log(chalk.bold('Category Breakdown:'));
        const header = `  ${'Category'.padEnd(14)} ${comparison.agentA.name.slice(0, 12).padEnd(14)} ${comparison.agentB.name.slice(0, 12).padEnd(14)} Diff`;
        console.log(chalk.gray(header));
        console.log(chalk.gray('  ' + '─'.repeat(50)));

        for (const [cat, scores] of Object.entries(comparison.categories)) {
          const catDiff = scores.diff;
          const diffDisplay =
            catDiff > 0
              ? chalk.green(`+${catDiff}`)
              : catDiff < 0
              ? chalk.red(String(catDiff))
              : chalk.gray('0');
          console.log(
            `  ${cat.padEnd(14)} ${String(scores.a).padEnd(14)} ${String(scores.b).padEnd(14)} ${diffDisplay}`
          );
        }
        console.log('');

        console.log(chalk.bold('Latency:'));
        const latDiff = comparison.latency.diff;
        const latDiffStr =
          latDiff < 0
            ? chalk.green(`${latDiff}ms (faster)`)
            : latDiff > 0
            ? chalk.red(`+${latDiff}ms (slower)`)
            : chalk.gray('same');
        console.log(`  ${comparison.agentA.name}: ${runA.avg_latency_ms}ms`);
        console.log(`  ${comparison.agentB.name}: ${runB.avg_latency_ms}ms  ${latDiffStr}`);
        console.log('');

        if (options.html) {
          const htmlPath = writeComparisonHtmlReport(
            comparison,
            runA,
            runB,
            { outputDir: path.resolve(options.output) }
          );
          console.log(chalk.green(`✓ Comparison report: ${htmlPath}`));
          console.log('');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(`\nError: ${message}`));
        process.exit(1);
      }
    });
}
