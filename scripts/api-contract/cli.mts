// Compares the hand-written API models with the backend OpenAPI document.
// Exit codes: 0 in sync, 1 drift, 2 input unavailable or invalid.
import { resolve } from 'node:path';

import { ALLOW_LIST, IGNORED_SCHEMAS } from './allow-list.mts';
import { compare } from './compare.mts';
import type { Drift } from './compare.mts';
import { InputError, loadModelsProgram, loadOpenApi, resolveSource } from './load.mts';

const ROOT_DIR = resolve(import.meta.dirname, '..', '..');

function formatDrifts(drifts: readonly Drift[]): string {
  const bySchema = new Map<string, string[]>();
  for (const drift of drifts) {
    bySchema.set(drift.schema, [...(bySchema.get(drift.schema) ?? []), drift.message]);
  }
  return [...bySchema]
    .map(([schema, messages]) => [schema, ...messages.map((m) => `  - ${m}`)].join('\n'))
    .join('\n\n');
}

async function main(): Promise<number> {
  const argument = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
  try {
    const source = resolveSource(argument, process.env, ROOT_DIR);
    const openapi = await loadOpenApi(source);
    const program = loadModelsProgram(ROOT_DIR);
    const drifts = compare(program, openapi, {
      allowList: [...ALLOW_LIST],
      ignoredSchemas: [...IGNORED_SCHEMAS],
    });
    if (drifts.length === 0) {
      process.stdout.write(`api:check: models match ${source}\n`);
      return 0;
    }
    process.stdout.write(`api:check: drift against ${source}\n\n${formatDrifts(drifts)}\n`);
    return 1;
  } catch (error) {
    if (error instanceof InputError) {
      process.stderr.write(`api:check: ${error.message}\n`);
      return 2;
    }
    throw error;
  }
}

process.exitCode = await main();
