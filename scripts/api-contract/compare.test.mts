import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

import { compare, findUntaggedModels } from './compare.mts';
import type { AllowEntry, Drift, OpenApiDocument } from './compare.mts';

const virtualRoot = resolve(import.meta.dirname, '__virtual__').replaceAll('\\', '/');

const compilerOptions: ts.CompilerOptions = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
};

function makeProgram(sources: Record<string, string>): ts.Program {
  const files = new Map(
    Object.entries(sources).map(([name, text]) => [`${virtualRoot}/${name}`, text]),
  );
  const host = ts.createCompilerHost(compilerOptions);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (file) => files.has(file) || fileExists(file);
  host.readFile = (file) => files.get(file) ?? readFile(file);
  host.getSourceFile = (file, languageVersion, onError, shouldCreate) => {
    const text = files.get(file);
    return text === undefined
      ? getSourceFile(file, languageVersion, onError, shouldCreate)
      : ts.createSourceFile(file, text, languageVersion, true);
  };
  return ts.createProgram([...files.keys()], compilerOptions, host);
}

function doc(schemas: Record<string, unknown>): OpenApiDocument {
  return { openapi: '3.1.0', components: { schemas } };
}

function run(
  source: string,
  schemas: Record<string, unknown>,
  options: { allowList?: AllowEntry[]; ignoredSchemas?: string[] } = {},
): Drift[] {
  return compare(makeProgram({ 'models.ts': source }), doc(schemas), {
    allowList: [],
    ignoredSchemas: [],
    ...options,
  });
}

function mentions(drifts: Drift[], ...needles: string[]): boolean {
  return drifts.some((d) => needles.every((n) => `${d.schema} ${d.message}`.includes(n)));
}

const str = { type: 'string' };
const num = { type: 'number' };

const walletTs = `
/** @schema Wallet */
export interface Wallet {
  id: string;
  balance: string;
  note?: string;
  tag: string | null;
}`;

const walletSchema = {
  Wallet: {
    type: 'object',
    required: ['id', 'balance', 'tag'],
    properties: {
      id: str,
      balance: str,
      note: str,
      tag: { anyOf: [str, { type: 'null' }] },
    },
  },
};

describe('compare: object properties', () => {
  it('reports no drift when the model matches the schema', () => {
    assert.deepEqual(run(walletTs, walletSchema), []);
  });

  it('reports a property that exists in OpenAPI but not in the model', () => {
    const schemas = structuredClone(walletSchema);
    Object.assign(schemas.Wallet.properties, { extra: str });
    const drifts = run(walletTs, schemas);
    assert.ok(mentions(drifts, 'Wallet', 'extra'), JSON.stringify(drifts));
  });

  it('reports a property that exists in the model but not in OpenAPI', () => {
    const schemas = structuredClone(walletSchema);
    Reflect.deleteProperty(schemas.Wallet.properties, 'note');
    const drifts = run(walletTs, schemas);
    assert.ok(mentions(drifts, 'Wallet', 'note'), JSON.stringify(drifts));
  });

  it('reports a required property that the model declares optional', () => {
    const drifts = run(walletTs.replace('id: string;', 'id?: string;'), walletSchema);
    assert.ok(mentions(drifts, 'Wallet', 'id'), JSON.stringify(drifts));
  });

  it('reports an optional property that the model declares required', () => {
    const drifts = run(walletTs.replace('note?: string;', 'note: string;'), walletSchema);
    assert.ok(mentions(drifts, 'Wallet', 'note'), JSON.stringify(drifts));
  });

  it('reports a nullable property that the model declares non-null', () => {
    const drifts = run(walletTs.replace('tag: string | null;', 'tag: string;'), walletSchema);
    assert.ok(mentions(drifts, 'Wallet', 'tag'), JSON.stringify(drifts));
  });

  it('reports a non-null property that the model declares nullable', () => {
    const drifts = run(
      walletTs.replace('balance: string;', 'balance: string | null;'),
      walletSchema,
    );
    assert.ok(mentions(drifts, 'Wallet', 'balance'), JSON.stringify(drifts));
  });

  it('reports a primitive type mismatch', () => {
    const drifts = run(walletTs.replace('balance: string;', 'balance: number;'), walletSchema);
    assert.ok(mentions(drifts, 'Wallet', 'balance'), JSON.stringify(drifts));
  });

  it('maps integer and boolean to number and boolean', () => {
    const source = `
/** @schema Counter */
export interface Counter { n: number; ok: boolean }`;
    const schemas = {
      Counter: {
        type: 'object',
        required: ['n', 'ok'],
        properties: { n: { type: 'integer', format: 'int32' }, ok: { type: 'boolean' } },
      },
    };
    assert.deepEqual(run(source, schemas), []);
  });

  it('treats a non-required property with a default as optional', () => {
    const source = `
/** @schema Opts */
export interface Opts { size?: number }`;
    const schemas = {
      Opts: { type: 'object', properties: { size: { type: 'integer', default: 20 } } },
    };
    assert.deepEqual(run(source, schemas), []);
  });
});

