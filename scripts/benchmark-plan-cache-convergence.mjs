#!/usr/bin/env node
// Measure PostgreSQL plan-cache convergence behaviour for captured SQL shapes.
//
// PostgreSQL (plan_cache_mode=auto) keeps custom plans per (connection,
// statement) and, after five executions, switches to a cached generic plan
// when the generic plan's cost is not clearly worse. The switch therefore
// needs ~5 executions of the same statement on the same connection. Routes
// that fan a request out across several pooled connections, issuing each hot
// statement about once per request, never reach that selection point: every
// call pays a fresh custom-plan parse+plan, even when the generic plan is
// cheaper and the execution plan is equivalent.
//
// This benchmark reproduces both regimes against captured statements so a
// topology decision (pool shape, plan_cache_mode, warm-up) can be evaluated
// with numbers instead of guesses:
//
//   converged  - one connection, N calls: shows the switch at ~call 6.
//   diluted    - P rotating connections, 1 call each per round: shows the
//                selection point is never reached.
//   plans      - custom vs generic top-level plan cost per statement.
//
// Input is the JSON array written by the in-process route capture harness
// (one entry per issued statement: { text, params, ms, seq, ... }).
// No credentials or identifiers are committed; pass --db or set
// FRUCTA_DATABASE_URL.
//
// Usage:
//   node scripts/benchmark-plan-cache-convergence.mjs --input captured.json \
//     [--db postgres://user:pass@host:port/db] [--calls 12] [--pool 10]
//     [--only 4,11] [--json]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "packages", "db", "package.json"));
const postgresModule = require("postgres");
const postgres = postgresModule.default ?? postgresModule;

function parseArgs(argv) {
  const args = { calls: 12, pool: 10, only: null, json: false };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input") args.input = argv[++i];
    else if (arg === "--db") args.db = argv[++i];
    else if (arg === "--calls") args.calls = Number(argv[++i]);
    else if (arg === "--pool") args.pool = Number(argv[++i]);
    else if (arg === "--only") args.only = argv[++i].split(",").map(Number);
    else if (arg === "--json") args.json = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!args.input) throw new Error("--input <captured.json> is required");
  args.db ??= process.env.FRUCTA_DATABASE_URL;
  if (!args.db) throw new Error("--db or FRUCTA_DATABASE_URL is required");
  return args;
}

