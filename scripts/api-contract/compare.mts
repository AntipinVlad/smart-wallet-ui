// Pure comparison of the tagged TS models with an OpenAPI document. No I/O.
import ts from 'typescript';

export interface Drift {
  schema: string;
  message: string;
}

export type AllowKind = 'type' | 'nullability';

export interface AllowEntry {
  schema: string;
  property: string;
  kind: AllowKind;
  reason: string;
}

export interface OpenApiDocument {
  openapi: string;
  components: { schemas: Record<string, unknown> };
}

export interface CompareOptions {
  allowList?: readonly AllowEntry[];
  ignoredSchemas?: readonly string[];
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// ---- Tagged declarations -------------------------------------------------------------------

interface Model {
  name: string;
  statement: ts.Statement;
  symbol: ts.Symbol | undefined;
  tag: { kind: 'schema' | 'schemaNone'; value: string } | undefined;
  companion: boolean;
}

function isExported(statement: ts.Statement): boolean {
  return (
    ts.canHaveModifiers(statement) &&
    (ts.getModifiers(statement) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function readTag(statement: ts.Statement): Model['tag'] {
  for (const tag of ts.getJSDocTags(statement)) {
    const kind = tag.tagName.text;
    if (kind === 'schema' || kind === 'schemaNone') {
      const value = (ts.getTextOfJSDocComment(tag.comment) ?? '').trim();
      if (value) return { kind, value: kind === 'schema' ? (value.split(/\s+/)[0] ?? '') : value };
    }
  }
  return undefined;
}

function sourceFilesOf(program: ts.Program): ts.SourceFile[] {
  return program
    .getSourceFiles()
    .filter(
      (file) =>
        !file.isDeclarationFile &&
        !program.isSourceFileDefaultLibrary(file) &&
        !program.isSourceFileFromExternalLibrary(file),
    );
}

function collectModels(program: ts.Program): Model[] {
  const checker = program.getTypeChecker();
  const models: Model[] = [];
  for (const file of sourceFilesOf(program)) {
    const exportedConsts = new Set<string>();
    const found: Omit<Model, 'companion'>[] = [];
    for (const statement of file.statements) {
      if (!isExported(statement)) continue;
      let nameNode: ts.Identifier | undefined;
      if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
        nameNode = statement.name;
      } else if (ts.isVariableStatement(statement)) {
        const [declaration] = statement.declarationList.declarations;
        if (declaration && ts.isIdentifier(declaration.name)) {
          nameNode = declaration.name;
          exportedConsts.add(nameNode.text);
        }
      }
      if (!nameNode) continue;
      found.push({
        name: nameNode.text,
        statement,
        symbol: checker.getSymbolAtLocation(nameNode),
        tag: readTag(statement),
      });
    }
    for (const model of found) {
      const companion =
        ts.isTypeAliasDeclaration(model.statement) && exportedConsts.has(model.name);
      models.push({ ...model, companion });
    }
  }
  return models;
}

export function findUntaggedModels(program: ts.Program): string[] {
  return collectModels(program)
    .filter((model) => !model.companion && !model.tag)
    .map((model) => model.name);
}

// ---- OpenAPI side --------------------------------------------------------------------------

type OaKind =
  | { kind: 'ref'; name: string }
  | { kind: 'literals'; values: string[] }
  | { kind: 'primitive'; type: 'string' | 'number' | 'boolean' }
  | { kind: 'numberOrString' }
  | { kind: 'array'; items: unknown }
  | { kind: 'object'; schema: JsonObject }
  | { kind: 'unsupported'; text: string };

type OaShape = OaKind & { nullable: boolean };

const REF_PREFIX = '#/components/schemas/';

function primitiveOf(type: unknown): 'string' | 'number' | 'boolean' | undefined {
  if (type === 'string') return 'string';
  if (type === 'integer' || type === 'number') return 'number';
  if (type === 'boolean') return 'boolean';
  return undefined;
}

function isNullSchema(value: unknown): boolean {
  return isObject(value) && value['type'] === 'null';
}

function unwrapAlternatives(alternatives: unknown[]): OaShape {
  const rest = alternatives.filter((alt) => !isNullSchema(alt));
  const nullable = rest.length !== alternatives.length;
  if (rest.length === 1) {
    const inner = unwrapSchema(rest[0]);
    return { ...inner, nullable: nullable || inner.nullable };
  }
  const types = new Set(rest.map((alt) => (isObject(alt) ? primitiveOf(alt['type']) : undefined)));
  if (rest.length === 2 && types.size === 2 && types.has('number') && types.has('string')) {
    return { kind: 'numberOrString', nullable };
  }
  return { kind: 'unsupported', text: 'a union of alternatives', nullable };
}

function unwrapSchema(raw: unknown): OaShape {
  if (!isObject(raw)) return { kind: 'unsupported', text: 'a non-object schema', nullable: false };
  const ref = raw['$ref'];
  if (typeof ref === 'string') {
    return {
      kind: 'ref',
      name: ref.startsWith(REF_PREFIX) ? ref.slice(REF_PREFIX.length) : ref,
      nullable: false,
    };
  }
  const alternatives = raw['anyOf'] ?? raw['oneOf'] ?? raw['allOf'];
  if (Array.isArray(alternatives)) return unwrapAlternatives(alternatives);

  let type = raw['type'];
  let nullable = false;
  if (Array.isArray(type)) {
    const rest = type.filter((t) => t !== 'null');
    nullable = rest.length !== type.length;
    type = rest.length === 1 ? rest[0] : undefined;
  }
  const enumValues = raw['enum'];
  if (Array.isArray(enumValues)) {
    return { kind: 'literals', values: enumValues.map(String), nullable };
  }
  if ('const' in raw) return { kind: 'literals', values: [String(raw['const'])], nullable };
  const primitive = primitiveOf(type);
  if (primitive) return { kind: 'primitive', type: primitive, nullable };
  if (type === 'array') return { kind: 'array', items: raw['items'], nullable };
  if (type === 'object' || isObject(raw['properties'])) {
    return { kind: 'object', schema: raw, nullable };
  }
  return { kind: 'unsupported', text: 'an unrecognised schema', nullable };
}

// ---- TS side -------------------------------------------------------------------------------

type TsKind =
  | { kind: 'ref'; name: string }
  | { kind: 'literals'; values: string[] }
  | { kind: 'primitive'; type: 'string' | 'number' | 'boolean' }
  | { kind: 'stringOrNumber' }
  | { kind: 'array'; element: ts.Type; elementNode: ts.TypeNode | undefined }
  | { kind: 'object'; type: ts.Type }
  | { kind: 'unsupported'; text: string };

type TsShape = TsKind & { nullable: boolean };

type FindingKind = AllowKind | 'other';

interface Finding {
  property: string;
  kind: FindingKind;
  message: string;
}

class Comparer {
  readonly checker: ts.TypeChecker;
  readonly schemaBySymbol = new Map<ts.Symbol, string>();

  constructor(checker: ts.TypeChecker, models: readonly Model[]) {
    this.checker = checker;
    for (const model of models) {
      if (model.tag?.kind === 'schema' && model.symbol) {
        this.schemaBySymbol.set(model.symbol, model.tag.value);
      }
    }
  }

  private tagOf(symbol: ts.Symbol | undefined): string | undefined {
    if (!symbol) return undefined;
    const resolved =
      symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol;
    return this.schemaBySymbol.get(resolved);
  }

  private refFromNode(node: ts.TypeNode | undefined): string | undefined {
    if (!node) return undefined;
    if (ts.isParenthesizedTypeNode(node)) return this.refFromNode(node.type);
    if (ts.isUnionTypeNode(node)) {
      const rest = node.types.filter(
        (t) =>
          t.kind !== ts.SyntaxKind.UndefinedKeyword &&
          !(ts.isLiteralTypeNode(t) && t.literal.kind === ts.SyntaxKind.NullKeyword),
      );
      return rest.length === 1 ? this.refFromNode(rest[0]) : undefined;
    }
    if (ts.isTypeReferenceNode(node)) {
      return this.tagOf(this.checker.getSymbolAtLocation(node.typeName));
    }
    return undefined;
  }

  classify(type: ts.Type, node: ts.TypeNode | undefined): TsShape {
    const members = type.isUnion() ? type.types : [type];
    const nullable = members.some((t) => t.flags & ts.TypeFlags.Null);
    const cores = members.filter((t) => !(t.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)));

    const refName = this.refFromNode(node) ?? this.tagOf(type.aliasSymbol ?? type.getSymbol());
    if (refName) return { kind: 'ref', name: refName, nullable };

    const [first] = cores;
    if (!first) return { kind: 'unsupported', text: 'no value type', nullable };
    if (cores.every((t) => t.isStringLiteral() || t.isNumberLiteral())) {
      return {
        kind: 'literals',
        values: cores.map((t) => (t.isLiteral() ? String(t.value) : '')),
        nullable,
      };
    }
    if (cores.every((t) => t.flags & ts.TypeFlags.BooleanLiteral)) {
      return { kind: 'primitive', type: 'boolean', nullable };
    }
    if (cores.length === 1) {
      if (first.flags & ts.TypeFlags.String) return { kind: 'primitive', type: 'string', nullable };
      if (first.flags & ts.TypeFlags.Number) return { kind: 'primitive', type: 'number', nullable };
      if (this.checker.isArrayType(first)) {
        const element = this.checker.getIndexTypeOfType(first, ts.IndexKind.Number);
        if (element) {
          const elementNode = node && ts.isArrayTypeNode(node) ? node.elementType : undefined;
          return { kind: 'array', element, elementNode, nullable };
        }
      }
      if (first.flags & ts.TypeFlags.Object) return { kind: 'object', type: first, nullable };
    }
    if (
      cores.length === 2 &&
      cores.some((t) => t.flags & ts.TypeFlags.String) &&
      cores.some((t) => t.flags & ts.TypeFlags.Number)
    ) {
      return { kind: 'stringOrNumber', nullable };
    }
    return { kind: 'unsupported', text: this.checker.typeToString(type), nullable };
  }

  /** Compares one value position. `property` is the top-level property name. */
  compareShapes(oa: OaShape, tsShape: TsShape, property: string, label: string): Finding[] {
    const findings: Finding[] = [];
    const add = (kind: FindingKind, message: string) =>
      findings.push({ property, kind, message: `${label}: ${message}` });

    if (oa.nullable && !tsShape.nullable)
      add('nullability', 'nullable in OpenAPI, non-null in the model');
    if (!oa.nullable && tsShape.nullable)
      add('other', 'nullable in the model, non-null in OpenAPI');

    if (oa.kind === 'numberOrString') {
      if (tsShape.kind === 'stringOrNumber') return findings;
      if (tsShape.kind === 'primitive' && tsShape.type === 'string') {
        add('type', 'number|string in OpenAPI, string in the model');
      } else {
        add('other', `number|string in OpenAPI, ${describeTs(tsShape)} in the model`);
      }
      return findings;
    }
    if (oa.kind === 'ref') {
      if (tsShape.kind !== 'ref' || tsShape.name !== oa.name) {
        add('other', `OpenAPI references ${oa.name}, the model type is ${describeTs(tsShape)}`);
      }
      return findings;
    }
    if (tsShape.kind === 'ref') {
      add('other', `the model references ${tsShape.name}, OpenAPI has ${describeOa(oa)}`);
      return findings;
    }
    if (oa.kind === 'literals' && tsShape.kind === 'literals') {
      const missing = oa.values.filter((v) => !tsShape.values.includes(v));
      const extra = tsShape.values.filter((v) => !oa.values.includes(v));
      if (missing.length > 0)
        add('other', `value(s) ${missing.join(', ')} in OpenAPI but not in the model`);
      if (extra.length > 0)
        add('other', `value(s) ${extra.join(', ')} in the model but not in OpenAPI`);
      return findings;
    }
    if (oa.kind === 'primitive' && tsShape.kind === 'primitive') {
      if (oa.type !== tsShape.type)
        add('other', `${oa.type} in OpenAPI, ${tsShape.type} in the model`);
      return findings;
    }
    if (oa.kind === 'array' && tsShape.kind === 'array') {
      const items = unwrapSchema(oa.items);
      const element = this.classify(tsShape.element, tsShape.elementNode);
      findings.push(...this.compareShapes(items, element, property, `${label}[]`));
      return findings;
    }
    if (oa.kind === 'object' && tsShape.kind === 'object') return findings;
    add('other', `${describeOa(oa)} in OpenAPI, ${describeTs(tsShape)} in the model`);
    return findings;
  }

  compareObject(oaSchema: JsonObject, type: ts.Type): Finding[] {
    const findings: Finding[] = [];
    const properties = isObject(oaSchema['properties']) ? oaSchema['properties'] : {};
    const required = Array.isArray(oaSchema['required']) ? oaSchema['required'] : [];
    const tsProps = new Map(this.checker.getPropertiesOfType(type).map((p) => [p.name, p]));

    for (const [name, raw] of Object.entries(properties)) {
      const prop = tsProps.get(name);
      if (!prop) {
        findings.push({
          property: name,
          kind: 'other',
          message: `${name}: in OpenAPI but missing in the model`,
        });
        continue;
      }
      const optional = Boolean(prop.flags & ts.SymbolFlags.Optional);
      const isRequired = required.includes(name);
      if (isRequired && optional) {
        findings.push({
          property: name,
          kind: 'other',
          message: `${name}: required in OpenAPI, optional in the model`,
        });
      }
      if (!isRequired && !optional) {
        findings.push({
          property: name,
          kind: 'other',
          message: `${name}: optional in OpenAPI, required in the model`,
        });
      }
      const declaration = prop.valueDeclaration;
      const node =
        declaration && ts.isPropertySignature(declaration) ? declaration.type : undefined;
      const tsShape = this.classify(this.checker.getTypeOfSymbol(prop), node);
      findings.push(...this.compareShapes(unwrapSchema(raw), tsShape, name, name));
    }
    for (const name of tsProps.keys()) {
      if (!(name in properties)) {
        findings.push({
          property: name,
          kind: 'other',
          message: `${name}: in the model but missing in OpenAPI`,
        });
      }
    }
    return findings;
  }

  /** Compares one tagged declaration with its schema. */
  compareModel(model: Model, schema: unknown): Finding[] {
    const symbol = model.symbol;
    if (!symbol) return [];
    const statement = model.statement;
    let tsShape: TsShape;
    if (ts.isVariableStatement(statement)) {
      const values = this.checker
        .getPropertiesOfType(this.checker.getTypeOfSymbol(symbol))
        .map((p) => this.checker.getTypeOfSymbol(p))
        .map((t) => (t.isStringLiteral() || t.isNumberLiteral() ? String(t.value) : ''));
      tsShape = { kind: 'literals', values, nullable: false };
    } else {
      const declared = this.checker.getDeclaredTypeOfSymbol(symbol);
      tsShape =
        declared.flags & ts.TypeFlags.Object
          ? { kind: 'object', type: declared, nullable: false }
          : this.classify(declared, undefined);
    }
    const oa = unwrapSchema(schema);
    if (oa.kind === 'object' && tsShape.kind === 'object') {
      return this.compareObject(oa.schema, tsShape.type);
    }
    return this.compareShapes(oa, tsShape, '(self)', '(self)');
  }
}

function describeTs(shape: TsShape): string {
  switch (shape.kind) {
    case 'ref':
      return `${shape.name} (tagged model)`;
    case 'literals':
      return `literals ${shape.values.join('|')}`;
    case 'primitive':
      return shape.type;
    case 'stringOrNumber':
      return 'string|number';
    case 'array':
      return 'an array';
    case 'object':
      return 'an object';
    case 'unsupported':
      return shape.text;
  }
}

function describeOa(shape: OaShape): string {
  switch (shape.kind) {
    case 'ref':
      return `$ref ${shape.name}`;
    case 'literals':
      return `literals ${shape.values.join('|')}`;
    case 'primitive':
      return shape.type;
    case 'numberOrString':
      return 'number|string';
    case 'array':
      return 'an array';
    case 'object':
      return 'an inline object';
    case 'unsupported':
      return shape.text;
  }
}

// ---- Entry point ---------------------------------------------------------------------------

function applyAllowList(
  schema: string,
  findings: Finding[],
  allowList: readonly AllowEntry[],
  used: Set<AllowEntry>,
): Finding[] {
  return findings.filter((finding) => {
    const entry = allowList.find(
      (e) => e.schema === schema && e.property === finding.property && e.kind === finding.kind,
    );
    if (entry) used.add(entry);
    return !entry;
  });
}

export function compare(
  program: ts.Program,
  openapi: OpenApiDocument,
  options: CompareOptions = {},
): Drift[] {
  const allowList = options.allowList ?? [];
  const ignored = new Set(options.ignoredSchemas ?? []);
  const schemas = openapi.components.schemas;
  const models = collectModels(program);
  const comparer = new Comparer(program.getTypeChecker(), models);
  const drifts: Drift[] = [];
  const usedAllowEntries = new Set<AllowEntry>();
  const taggedSchemas = new Set<string>();
  const claimedNone = new Set<string>();

  for (const model of models) {
    if (model.companion) continue;
    if (!model.tag) {
      drifts.push({
        schema: model.name,
        message: 'exported model has neither @schema nor @schemaNone',
      });
    } else if (model.tag.kind === 'schemaNone') {
      if (model.name in schemas) {
        claimedNone.add(model.name);
        drifts.push({
          schema: model.name,
          message: `tagged @schemaNone, but components.schemas contains ${model.name}`,
        });
      }
    } else {
      const name = model.tag.value;
      taggedSchemas.add(name);
      if (!(name in schemas)) {
        drifts.push({
          schema: name,
          message: `@schema tag on ${model.name} names a schema that is not in OpenAPI`,
        });
        continue;
      }
      const findings = applyAllowList(
        name,
        comparer.compareModel(model, schemas[name]),
        allowList,
        usedAllowEntries,
      );
      drifts.push(...findings.map((f) => ({ schema: name, message: f.message })));
    }
  }

  for (const name of Object.keys(schemas)) {
    if (!taggedSchemas.has(name) && !ignored.has(name) && !claimedNone.has(name)) {
      drifts.push({ schema: name, message: 'OpenAPI schema has no model tagged @schema ' + name });
    }
  }

  for (const entry of allowList) {
    if (!usedAllowEntries.has(entry)) {
      drifts.push({
        schema: entry.schema,
        message: `stale allow-list entry ${entry.schema}.${entry.property} (${entry.kind}): the deviation no longer exists`,
      });
    }
  }
  return drifts;
}
