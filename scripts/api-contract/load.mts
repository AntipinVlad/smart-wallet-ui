import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

import type { OpenApiDocument } from './compare.mts';

export class InputError extends Error {}

const RECOVERY_HINT =
  'Start the backend (npm start proxies /api to the backend target in proxy.conf.json) ' +
  'or pass an OpenAPI file: npm run api:check -- <file>.';

const REQUEST_TIMEOUT_MS = 10_000;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function proxyTarget(rootDir: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(rootDir, 'proxy.conf.json'), 'utf8'));
  } catch (error) {
    throw new InputError(`Cannot read proxy.conf.json: ${describe(error)}`);
  }
  const api = isObject(parsed) ? parsed['/api'] : undefined;
  const target = isObject(api) ? api['target'] : undefined;
  if (typeof target !== 'string') {
    throw new InputError('proxy.conf.json has no "/api".target to derive the OpenAPI URL from.');
  }
  return new URL('/openapi.json', target).href;
}

/** Order: CLI argument, env API_OPENAPI_URL (empty = unset), proxy target + /openapi.json. */
export function resolveSource(
  argument: string | undefined,
  env: NodeJS.ProcessEnv,
  rootDir: string,
): string {
  if (argument) return argument;
  const fromEnv = env['API_OPENAPI_URL'];
  if (fromEnv) return fromEnv;
  return proxyTarget(rootDir);
}

async function readSource(source: string): Promise<string> {
  if (/^https?:\/\//i.test(source)) {
    try {
      const response = await fetch(source, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!response.ok) {
        throw new InputError(`${source} answered HTTP ${response.status}. ${RECOVERY_HINT}`);
      }
      return await response.text();
    } catch (error) {
      if (error instanceof InputError) throw error;
      throw new InputError(`Cannot fetch ${source}: ${describe(error)}. ${RECOVERY_HINT}`);
    }
  }
  try {
    return readFileSync(source, 'utf8');
  } catch (error) {
    throw new InputError(`Cannot read file ${source}: ${describe(error)}. ${RECOVERY_HINT}`);
  }
}

export async function loadOpenApi(source: string): Promise<OpenApiDocument> {
  const text = await readSource(source);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new InputError(`${source} is not valid JSON: ${describe(error)}`);
  }
  if (!isObject(parsed)) throw new InputError(`${source} is not an OpenAPI document.`);
  const components = parsed['components'];
  const schemas = isObject(components) ? components['schemas'] : undefined;
  if (!isObject(schemas)) {
    throw new InputError(`${source} has no components.schemas, so it is not usable.`);
  }
  const version = typeof parsed['openapi'] === 'string' ? parsed['openapi'] : '';
  return { openapi: version, components: { schemas } };
}

const COMPILER_OPTIONS: ts.CompilerOptions = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  skipLibCheck: true,
  noEmit: true,
};

/** Builds the TS program over the model files (specs excluded); diagnostics are an input error. */
export function loadModelsProgram(rootDir: string): ts.Program {
  const modelsDir = join(rootDir, 'src', 'app', 'core', 'api', 'models');
  let entries: string[];
  try {
    entries = readdirSync(modelsDir, { recursive: true, encoding: 'utf8' });
  } catch (error) {
    throw new InputError(`Cannot read the models directory ${modelsDir}: ${describe(error)}`);
  }
  const files = entries
    .filter((entry) => entry.endsWith('.ts') && !entry.endsWith('.spec.ts'))
    .map((entry) => join(modelsDir, entry));
  const program = ts.createProgram(files, COMPILER_OPTIONS);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length > 0) {
    const text = diagnostics
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
      .join('\n');
    throw new InputError(`TypeScript diagnostics in the models:\n${text}`);
  }
  return program;
}
