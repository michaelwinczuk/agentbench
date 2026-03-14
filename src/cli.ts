#!/usr/bin/env node
/**
 * AgentBench CLI entry point.
 */
import { Command } from 'commander';
import { initCommand } from './commands/init.js';
import { runCommand } from './commands/run.js';
import { compareCommand } from './commands/compare.js';
import { tasksCommand } from './commands/tasks.js';

const program = new Command();

program
  .name('agentbench')
  .description('Framework-agnostic AI agent benchmarking tool')
  .version('0.1.0');

program.addCommand(initCommand());
program.addCommand(runCommand());
program.addCommand(compareCommand());
program.addCommand(tasksCommand());

program.parse(process.argv);