describe('compare: enums and literals', () => {
  const enumTs = `
/** @schema Currency */
export const Currency = { Uah: 'uah', Usd: 'usd' } as const;
export type Currency = (typeof Currency)[keyof typeof Currency];`;

  it('accepts an enum const whose values equal the schema enum (companion type exempt)', () => {
    assert.deepEqual(run(enumTs, { Currency: { type: 'string', enum: ['usd', 'uah'] } }), []);
  });

  it('reports an enum value present in OpenAPI but missing in the const', () => {
    const drifts = run(enumTs, {
      Currency: { type: 'string', enum: ['uah', 'usd', 'eur'] },
    });
    assert.ok(mentions(drifts, 'Currency', 'eur'), JSON.stringify(drifts));
  });

  it('reports an enum value present in the const but removed from OpenAPI', () => {
    const drifts = run(enumTs, { Currency: { type: 'string', enum: ['uah'] } });
    assert.ok(mentions(drifts, 'Currency', 'usd'), JSON.stringify(drifts));
  });

  it('resolves a $ref to a renamed enum through the tagged declaration', () => {
    const source = `
/** @schema CurrencyEnum */
export const Currency = { Uah: 'uah', Usd: 'usd' } as const;
export type Currency = (typeof Currency)[keyof typeof Currency];

/** @schema Wallet */
export interface Wallet { currency: Currency }`;
    const schemas = {
      CurrencyEnum: { type: 'string', enum: ['uah', 'usd'] },
      Wallet: {
        type: 'object',
        required: ['currency'],
        properties: { currency: { $ref: '#/components/schemas/CurrencyEnum' } },
      },
    };
    assert.deepEqual(run(source, schemas), []);
  });

  it('reports a $ref that points to a different schema than the property type', () => {
    const source = `
/** @schema CurrencyEnum */
export const Currency = { Uah: 'uah' } as const;
export type Currency = (typeof Currency)[keyof typeof Currency];

/** @schema KindEnum */
export const Kind = { A: 'a' } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

/** @schema Wallet */
export interface Wallet { currency: Currency }`;
    const schemas = {
      CurrencyEnum: { type: 'string', enum: ['uah'] },
      KindEnum: { type: 'string', enum: ['a'] },
      Wallet: {
        type: 'object',
        required: ['currency'],
        properties: { currency: { $ref: '#/components/schemas/KindEnum' } },
      },
    };
    const drifts = run(source, schemas);
    assert.ok(mentions(drifts, 'Wallet', 'currency'), JSON.stringify(drifts));
  });

  it('compares an inline const literal', () => {
    const source = `
/** @schema Health */
export interface Health { status: 'ok' }`;
    const schema = (value: string) => ({
      Health: {
        type: 'object',
        required: ['status'],
        properties: { status: { type: 'string', const: value } },
      },
    });
    assert.deepEqual(run(source, schema('ok')), []);
    assert.ok(mentions(run(source, schema('down')), 'Health', 'status'));
  });

  it('compares an inline enum as a literal-union set', () => {
    const source = `
/** @schema Query */
export interface Query { sort: 'asc' | 'desc' }`;
    const schema = (values: string[]) => ({
      Query: {
        type: 'object',
        required: ['sort'],
        properties: { sort: { type: 'string', enum: values } },
      },
    });
    assert.deepEqual(run(source, schema(['desc', 'asc'])), []);
    assert.ok(mentions(run(source, schema(['asc'])), 'Query', 'sort'));
  });
});

