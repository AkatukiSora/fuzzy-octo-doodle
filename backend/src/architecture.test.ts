import assert from "node:assert/strict";
import { isBuiltin } from "node:module";
import { isAbsolute, relative, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sourceDirectory = fileURLToPath(new URL("./", import.meta.url));
const layerDependencies = {
  domain: ["domain"],
  application: ["application", "domain"],
  infrastructure: ["infrastructure", "application", "domain"],
  presentation: ["presentation", "application", "domain"],
  composition: ["composition", "presentation", "infrastructure", "application", "domain"],
  entrypoint: ["entrypoint", "composition", "presentation", "infrastructure", "application", "domain"],
} satisfies Record<string, string[]>;

function layerOf(sourcePath: string): keyof typeof layerDependencies {
  if (!sourcePath.includes("/")) return "entrypoint";
  const [layer] = sourcePath.split("/");
  switch (layer) {
    case "domain":
    case "application":
    case "infrastructure":
    case "presentation":
    case "composition":
      return layer;
    default:
      assert.fail(`Unknown backend layer in ${sourcePath}`);
  }
}

function moduleReference(node: ts.Node): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isExternalModuleReference(node)) return node.expression;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
  if (ts.isCallExpression(node)) {
    const callee = node.expression;
    if (callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require")) {
      return node.arguments[0] ?? node;
    }
  }
  return undefined;
}

function allowsExistingInternalDependency(from: string, to: string, node: ts.Node): boolean {
  if (from === "domain/type-guarantees.ts" && to === "application/ports/object-storage.port.ts") {
    return ts.isImportDeclaration(node) && node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
  }
  // The local storage controller checks the concrete mock adapter and serves its bytes.
  return from === "presentation/http/evidence/mock-storage.controller.ts" &&
    (to === "infrastructure/storage/mock-object-storage.ts" || to === "infrastructure/storage/object-storage.ts");
}

function allowsExternalDependency(layer: string, sourcePath: string, specifier: string): boolean {
  if (layer === "domain") return isBuiltin(specifier);
  if (layer !== "application" || isBuiltin(specifier)) return true;
  if (sourcePath === "application/shared/request-hash.ts") return specifier === "json-canonicalize";
  // NestJS decorators provide DI for the existing use-case classes and event publisher.
  return specifier === "@nestjs/common" &&
    (sourcePath.startsWith("application/usecases/") || sourcePath === "application/shared/task-event-publisher.ts");
}

test("backend imports follow the onion dependency direction", () => {
  const configPath = resolve(sourceDirectory, "../tsconfig.json");
  const diagnosticMessage = (diagnostic: ts.Diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
  const config = ts.getParsedCommandLineOfConfigFile(configPath, {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => assert.fail(diagnosticMessage(diagnostic)),
  });
  assert.ok(config);
  assert.deepEqual(config.errors.map(diagnosticMessage), []);
  const { fileNames, options } = config;

  const moduleCache = ts.createModuleResolutionCache(sourceDirectory, (fileName) =>
    ts.sys.useCaseSensitiveFileNames ? fileName : fileName.toLowerCase(), options);
  const violations: string[] = [];
  for (const filePath of fileNames) {
    const from = relative(sourceDirectory, filePath).split(sep).join("/");
    if (from.endsWith(".test.ts")) continue;
    const fromLayer = layerOf(from);
    const contents = ts.sys.readFile(filePath);
    assert.ok(contents !== undefined, `Cannot read ${filePath}`);
    const source = ts.createSourceFile(filePath, contents, ts.ScriptTarget.Latest, true);

    function visit(node: ts.Node): void {
      const reference = moduleReference(node);
      if (reference !== undefined) {
        const { line, character } = source.getLineAndCharacterOfPosition(reference.getStart(source));
        const location = `${from}:${String(line + 1)}:${String(character + 1)}`;
        if (!ts.isStringLiteralLike(reference)) {
          violations.push(`${location} module references must use a string literal`);
        } else {
          const specifier = reference.text;
          const resolved = ts.resolveModuleName(specifier, filePath, options, ts.sys, moduleCache).resolvedModule;
          const target = resolved && relative(sourceDirectory, resolved.resolvedFileName);
          if (target && target !== ".." && !target.startsWith(`..${sep}`) && !isAbsolute(target)) {
            const to = target.split(sep).join("/");
            if (to.endsWith(".test.ts") ||
                (!layerDependencies[fromLayer].includes(layerOf(to)) && !allowsExistingInternalDependency(from, to, node))) {
              violations.push(`${location} ${fromLayer} cannot import ${to}`);
            }
          } else if (specifier.startsWith(".") || specifier.startsWith("#") || isAbsolute(specifier) ||
                     resolved?.isExternalLibraryImport === false || !allowsExternalDependency(fromLayer, from, specifier)) {
            violations.push(`${location} ${fromLayer} cannot import ${specifier}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(source);
  }
  assert.equal(violations.length, 0, `Disallowed backend dependencies:\n${violations.join("\n")}`);
});