// Serialize a JS value as a PostgreSQL literal suitable for EXECUTE.
function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return `'${value.toISOString()}'`;
  if (Array.isArray(value)) {
    const elements = value.map((item) => {
      const text = String(item);
      if (text === "") return '""';
      if (/[",\\\s{}]/.test(text)) return `"${text.replace(/[\\"]/g, (m) => `\\${m}`)}"`;
      return text;
    });
    return `'${`{${elements.join(",")}}`}'`;
  }
  const text = String(value);
  if (text.includes("\\")) {
    return `E'${text.replace(/[\\']/g, (m) => (m === "\\" ? "\\\\" : "\\'"))}'`;
  }
  return `'${text.replace(/'/g, "''")}'`;
}

function executeLiteral(params) {
  return params.map(sqlLiteral).join(", ");
}

// "Sort  (cost=88.15..88.16 rows=1 ...)" -> total cost of the top node.
function topPlanCost(explainRows) {
  for (const row of explainRows) {
    const match = /cost=(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)/.exec(row["QUERY PLAN"] ?? "");
    if (match) return Number(match[2]);
  }
  return null;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];
}

async function timedCall(client, statementName, literal) {
  const started = performance.now();
  await client.unsafe(`EXPLAIN (ANALYZE) EXECUTE ${statementName} (${literal})`);
  return performance.now() - started;
}

async function main() {
  const args = parseArgs(process.argv);
  const captured = JSON.parse(readFileSync(args.input, "utf8"));
  if (!Array.isArray(captured) || captured.length === 0) throw new Error("input JSON is empty");
  const only = args.only ? new Set(args.only) : null;
  const shapes = [];
  const seen = new Set();
  for (const entry of captured) {
    const key = entry.text.trim().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    if (only && !only.has(entry.seq)) continue;
    shapes.push(entry);
  }

  // One dedicated single-connection client per regime; rotating workers for
  // the diluted regime. postgres.js pools would hide which connection ran
  // each call, which is exactly what this benchmark measures.
  const clientOptions = { max: 1, prepare: false };
  const workers = Array.from({ length: args.pool }, () => postgres(args.db, clientOptions));
  const convergedClient = postgres(args.db, clientOptions);
  const plansClient = postgres(args.db, clientOptions);
  const report = [];
  try {
    for (const shape of shapes) {
      const literal = executeLiteral(shape.params);
      const text = shape.text.trim();
      const record = {
        seq: shape.seq,
        length: shape.text.length,
        params: shape.params.length,
        head: text.replace(/\s+/g, " ").slice(0, 72),
      };

      // Converged regime: one connection, repeated executions.
      await convergedClient.unsafe(`PREPARE conv_s${shape.seq} AS ${text}`);
      const calls = [];
      for (let i = 0; i < args.calls; i++) calls.push(await timedCall(convergedClient, `conv_s${shape.seq}`, literal));
      const firstFive = median(calls.slice(0, 5));
      const switchIndex = calls.slice(5).findIndex((ms) => ms < firstFive * 0.5);
      record.converged = {
        callsMs: calls.map((ms) => Number(ms.toFixed(2))),
        switchAt: switchIndex >= 0 ? switchIndex + 6 : null,
        warmMedianMs: Number((median(calls.slice(5)) ?? NaN).toFixed(2)),
      };
      await convergedClient.unsafe(`DEALLOCATE conv_s${shape.seq}`);

      // Diluted regime: rotate across pool connections, one execution each.
      const diluted = [];
      for (let round = 0; round < args.calls; round++) {
        const workerIndex = round % args.pool;
        const name = `dil_s${shape.seq}_${workerIndex}`;
        if (round < args.pool) await workers[workerIndex].unsafe(`PREPARE ${name} AS ${text}`);
        diluted.push(await timedCall(workers[workerIndex], name, literal));
      }
      for (let workerIndex = 0; workerIndex < args.pool; workerIndex++) {
        await workers[workerIndex].unsafe(`DEALLOCATE dil_s${shape.seq}_${workerIndex}`);
      }
      record.diluted = {
        callsMs: diluted.map((ms) => Number(ms.toFixed(2))),
        warmMedianMs: Number((median(diluted.slice(5)) ?? NaN).toFixed(2)),
      };

      // Custom vs generic plan cost: first EXPLAIN sees the custom plan; six
      // executions push the statement past the selection point.
      await plansClient.unsafe(`PREPARE cost_s${shape.seq} AS ${text}`);
      const customRows = await plansClient.unsafe(`EXPLAIN EXECUTE cost_s${shape.seq} (${literal})`);
      for (let i = 0; i < 6; i++) await timedCall(plansClient, `cost_s${shape.seq}`, literal);
      const genericRows = await plansClient.unsafe(`EXPLAIN EXECUTE cost_s${shape.seq} (${literal})`);
      record.plans = {
        customCost: topPlanCost(customRows),
        genericCost: topPlanCost(genericRows),
      };
      await plansClient.unsafe(`DEALLOCATE cost_s${shape.seq}`);
      report.push(record);
    }
  } finally {
    await Promise.all([convergedClient.end({ timeout: 5 }), plansClient.end({ timeout: 5 }),
      ...workers.map((worker) => worker.end({ timeout: 5 }))]);
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 1));
    return;
  }
  console.log("seq  len   par | converged             | diluted             | custom/generic cost");
  for (const r of report) {
    console.log(
      `${String(r.seq).padStart(2)} ${String(r.length).padStart(5)} ${String(r.params).padStart(3)} |` +
        ` switch=${String(r.converged.switchAt ?? "never").padStart(6)} warm=${String(r.converged.warmMedianMs).padStart(6)}ms |` +
        ` warm=${String(r.diluted.warmMedianMs).padStart(6)}ms |` +
        ` ${String(r.plans.customCost ?? "?").padStart(8)}/${String(r.plans.genericCost ?? "?").padStart(8)} | ${r.head}`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});