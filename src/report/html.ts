/**
 * HTML report generator — creates a standalone HTML report with charts.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { BenchmarkRun } from '../types.js';
import type { ComparisonResult } from './json.js';

export interface HtmlReportOptions {
  outputDir: string;
  filename?: string;
}

/**
 * Generate a standalone HTML report for a single benchmark run.
 * Returns the path to the written file.
 */
export function writeHtmlReport(
  run: BenchmarkRun,
  options: HtmlReportOptions
): string {
  const { outputDir, filename } = options;
  fs.mkdirSync(outputDir, { recursive: true });

  const reportFilename =
    filename ??
    `agentbench-${run.agent.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-report.html`;

  const filePath = path.join(outputDir, reportFilename);
  const html = generateSingleRunHtml(run);
  fs.writeFileSync(filePath, html, 'utf-8');
  return filePath;
}

/**
 * Generate a comparison HTML report for two benchmark runs.
 */
export function writeComparisonHtmlReport(
  comparison: ComparisonResult,
  runA: BenchmarkRun,
  runB: BenchmarkRun,
  options: HtmlReportOptions
): string {
  const { outputDir, filename } = options;
  fs.mkdirSync(outputDir, { recursive: true });

  const reportFilename = filename ?? 'agentbench-comparison-report.html';
  const filePath = path.join(outputDir, reportFilename);
  const html = generateComparisonHtml(comparison, runA, runB);
  fs.writeFileSync(filePath, html, 'utf-8');
  return filePath;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function scoreColor(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 60) return '#f59e0b';
  if (score >= 40) return '#f97316';
  return '#ef4444';
}