describe('compare: arrays, generics and inheritance', () => {
  it('compares array items recursively', () => {
    const source = `
/** @schema Bag */
export interface Bag { tags: string[] }`;
    const schema = (items: unknown) => ({
      Bag: {
        type: 'object',
        required: ['tags'],
        properties: { tags: { type: 'array', items } },
      },
    });
    assert.deepEqual(run(source, schema(str)), []);
    assert.ok(mentions(run(source, schema(num)), 'Bag', 'tags'));
  });

  it('resolves a generic alias instantiation', () => {
    const source = `
/** @schemaNone generic wrapper */
export interface Page<T> { items: T[]; total: number }

/** @schema Item */
export interface Item { id: string }

/** @schema ItemsPage */
export type ItemsPage = Page<Item>;`;
    const schemas = {
      Item: { type: 'object', required: ['id'], properties: { id: str } },
      ItemsPage: {
        type: 'object',
        required: ['items', 'total'],
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/Item' } },
          total: { type: 'integer' },
        },
      },
    };
    assert.deepEqual(run(source, schemas), []);
    const missing = structuredClone(schemas);
    Object.assign(missing.ItemsPage.properties, { pages: { type: 'integer' } });
    assert.ok(mentions(run(source, missing), 'ItemsPage', 'pages'));
  });

  it('includes properties inherited through extends', () => {
    const source = `
/** @schema Base */
export interface Base { id: string }

/** @schema Child */
export interface Child extends Base { name: string }`;
    const schemas = {
      Base: { type: 'object', required: ['id'], properties: { id: str } },
      Child: { type: 'object', required: ['id', 'name'], properties: { id: str, name: str } },
    };
    assert.deepEqual(run(source, schemas), []);
  });
});

describe('compare: allow-list', () => {
  const source = `
/** @schema OperationRequest */
export interface OperationRequest { amount: string }`;
  const entry: AllowEntry = {
    schema: 'OperationRequest',
    property: 'amount',
    kind: 'type',
    reason: 'money is a string in the UI',
  };
  const schemas = (amount: unknown) => ({
    OperationRequest: {
      type: 'object',
      required: ['amount'],
      properties: { amount },
    },
  });
  const numberOrString = { anyOf: [num, str] };

  it('reports the deviation when it is not allow-listed', () => {
    const drifts = run(source, schemas(numberOrString));
    assert.ok(mentions(drifts, 'OperationRequest', 'amount'), JSON.stringify(drifts));
  });

  it('suppresses an allow-listed deviation', () => {
    assert.deepEqual(run(source, schemas(numberOrString), { allowList: [entry] }), []);
  });

  it('reports a stale allow-list entry when the deviation is gone', () => {
    const drifts = run(source, schemas(str), { allowList: [entry] });
    assert.ok(mentions(drifts, 'OperationRequest', 'amount'), JSON.stringify(drifts));
  });
});

describe('compare: tags', () => {
  it('reports an exported model with neither @schema nor @schemaNone', () => {
    const drifts = run('export interface Loose { a: string }', {});
    assert.ok(mentions(drifts, 'Loose'), JSON.stringify(drifts));
  });

  it('accepts @schemaNone when the name is absent from OpenAPI', () => {
    const source = '/** @schemaNone client-only query */\nexport interface Query { a: string }';
    assert.deepEqual(run(source, {}), []);
  });

  it('reports @schemaNone on a name that exists in OpenAPI', () => {
    const source = '/** @schemaNone claimed client-only */\nexport interface Wallet { id: string }';
    const drifts = run(source, { Wallet: { type: 'object', properties: { id: str } } });
    assert.ok(mentions(drifts, 'Wallet'), JSON.stringify(drifts));
  });

  it('reports a @schema tag naming an unknown schema', () => {
    const source = '/** @schema Nope */\nexport interface Wallet { id: string }';
    const drifts = run(source, {});
    assert.ok(mentions(drifts, 'Nope'), JSON.stringify(drifts));
  });

  it('reports an OpenAPI schema that has no @schema tag', () => {
    const drifts = run(walletTs, {
      ...walletSchema,
      Orphan: { type: 'object', properties: {} },
    });
    assert.ok(mentions(drifts, 'Orphan'), JSON.stringify(drifts));
  });

  it('does not report an untagged OpenAPI schema listed in ignoredSchemas', () => {
    const drifts = run(
      walletTs,
      { ...walletSchema, ValidationError: { type: 'object', properties: {} } },
      { ignoredSchemas: ['ValidationError'] },
    );
    assert.deepEqual(drifts, []);
  });
});

describe('findUntaggedModels', () => {
  it('lists exported models without a tag and skips enum companion types', () => {
    const source = `
/** @schema Currency */
export const Currency = { Uah: 'uah' } as const;
export type Currency = (typeof Currency)[keyof typeof Currency];
/** @schemaNone local */
export interface Tagged { a: string }
export interface Loose { a: string }`;
    assert.deepEqual(findUntaggedModels(makeProgram({ 'models.ts': source })), ['Loose']);
  });

  it('finds no untagged exports in the real API models', () => {
    const modelsDir = resolve(import.meta.dirname, '../../src/app/core/api/models');
    const files = readdirSync(modelsDir, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .map((f) => join(modelsDir, f));
    const program = ts.createProgram(files, compilerOptions);
    assert.deepEqual(findUntaggedModels(program), []);
  });
});