function generateSingleRunHtml(run: BenchmarkRun): string {
  const categoryLabels = Object.keys(run.category_scores);
  const categoryData = categoryLabels.map(
    (cat) => run.category_scores[cat as keyof typeof run.category_scores].score
  );

  const latencyBuckets = computeLatencyBuckets(run.results.map((r) => r.latency_ms));

  const resultsRows = run.results
    .map(
      (r) => `
      <tr class="result-row ${r.status}">
        <td>${escapeHtml(r.task_name)}</td>
        <td><span class="badge badge-${r.category}">${escapeHtml(r.category)}</span></td>
        <td><span class="badge badge-${r.difficulty}">${escapeHtml(r.difficulty)}</span></td>
        <td><span class="status-${r.status}">${r.status.toUpperCase()}</span></td>
        <td><span style="color:${scoreColor(r.score)}; font-weight:bold">${r.score}</span></td>
        <td>${formatMs(r.latency_ms)}</td>
        <td class="output-cell" title="${escapeHtml(r.output.slice(0, 500))}">${escapeHtml(r.output.slice(0, 80))}${r.output.length > 80 ? '…' : ''}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AgentBench Report — ${escapeHtml(run.agent.name)}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; line-height: 1.6; }
    .container { max-width: 1200px; margin: 0 auto; padding: 2rem; }
    h1 { font-size: 2rem; font-weight: 700; color: #f8fafc; margin-bottom: 0.5rem; }
    h2 { font-size: 1.25rem; font-weight: 600; color: #cbd5e1; margin-bottom: 1rem; }
    .header { background: linear-gradient(135deg, #1e1b4b, #312e81); border-radius: 1rem; padding: 2rem; margin-bottom: 2rem; }
    .meta { color: #94a3b8; font-size: 0.875rem; margin-top: 0.5rem; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .stat-card { background: #1e293b; border-radius: 0.75rem; padding: 1.5rem; text-align: center; border: 1px solid #334155; }
    .stat-value { font-size: 2.5rem; font-weight: 700; }
    .stat-label { color: #94a3b8; font-size: 0.875rem; margin-top: 0.25rem; }
    .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
    .chart-card { background: #1e293b; border-radius: 0.75rem; padding: 1.5rem; border: 1px solid #334155; }
    .chart-container { position: relative; height: 280px; }
    .results-table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 0.75rem; overflow: hidden; border: 1px solid #334155; }
    .results-table th { background: #0f172a; padding: 0.75rem 1rem; text-align: left; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; }
    .results-table td { padding: 0.75rem 1rem; border-top: 1px solid #1e293b; font-size: 0.875rem; }
    .result-row.pass td { background: rgba(34, 197, 94, 0.03); }
    .result-row.fail td { background: rgba(239, 68, 68, 0.03); }
    .result-row.error td, .result-row.timeout td { background: rgba(249, 115, 22, 0.03); }
    .badge { display: inline-block; padding: 0.125rem 0.5rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 500; }
    .badge-tool-use { background: #1d4ed8; color: #bfdbfe; }
    .badge-reasoning { background: #7c3aed; color: #ddd6fe; }
    .badge-code-gen { background: #065f46; color: #a7f3d0; }
    .badge-research { background: #92400e; color: #fde68a; }
    .badge-multi-step { background: #9f1239; color: #fecdd3; }
    .badge-easy { background: #166534; color: #bbf7d0; }
    .badge-medium { background: #854d0e; color: #fef08a; }
    .badge-hard { background: #7f1d1d; color: #fecaca; }
    .status-pass { color: #22c55e; font-weight: 600; }
    .status-fail { color: #ef4444; font-weight: 600; }
    .status-error { color: #f97316; font-weight: 600; }
    .status-timeout { color: #f59e0b; font-weight: 600; }
    .output-cell { max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #94a3b8; font-size: 0.8rem; cursor: help; }
    .section { margin-bottom: 2rem; }
    @media (max-width: 768px) { .charts-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🤖 AgentBench Report</h1>
      <div style="font-size:1.25rem; color:#a5b4fc; margin-top:0.5rem">${escapeHtml(run.agent.name)}</div>
      <div class="meta">
        ${run.agent.framework ? `Framework: ${escapeHtml(run.agent.framework)} &nbsp;|&nbsp; ` : ''}
        ${run.agent.model ? `Model: ${escapeHtml(run.agent.model)} &nbsp;|&nbsp; ` : ''}
        Run: ${new Date(run.started_at).toLocaleString()} &nbsp;|&nbsp;
        Duration: ${formatMs(run.duration_ms)}
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value" style="color:${scoreColor(run.overall_score)}">${run.overall_score}</div>
        <div class="stat-label">Overall Score</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:#22c55e">${run.tasks_passed}</div>
        <div class="stat-label">Tasks Passed</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:#ef4444">${run.tasks_failed}</div>
        <div class="stat-label">Tasks Failed</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:#f97316">${run.tasks_errored}</div>
        <div class="stat-label">Errors/Timeouts</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:#60a5fa">${formatMs(run.avg_latency_ms)}</div>
        <div class="stat-label">Avg Latency</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:#a78bfa">${run.tasks_total}</div>
        <div class="stat-label">Total Tasks</div>
      </div>
    </div>

    <div class="charts-grid">
      <div class="chart-card">
        <h2>Score by Category</h2>
        <div class="chart-container">
          <canvas id="categoryChart"></canvas>
        </div>
      </div>
      <div class="chart-card">
        <h2>Latency Distribution</h2>
        <div class="chart-container">
          <canvas id="latencyChart"></canvas>
        </div>
      </div>
    </div>

    <div class="section">
      <h2>Task Results</h2>
      <table class="results-table">
        <thead>
          <tr>
            <th>Task</th>
            <th>Category</th>
            <th>Difficulty</th>
            <th>Status</th>
            <th>Score</th>
            <th>Latency</th>
            <th>Output Preview</th>
          </tr>
        </thead>
        <tbody>${resultsRows}</tbody>
      </table>
    </div>
  </div>

  <script>
    const categoryCtx = document.getElementById('categoryChart').getContext('2d');
    new Chart(categoryCtx, {
      type: 'radar',
      data: {
        labels: ${JSON.stringify(categoryLabels)},
        datasets: [{
          label: '${escapeHtml(run.agent.name)}',
          data: ${JSON.stringify(categoryData)},
          backgroundColor: 'rgba(139, 92, 246, 0.2)',
          borderColor: 'rgba(139, 92, 246, 1)',
          pointBackgroundColor: 'rgba(139, 92, 246, 1)',
          pointBorderColor: '#fff',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: 'rgba(139, 92, 246, 1)'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { r: { beginAtZero: true, max: 100, ticks: { color: '#94a3b8' }, grid: { color: '#334155' }, pointLabels: { color: '#cbd5e1' } } },
        plugins: { legend: { labels: { color: '#e2e8f0' } } }
      }
    });

    const latencyCtx = document.getElementById('latencyChart').getContext('2d');
    new Chart(latencyCtx, {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(latencyBuckets.labels)},
        datasets: [{
          label: 'Tasks',
          data: ${JSON.stringify(latencyBuckets.counts)},
          backgroundColor: 'rgba(96, 165, 250, 0.7)',
          borderColor: 'rgba(96, 165, 250, 1)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
          y: { beginAtZero: true, ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: '#334155' } }
        },
        plugins: { legend: { labels: { color: '#e2e8f0' } } }
      }
    });
  </script>
</body>
</html>`;
}

function computeLatencyBuckets(latencies: number[]): { labels: string[]; counts: number[] } {
  const buckets = [
    { label: '<1s', max: 1000 },
    { label: '1-3s', max: 3000 },
    { label: '3-5s', max: 5000 },
    { label: '5-10s', max: 10000 },
    { label: '10-30s', max: 30000 },
    { label: '>30s', max: Infinity },
  ];

  const counts = buckets.map(
    (b, i) =>
      latencies.filter((l) => l <= b.max && (i === 0 || l > buckets[i - 1].max)).length
  );

  return { labels: buckets.map((b) => b.label), counts };
}

function generateComparisonHtml(
  comparison: ComparisonResult,
  runA: BenchmarkRun,
  runB: BenchmarkRun
): string {
  const categories = Object.keys(comparison.categories);
  const dataA = categories.map((c) => comparison.categories[c].a);
  const dataB = categories.map((c) => comparison.categories[c].b);

  const winnerLabel =
    comparison.overall.winner === 'a'
      ? comparison.agentA.name
      : comparison.overall.winner === 'b'
      ? comparison.agentB.name
      : 'Tie';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AgentBench Comparison — ${escapeHtml(comparison.agentA.name)} vs ${escapeHtml(comparison.agentB.name)}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; line-height: 1.6; }
    .container { max-width: 1200px; margin: 0 auto; padding: 2rem; }
    h1 { font-size: 2rem; font-weight: 700; color: #f8fafc; margin-bottom: 0.5rem; }
    h2 { font-size: 1.25rem; font-weight: 600; color: #cbd5e1; margin-bottom: 1rem; }
    .header { background: linear-gradient(135deg, #1e1b4b, #312e81); border-radius: 1rem; padding: 2rem; margin-bottom: 2rem; }
    .vs { color: #94a3b8; margin: 0 1rem; }
    .winner-badge { display: inline-block; background: #fbbf24; color: #1c1917; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.875rem; font-weight: 700; margin-top: 0.5rem; }
    .comparison-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
    .agent-card { background: #1e293b; border-radius: 0.75rem; padding: 1.5rem; border: 1px solid #334155; text-align: center; }
    .agent-score { font-size: 3rem; font-weight: 700; }
    .agent-name { font-size: 1.125rem; color: #cbd5e1; margin-bottom: 0.5rem; }
    .chart-card { background: #1e293b; border-radius: 0.75rem; padding: 1.5rem; border: 1px solid #334155; margin-bottom: 2rem; }
    .chart-container { position: relative; height: 350px; }
    .diff-positive { color: #22c55e; }
    .diff-negative { color: #ef4444; }
    .diff-neutral { color: #94a3b8; }
    table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 0.75rem; overflow: hidden; border: 1px solid #334155; }
    th { background: #0f172a; padding: 0.75rem 1rem; text-align: left; font-size: 0.75rem; text-transform: uppercase; color: #94a3b8; }
    td { padding: 0.75rem 1rem; border-top: 1px solid #1e293b; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🤖 AgentBench Comparison</h1>
      <div style="font-size:1.25rem; margin-top:0.5rem">
        <span style="color:#a5b4fc">${escapeHtml(comparison.agentA.name)}</span>
        <span class="vs">vs</span>
        <span style="color:#86efac">${escapeHtml(comparison.agentB.name)}</span>
      </div>
      <div><span class="winner-badge">🏆 Winner: ${escapeHtml(winnerLabel)}</span></div>
    </div>

    <div class="comparison-grid">
      <div class="agent-card">
        <div class="agent-name">${escapeHtml(comparison.agentA.name)}</div>
        <div class="agent-score" style="color:${scoreColor(comparison.overall.a)}">${comparison.overall.a}</div>
        <div style="color:#94a3b8; font-size:0.875rem">Avg Latency: ${formatMs(comparison.latency.a)}</div>
      </div>
      <div class="agent-card">
        <div class="agent-name">${escapeHtml(comparison.agentB.name)}</div>
        <div class="agent-score" style="color:${scoreColor(comparison.overall.b)}">${comparison.overall.b}</div>
        <div style="color:#94a3b8; font-size:0.875rem">Avg Latency: ${formatMs(comparison.latency.b)}</div>
      </div>
    </div>

    <div class="chart-card">
      <h2>Category Score Comparison</h2>
      <div class="chart-container">
        <canvas id="comparisonChart"></canvas>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Category</th>
          <th>${escapeHtml(comparison.agentA.name)}</th>
          <th>${escapeHtml(comparison.agentB.name)}</th>
          <th>Difference</th>
        </tr>
      </thead>
      <tbody>
        ${categories
          .map((cat) => {
            const d = comparison.categories[cat];
            const diff = d.diff;
            const diffClass = diff > 0 ? 'diff-positive' : diff < 0 ? 'diff-negative' : 'diff-neutral';
            const diffStr = diff > 0 ? `+${diff}` : String(diff);
            return `<tr>
              <td>${escapeHtml(cat)}</td>
              <td style="color:${scoreColor(d.a)}">${d.a}</td>
              <td style="color:${scoreColor(d.b)}">${d.b}</td>
              <td class="${diffClass}">${diffStr}</td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>
  </div>

  <script>
    const ctx = document.getElementById('comparisonChart').getContext('2d');
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(categories)},
        datasets: [
          {
            label: '${escapeHtml(comparison.agentA.name)}',
            data: ${JSON.stringify(dataA)},
            backgroundColor: 'rgba(165, 180, 252, 0.7)',
            borderColor: 'rgba(165, 180, 252, 1)',
            borderWidth: 1
          },
          {
            label: '${escapeHtml(comparison.agentB.name)}',
            data: ${JSON.stringify(dataB)},
            backgroundColor: 'rgba(134, 239, 172, 0.7)',
            borderColor: 'rgba(134, 239, 172, 1)',
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
          y: { beginAtZero: true, max: 100, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } }
        },
        plugins: { legend: { labels: { color: '#e2e8f0' } } }
      }
    });
  </script>
</body>
</html>`;
}
