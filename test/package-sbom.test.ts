import { expect, test } from "bun:test";
import { chmod, cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { resolveQualificationSource } from "../scripts/route-source-store.ts";
import { buildSbom, capsulePayloads, discoveryRelocatedImports, relocatedNativeImports, v1CatalogRelocatedImports, specialtyFiveRelocatedImports, comboExportRelocatedImports, scanImports, scanText, readBunLock } from "../scripts/verify-package.ts";

function dependencyMap(sbom: { dependencies: Array<{ ref: string; dependsOn: string[] }> }) {
  return new Map(sbom.dependencies.map(edge => [edge.ref, edge.dependsOn]));
}

test("SBOM preserves current Bun nested selections and resolves every edge", async () => {
  const root = resolve(import.meta.dir, "..");
  const manifest = await Bun.file(join(root, "package.json")).json();
  const sbom = buildSbom(manifest, await readBunLock(manifest, root));
  expect(sbom.bomFormat).toBe("CycloneDX");
  expect(sbom.specVersion).toBe("1.5");
  expect(sbom.version).toBe(1);
  expect(sbom.serialNumber).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  const edges = dependencyMap(sbom);
  expect(edges.get("pkg:npm/onnxruntime-node@1.30.0")).toContain("pkg:npm/onnxruntime-common@1.30.0");
  expect(edges.get("pkg:npm/%40opentelemetry/exporter-metrics-otlp-http@0.220.0")).toContain("pkg:npm/%40opentelemetry/resources@2.9.0");
  expect(edges.get("pkg:npm/%40opentelemetry/resources@2.11.0")).toContain("pkg:npm/%40opentelemetry/core@2.11.0");
  const refs = new Set([sbom.metadata.component.purl, ...sbom.components.map(component => component.purl)]);
  for (const edge of sbom.dependencies) {
    expect(refs.has(edge.ref)).toBe(true);
    expect(edge.dependsOn.every(reference => refs.has(reference))).toBe(true);
  }
});

test("SBOM resolver prefers a synthetic parent-specific nested lock key", () => {
  const integrity = `sha512-${Buffer.from("fixture-integrity").toString("base64")}`;
  const purl = (name: string, version: string) => `pkg:npm/${name}@${version}`;
  const lockfile = {
    path: "bun.lock" as const,
    sha256: "0".repeat(64),
    lockfileVersion: 2,
    packages: [
      { key: "parent", name: "parent", version: "1.0.0", resolution: "parent@1.0.0", integrity, dependencies: { child: "1.0.0" }, purl: purl("parent", "1.0.0") },
      { key: "child", name: "child", version: "2.0.0", resolution: "child@2.0.0", integrity, dependencies: {}, purl: purl("child", "2.0.0") },
      { key: "parent/child", name: "child", version: "1.0.0", resolution: "child@1.0.0", integrity, dependencies: {}, purl: purl("child", "1.0.0") },
    ],
  };
  const sbom = buildSbom({ name: "root", version: "1.0.0", packageManager: "bun@1.4.2", dependencies: { parent: "1.0.0" } }, lockfile);
  expect(dependencyMap(sbom).get(purl("parent", "1.0.0"))).toEqual([purl("child", "1.0.0")]);
});

test("package import scanning follows source syntax, not embedded programs or comments", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-import-scan-"));
  const file = "generator.ts";
  const issues: Parameters<typeof scanImports>[2] = [];
  try {
    await writeFile(join(root, "present.ts"), "export default 1;");
    await writeFile(join(root, file), [
      "const python = `",
      "source = \"import { control } from './fixture-control'\"",
      "other = \"require('./embedded')\"",
      "`;",
      "// import './comment';",
      "const text = \"import('./string')\";",
      "import './present';",
      "import value from './missing-static';",
      "export { value } from './missing-export';",
      "import equal = require('./missing-equals');",
      "type Missing = import('./missing-type').Missing;",
      "const dynamic = import('./missing-dynamic');",
      "const required = require('./missing-require');",
      "const nested = `${require('./missing-expression')}`;",
      "const wrapped = import((('./missing-wrapped' as string) satisfies string)!);",
      "const asserted = require(<string>'./missing-asserted');",
      "import '../outside';",
      "const escape = import('../wrapped-outside' as string);",
      "import 'external-package';",
    ].join("\n"));
    await scanImports(root, [file], issues);
    expect(issues).toEqual([
      ...["static", "export", "equals", "type", "dynamic", "require", "expression", "wrapped", "asserted"].map(name => ({
        kind: "import" as const, path: file, detail: `unresolved relative import: ./missing-${name}`,
      })),
      { kind: "import", path: file, detail: "relative import escapes package: ../outside" },
      { kind: "import", path: file, detail: "relative import escapes package: ../wrapped-outside" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("configured capsule payloads remain opaque without exempting client or unexpected files", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-capsule-"));
  const source = join(import.meta.dir, "..", "provenance");
  try {
    await cp(source, join(root, "provenance"), { recursive: true, filter: path => path === source || path === join(source, "upstreams.json") || path.startsWith(join(source, "derivations")) });
    const capsule = dirname(resolveQualificationSource(root).derivation!.record);
    const payload = `${capsule}/files/src/lib/db/core.ts`;
    const files = ["provenance/upstreams.json", `${capsule}/manifest.json`, `${capsule}/manifest.json.asc`, payload,
      `${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`, `${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`];
    await mkdir(join(root, "src"));
    await writeFile(join(root, "src/client.ts"), "import './missing-client';\n");
    files.push("src/client.ts");
    const opaque = await capsulePayloads(root, files);
    const issues: Parameters<typeof scanImports>[2] = [];
    const rawIssues: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, [payload], rawIssues);
    expect(rawIssues.some(issue => issue.detail.startsWith("unresolved relative import:"))).toBe(true);
    await scanImports(root, files, issues, opaque);
    expect(issues).toEqual([{ kind: "import", path: "src/client.ts", detail: "unresolved relative import: ./missing-client" }]);
    const textIssues: Parameters<typeof scanText>[2] = [];
    const hashes = await scanText(root, [payload], textIssues);
    expect(hashes[payload]).toMatch(/^[a-f0-9]{64}$/);
    const extra = `${capsule}/files/extra.ts`;
    await writeFile(join(root, extra), "import './missing-extra';\n", { mode: 0o755 });
    expect(await readdir(join(root, capsule, "files"))).toContain("extra.ts");
    await expect(capsulePayloads(root, [...files, extra])).rejects.toThrow("Unexpected or missing capsule file");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("settings native fixture is opaque only with its exact reviewed relocation and core", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-settings-capsule-"));
  const source = join(import.meta.dir, "..", "provenance");
  const fixture = "test/fixtures/settings-read-native/lifecycle.mjs";
  const patch = "test/fixtures/settings-read-native/owner.patch";
  try {
    await cp(source, join(root, "provenance"), { recursive: true, filter: path => path === source || path === join(source, "upstreams.json") || path.startsWith(join(source, "derivations")) });
    await mkdir(join(root, "test/fixtures/settings-read-native"), { recursive: true });
    await cp(join(import.meta.dir, "..", fixture), join(root, fixture));
    await cp(join(import.meta.dir, "..", patch), join(root, patch));
    const capsule = dirname(resolveQualificationSource(root).derivation!.record);
    const files = ["provenance/upstreams.json", `${capsule}/manifest.json`, `${capsule}/manifest.json.asc`, `${capsule}/files/src/lib/db/core.ts`, `${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`, `${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`, fixture, patch];
    const opaque = await capsulePayloads(root, files);
    expect(opaque.has(fixture)).toBe(true);
    const raw: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, [fixture], raw);
    expect(raw.some(issue => issue.detail === "unresolved relative import: ./core.ts")).toBe(true);
    const clean: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, [fixture], clean, opaque);
    expect(clean).toEqual([]);
    await writeFile(join(root, fixture), "import './missing';\n");
    await expect(capsulePayloads(root, files)).rejects.toThrow("Invalid settings native source fixture");
    await cp(join(import.meta.dir, "..", fixture), join(root, fixture));
    await writeFile(join(root, patch), "altered");
    await expect(capsulePayloads(root, files)).rejects.toThrow("Invalid settings native source fixture");
    await expect(capsulePayloads(root, files.filter(value => value !== patch))).rejects.toThrow("Incomplete settings native source fixture");
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const [label, directory] of [["management", "management-config-native"], ["stored usage", "stored-usage-direct-native"], ["usage models", "usage-models-native"], ["key template", "key-template-native"]] as const) test(`${label} native relocation is bound to its exact fixture and owner`, async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-native-capsule-"));
  const source = join(import.meta.dir, "..", "provenance"), fixture = `test/fixtures/${directory}/lifecycle.mjs`, patch = `test/fixtures/${directory}/owner.patch`;
  try {
    await cp(source, join(root, "provenance"), { recursive: true, filter: path => path === source || path === join(source, "upstreams.json") || path.startsWith(join(source, "derivations")) });
    await mkdir(join(root, "test/fixtures", directory), { recursive: true });
    await cp(join(import.meta.dir, "..", fixture), join(root, fixture)); await cp(join(import.meta.dir, "..", patch), join(root, patch));
    const capsule = dirname(resolveQualificationSource(root).derivation!.record);
    const files = ["provenance/upstreams.json", `${capsule}/manifest.json`, `${capsule}/manifest.json.asc`, `${capsule}/files/src/lib/db/core.ts`, `${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`, `${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`, fixture, patch];
    expect((await capsulePayloads(root, files)).has(fixture)).toBe(true);
    await writeFile(join(root, fixture), "import './missing';\n");
    await expect(capsulePayloads(root, files)).rejects.toThrow(`Invalid ${label} native source fixture`);
    await cp(join(import.meta.dir, "..", fixture), join(root, fixture));
    await writeFile(join(root, patch), "altered");
    await expect(capsulePayloads(root, files)).rejects.toThrow(`Invalid ${label} native source fixture`);
    await expect(capsulePayloads(root, files.filter(value => value !== patch))).rejects.toThrow(`Incomplete ${label} native source fixture`);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("package secret scanning recognizes declared public identifiers without exempting other values", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-public-identifiers-"));
  const file = "identifiers.ts";
  const issues: Parameters<typeof scanText>[2] = [];
  const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
  try {
    const source = [
      'const qualificationFixtureIdentifiers = new Set(["probe-model-2-fixture-text-embedding"]);',
      'const publicSchemaPropertyNames = new Set(["slaMaxCostPer1MTokens"]);',
    ].join("\n");
    await writeFile(join(root, file), source);
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);
    await writeFile(join(root, file), `${source}\nconst publicSchemaPropertyNames = new Set(["${opaque}"]);`);
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package secret scanning accepts only explicitly synthetic cookie pairs", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-cookie-scan-"));
  const file = "headers.ts";
  const issues: Parameters<typeof scanText>[2] = [];
  const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
  try {
    await writeFile(join(root, file), 'headers.cookie = "auth_token=fixture-session";');
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);

    await writeFile(join(root, file), 'headers.cookie = "auth_token=fixture-session; other=example-value";');
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);

    for (const value of [
      `auth_token=${opaque}`,
      `auth_token=fixture-session; other=${opaque}`,
      `auth_token=${opaque}; other=fixture-session`,
      "fixture-session; other=real-session",
      "auth_token=fixture-session; invalid",
    ]) {
      issues.length = 0;
      await writeFile(join(root, file), `headers.cookie = ${JSON.stringify(value)};`);
      await scanText(root, [file], issues);
      expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like literal" });
    }
    for (const literal of [
      String.raw`'auth_token=fixture-session\'; other=real-session'`,
      String.raw`"auth_token=fixture-session\"; other=real-session"`,
      String.raw`'auth_token=fixture-session\x3b other=real-session'`,
      String.raw`"auth_token=fixture-session\u003b other=real-session"`,
    ]) {
      issues.length = 0;
      await writeFile(join(root, file), ["headers.", "cookie", " = ", literal, ";"].join(""));
      await scanText(root, [file], issues);
      expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like literal" });
    }
    for (const quote of ["'", '"']) {
      for (const newline of ["\n", "\r\n", "\u2028", "\u2029"]) {
        issues.length = 0;
        const literal = [quote, "auth_token=fixture-session", "\\", newline, "; other=real-session", quote].join("");
        await writeFile(join(root, file), ["headers.", "cookie", " = ", literal, ";"].join(""));
        await scanText(root, [file], issues);
        expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like literal" });
      }
    }

    issues.length = 0;
    await writeFile(join(root, file), `headers.authorization = ${JSON.stringify(`Bearer ${opaque}`)};`);
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like bearer literal" });

    issues.length = 0;
    await writeFile(join(root, file), `headers.secret = ${JSON.stringify("auth_token=fixture-session")};`);
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package secret scanning distinguishes provenance names from secret-bearing JSON keys and values", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-scan-"));
  const file = "catalog.json";
  const issues: Parameters<typeof scanText>[2] = [];
  const fixtureOpaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
  try {
    await writeFile(join(root, file), JSON.stringify({ provenance: { sourceResponseSha256: "f".repeat(64) } }));
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);

    await writeFile(join(root, file), JSON.stringify({
      provenance: { sourceResponseSha256: "f".repeat(64) },
      credentialValue: fixtureOpaque,
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });

    issues.length = 0;
    await writeFile(join(root, file), JSON.stringify({ [fixtureOpaque]: "metadata" }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package scanning recognizes immutable field references without exempting opaque source values", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-field-scan-"));
  const issues: Parameters<typeof scanText>[2] = [];
  const fields = ["frameworkContextSha256", "operationSemanticsSha256", "responseProjectionSha256"];
  const source = [
    `const HASH_FIELDS = ${JSON.stringify(fields)} as const;`,
    `type Selected = Pick<Binding, ${fields.map(value => JSON.stringify(value)).join(" | ")}>;`,
    `assertKeys(binding, "binding", ${JSON.stringify(fields)});`,
  ].join("\n");
  const schemaFile = "contracts/operations.schema.json";
  try {
    await mkdir(join(root, "contracts"));
    await writeFile(join(root, "binding.ts"), source);
    await writeFile(join(root, schemaFile), JSON.stringify({
      definitions: { binding: { properties: Object.fromEntries(fields.map(field => [field, { type: "string" }])), required: fields } },
    }));
    await scanText(root, ["binding.ts", schemaFile], issues);
    expect(issues).toEqual([]);

    const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    await writeFile(join(root, "binding.ts"), `${source}\nconst SESSION_VALUE = ${JSON.stringify(opaque)};`);
    await scanText(root, ["binding.ts"], issues);
    expect(issues).toContainEqual({ kind: "secret", path: "binding.ts", detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package scanning measures decoded source literals and still rejects escaped secrets", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-escape-scan-"));
  const file = "binding.ts";
  const issues: Parameters<typeof scanText>[2] = [];
  try {
    await writeFile(join(root, file), String.raw`const delimiter = "\0pinned-framework-pipeline";`);
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);
    const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    await writeFile(join(root, file), `const value = "${[...opaque].map(c => `\\x${c.charCodeAt(0).toString(16)}`).join("")}";`);
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("package scanning recognizes Python digests and schema references without hiding credentials", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-python-scan-"));
  const issues: Parameters<typeof scanText>[2] = [];
  const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
  const python = [
    `SOURCE_SHA = ${JSON.stringify("a".repeat(64))}`,
    `PACKAGE_SRI = ${JSON.stringify(["lq82LqVjSXAx9gNUcibCdfQdtrelh86FxQqlhpOdiV4S", "ZQAP8HHUxWhnfbjx2fqz+jzglwBvjmlEs7xFyONBZw=="].join(""))}`,
    `metadata = {"compilerTemplateSha256": SOURCE_SHA}`,
    `metadata["baselineBinarySha256"] = SOURCE_SHA`,
    `metadata[f"{variant}BinarySha256"] = SOURCE_SHA`,
    `value = metadata.get("packageArchiveSha256")`,
    `environment = {"OMP_SMOKE_PACKAGE_SHA256": SOURCE_SHA}`,
    `value = f"file\\0{key}\\0{digest(path)}\\0"`,
  ].join("\n");
  const typescript = `const value = metadata["packageArchiveSha256"];\nconst present = "packageArchiveSha256" in metadata;`;
  try {
    await writeFile(join(root, "metadata.py"), python);
    await writeFile(join(root, "binding.ts"), typescript);
    await scanText(root, ["metadata.py", "binding.ts"], issues);
    expect(issues).toEqual([]);

    for (const [file, source] of [
      ["metadata.py", `${python}\nSOURCE_SHA = ${JSON.stringify(opaque)}`],
      ["metadata.py", `${python}\nPACKAGE_SRI = ${JSON.stringify(opaque)}`],
      ["metadata.py", `${python}\nmetadata["packageArchiveSha256"] = ${JSON.stringify(opaque)}`],
      ["metadata.py", `${python}\nmetadata = {"packageArchiveSha256": ${JSON.stringify(opaque)}}`],
      ["metadata.py", `${python}\nvalue = f"${opaque}{suffix}"`],
      ["binding.ts", `${typescript}\nconst value = ${JSON.stringify(opaque)};`],
      ["binding.ts", `${typescript}\nmetadata["packageArchiveSha256"] = ${JSON.stringify(opaque)};`],
      ["binding.ts", `${typescript}\nconst present = ${JSON.stringify(opaque)} in metadata;`],
    ]) {
      issues.length = 0;
      await writeFile(join(root, file!), source!);
      await scanText(root, [file!], issues);
      expect(issues).toContainEqual({ kind: "secret", path: file!, detail: "high-entropy secret-like literal" });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package scanning preserves public model examples and authorization prose but rejects embedded bearer credentials", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-openapi-scan-"));
  const issues: Parameters<typeof scanText>[2] = [];
  const file = "provenance/route-sources.json";
  const description = "Two bearer families are accepted. Bearer credentials are accepted here; a Bearer credential or dashboard session is required. A Bearer credential and an exact JSON model field. Specialty route.";
  try {
    await mkdir(join(root, "provenance"));
    const document = {
      openApi: {
        components: { securitySchemes: { BearerAuth: { description } } },
        schema: { properties: { model: { type: "string", example: "claude-sonnet-4-5-20250514" } } },
      },
    };
    await writeFile(join(root, file), JSON.stringify(document));
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);

    const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    document.openApi.components.securitySchemes.BearerAuth.description = `${description} Request example: Bearer ${opaque}`;
    await writeFile(join(root, file), JSON.stringify(document));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like bearer literal" });

    issues.length = 0;
    await writeFile(join(root, file), JSON.stringify({
      openApi: { schema: { properties: { apiKey: { example: opaque } } } },
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("imported key schema pattern is public and an opaque value in its place is reported", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-key-pattern-"));
  const file = "contracts/operations.json";
  const issues: Parameters<typeof scanText>[2] = [];
  try {
    await mkdir(join(root, "contracts"));
    const schema = { schema: { properties: { key: { pattern: /^sk-[A-Za-z0-9_-]+$(?![\s\S])/.source } } } };
    await writeFile(join(root, file), JSON.stringify(schema));
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);
    schema.schema.properties.key.pattern = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    await writeFile(join(root, file), JSON.stringify(schema));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("qualification scanning accepts reviewed fixture identifiers but rejects opaque values in the same field", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-qualification-scan-"));
  const directory = join(root, "provenance", "qualification");
  const file = `provenance/qualification/${"a".repeat(64)}.json`;
  const issues: Parameters<typeof scanText>[2] = [];
  const probeModelId = "probe-model-2-fixture-text-embedding";
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(join(root, file), JSON.stringify({
      observation: {
        before: { combos: { models: [{ id: "created-model-1-fixture-new" }] } },
        result: { body: { results: [{ executionKey: probeModelId, stepId: probeModelId }], staleComboRefs: [{ stepId: probeModelId }] } },
      },
    }));
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);

    const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    await writeFile(join(root, file), JSON.stringify({
      observation: {
        result: { body: { combos: { models: [{ id: opaque }] } } },
      },
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });

    issues.length = 0;
    await writeFile(join(root, file), JSON.stringify({ observation: { result: { body: { staleComboRefs: [{ stepId: probeModelId, neighbor: opaque }] } } } }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
    issues.length = 0;
    await writeFile(join(root, file), JSON.stringify({ observation: { result: { body: { staleComboRefs: [{ stepId: opaque }] } } } }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });

    issues.length = 0;
    const unreviewedModelId = ["unreviewed", "model", "1", "fixture", "candidate"].join("-");
    await writeFile(join(root, file), JSON.stringify({
      observation: { result: { body: { combos: { models: [{ id: unreviewedModelId }] } } } },
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });

    issues.length = 0;
    await writeFile(join(root, file), JSON.stringify({
      observation: { result: { body: { combos: { models: [{ id: `Bearer ${opaque}` }] } } } },
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "credential-like bearer literal" });

    issues.length = 0;
    const apiKeyLike = `sk_test_${opaque}`;
    await writeFile(join(root, file), JSON.stringify({
      observation: { result: { body: { combos: { models: [{ id: apiKeyLike }] } } } },
    }));
    await scanText(root, [file], issues);
    expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package scanning recognizes the reviewed cost metadata schema key without exempting its values", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-schema-metadata-scan-"));
  const issues: Parameters<typeof scanText>[2] = [];
  const publicSchema = {
    schema: { properties: { config: { properties: { slaMaxCostPer1MTokens: { type: "number" } } } } },
  };
  try {
    await mkdir(join(root, "contracts"));
    for (const file of ["contracts/operations.json", "contracts/release-eligibility.json"]) {
      await writeFile(join(root, file), JSON.stringify(publicSchema));
      await scanText(root, [file], issues);
      expect(issues).toEqual([]);

      const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
      await writeFile(join(root, file), JSON.stringify({
        schema: {
          properties: {
            config: { properties: { slaMaxCostPer1MTokens: { type: "string", example: opaque } } },
            credentials: { properties: { accessToken: { example: opaque } } },
          },
        },
      }));
      await scanText(root, [file], issues);
      expect(issues).toContainEqual({ kind: "secret", path: file, detail: "high-entropy secret-like literal" });
      expect(issues.filter(issue => issue.kind === "secret")).toHaveLength(2);
      issues.length = 0;
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Markdown schema field names do not exempt actual opaque values", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-doc-scan-"));
  const issues: Parameters<typeof scanText>[2] = [];
  try {
    await writeFile(join(root, "guide.md"), '```json\n{"packageArchiveSha256": "<SHA-256 of the package>"}\n```\n');
    await scanText(root, ["guide.md"], issues);
    expect(issues).toEqual([]);
    const opaque = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
    await writeFile(join(root, "guide.md"), `\`\`\`json\n{"packageArchiveSha256": "${opaque}"}\n\`\`\`\n`);
    await scanText(root, ["guide.md"], issues);
    expect(issues).toContainEqual({ kind: "secret", path: "guide.md", detail: "high-entropy secret-like literal" });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pricing identifiers are recognized only from the exact pinned schema and only in identifier positions", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-pricing-identifiers-"));
  const fixture = "test/fixtures/pinned-pricing-schema.json", contract = "contracts/operations.json";
  const outcome = `provenance/qualification/${"a".repeat(64)}.json`;
  const model = "claude-sonnet-4-5-20250929";
  const unknown = ["Qm7vN2pR8t", "L4wX9cD6fH", "3kJ5sV1zA0"].join("");
  try {
    for (const name of [fixture, contract, outcome]) await mkdir(dirname(join(root, name)), { recursive: true });
    await cp(resolve(import.meta.dir, "../", fixture), join(root, fixture));
    const schema = { schema: { type: "object", properties: { cc: { type: "object", properties: { [model]: { type: "number" } }, required: [model] } } } };
    const binding = { handlerSha256: "0ce486298f0c87fdf97a4da9bae417ea3bdd1c68bc7227b6f8b591e8f8055743", handlerGitBlobSha: "7ca2d2b70f8ed0409eab8ff59456f306cba41118" };
    const observation = { operationId: "GET /api/pricing/defaults", binding, observation: { result: { body: { cc: { [model]: { input: 1 } } } } } };
    await writeFile(join(root, contract), JSON.stringify(schema));
    await writeFile(join(root, outcome), JSON.stringify(observation));
    let issues: Parameters<typeof scanText>[2] = [];
    await scanText(root, [fixture, contract, outcome], issues);
    expect(issues).toEqual([]);
    await writeFile(join(root, contract), JSON.stringify({ ...schema, token: unknown, other: model }));
    issues = [];
    await scanText(root, [fixture, contract], issues);
    expect(issues.filter(issue => issue.kind === "secret" && issue.path === contract).length).toBeGreaterThanOrEqual(2);
    await writeFile(join(root, contract), JSON.stringify({ schema: { properties: { unreviewed: { properties: { [model]: { type: "number" } } } } } }));
    issues = [];
    await scanText(root, [fixture, contract], issues);
    expect(issues.some(issue => issue.kind === "secret" && issue.path === contract)).toBe(true);
    await writeFile(join(root, outcome), JSON.stringify({ ...observation, binding: { ...binding, handlerSha256: "0".repeat(64) } }));
    issues = [];
    await scanText(root, [fixture, outcome], issues);
    expect(issues.some(issue => issue.kind === "secret" && issue.path === outcome)).toBe(true);
    await writeFile(join(root, outcome), JSON.stringify({ ...observation, observation: { result: { body: { cc: { [unknown]: { input: 1 } } } } } }));
    issues = [];
    await scanText(root, [fixture, outcome], issues);
    expect(issues.some(issue => issue.kind === "secret" && issue.path === outcome)).toBe(true);
    const original = await import("node:fs/promises").then(fs => fs.readFile(join(root, fixture), "utf8"));
    await writeFile(join(root, fixture), original.replace('"type":"object"', '"type":"object","extra":true'));
    await writeFile(join(root, contract), JSON.stringify(schema));
    issues = [];
    await scanText(root, [fixture, contract], issues);
    expect(issues.some(issue => issue.kind === "secret" && issue.path === contract)).toBe(true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("preflight regex exemption requires the exact reviewed Python source", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-package-preflight-regex-"));
  const file = "scripts/ingress_cohort_preflight.py";
  try {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await cp(resolve(import.meta.dir, "../", file), join(root, file));
    let issues: Parameters<typeof scanText>[2] = [];
    await scanText(root, [file], issues);
    expect(issues).toEqual([]);
    const original = await import("node:fs/promises").then(fs => fs.readFile(join(root, file), "utf8"));
    await writeFile(join(root, file), `${original}\n# fixture change\n`);
    issues = [];
    await scanText(root, [file], issues);
    expect(issues.some(issue => issue.kind === "secret" && issue.path === file)).toBe(true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("only the exact official image provenance bytes are trusted as public metadata", async () => {
  const root=await mkdtemp(join(tmpdir(),"crux-image-provenance-"));
  const name="test/fixtures/official-image/registry/provenance.json";
  try {
    await mkdir(dirname(join(root,name)),{recursive:true});
    await cp(join(import.meta.dir,"..",name),join(root,name));
    const issues: Parameters<typeof scanText>[2]=[];
    await scanText(root,[name],issues);
    expect(issues).toEqual([]);
    await writeFile(join(root,name),'{"token":"fixture-but-mutated"}');
    await expect(scanText(root,[name],[])).rejects.toThrow("Invalid exact public fixture");
  } finally {await rm(root,{recursive:true,force:true});}
});

test("usage models fault fixture requires both exact producer layers", async () => {
 const root=await mkdtemp(join(tmpdir(),"crux-usage-fault-capsule-"));
 const source=join(import.meta.dir,"..","provenance");
 const members=["test/fixtures/usage-models-native/lifecycle.mjs","test/fixtures/usage-models-native/owner.patch","test/fixtures/usage-models-failure/failure.mjs","test/fixtures/usage-models-failure/owner.patch"];
 try {
  await cp(source,join(root,"provenance"),{recursive:true,filter:path=>path===source||path===join(source,"upstreams.json")||path.startsWith(join(source,"derivations"))});
  for(const name of members){await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,"..",name),join(root,name));}
  const capsule=dirname(resolveQualificationSource(root).derivation!.record);
  const files=["provenance/upstreams.json",`${capsule}/manifest.json`,`${capsule}/manifest.json.asc`,`${capsule}/files/src/lib/db/core.ts`,`${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`,`${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`,...members];
  expect((await capsulePayloads(root,files)).has(members[2]!)).toBe(true);
  await writeFile(join(root,members[2]!),"altered");
  await expect(capsulePayloads(root,files)).rejects.toThrow("Invalid usage models failure fixture");
  await cp(join(import.meta.dir,"..",members[2]!),join(root,members[2]!));
  await expect(capsulePayloads(root,files.filter(name=>name!==members[3]))).rejects.toThrow("Incomplete usage models failure fixture");
 } finally {await rm(root,{recursive:true,force:true});}
});


test("exact image driver and fault patch exceptions reject changed bytes", async () => {
 const root=await mkdtemp(join(tmpdir(),"crux-image-exact-"));
 const files=["test/fixtures/official-image/usage-models.mjs","test/fixtures/usage-models-failure/owner.patch"];
 try {for(const name of files){await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,"..",name),join(root,name));await chmod(join(root,name),0o600);const issues: Parameters<typeof scanText>[2]=[];await scanText(root,[name],issues);expect(issues).toEqual([]);await writeFile(join(root,name),"changed");await expect(scanText(root,[name],[])).rejects.toThrow("Invalid exact public fixture");}}
 finally {await rm(root,{recursive:true,force:true});}
});

test('key template hosted relocation requires the exact complete fixture',async()=>{
 const root=await mkdtemp(join(tmpdir(),'key-template-relocation-')),source=join(import.meta.dir,'..','provenance');
 try {await cp(source,join(root,'provenance'),{recursive:true,filter:p=>p===source||p===join(source,'upstreams.json')||p.startsWith(join(source,'derivations'))});
  const prefix='test/fixtures/key-template-hosted',paths=['pilot.mjs','owner.patch','excluded-services.ts.txt'].map(x=>`${prefix}/${x}`);await mkdir(join(root,prefix),{recursive:true});for(const p of paths)await cp(join(import.meta.dir,'..',p),join(root,p));
  const capsule=dirname(resolveQualificationSource(root).derivation!.record),files=['provenance/upstreams.json',`${capsule}/manifest.json`,`${capsule}/manifest.json.asc`,`${capsule}/files/src/lib/db/core.ts`,`${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`,`${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`,...paths];
  expect((await capsulePayloads(root,files)).has(paths[0]!)).toBe(true);await writeFile(join(root,paths[1]!),'altered');await expect(capsulePayloads(root,files)).rejects.toThrow('Invalid key template hosted fixture');await expect(capsulePayloads(root,files.filter(x=>x!==paths[1]))).rejects.toThrow('Incomplete key template hosted fixture');
 }finally{await rm(root,{recursive:true,force:true});}
});


test("relocated native imports require the exact reviewed fixtures and staging owners", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-relocated-imports-"));
  const source = join(import.meta.dir, "..");
  const fixtures = [
    "test/fixtures/gamification-native/read-lifecycle.mjs", "test/fixtures/gamification-native/read-failure.mjs",
    "test/fixtures/sqlite-read-native/lifecycle.mjs", "test/fixtures/sqlite-read-native/failure.mjs",
    "test/fixtures/settings-store-native/lifecycle.mjs", "test/fixtures/settings-store-native/failure.mjs",
  ];
  const owners = [
    "scripts/pinned-ingress.py", "test/fixtures/pinned-ingress/source-manifest.json", "provenance/route-sources.json",
    "provenance/derivations/omniroute-3.8.54-startup/manifest.json", "provenance/derivations/omniroute-3.8.54-startup/manifest.json.asc",
    "scripts/gamification-read-replay.ts", "scripts/sqlite-read-native-replay.ts", "scripts/settings-store-replay.ts", "scripts/settings-store-fault-replay.ts",
    "test/fixtures/gamification-native/read-owner.patch", "test/fixtures/gamification-native/read-failure-owner.patch",
    "test/fixtures/sqlite-read-native/owner.patch", "test/fixtures/sqlite-read-native/failure.patch",
    "src/admin/source-gamification-reads.ts", "src/admin/source-sqlite-settings-usage-reads.ts", "src/admin/source-settings-store-reads.ts",
  ];
  const files = [...fixtures, ...owners];
  const capsule = new Set(["provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts"]);
  try {
    for (const file of files) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await cp(join(source, file), join(root, file));
    }
    const packedFiles = files.filter(file => !owners.slice(0, 2).includes(file));
    const approved = await relocatedNativeImports(root, packedFiles, capsule, root);
    const issues: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, fixtures, issues, new Set(), approved);
    expect(issues).toEqual([]);
    const missing: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, fixtures, missing);
    expect(missing).toHaveLength(24);
    await expect(relocatedNativeImports(root, files, new Set())).rejects.toThrow("signed core payload");
    await expect(relocatedNativeImports(root, files.filter(file => file !== fixtures[0]), capsule)).rejects.toThrow("Incomplete relocated native fixture");
    await writeFile(join(root, fixtures[0]!), "import './unexpected';");
    await expect(relocatedNativeImports(root, files, capsule)).rejects.toThrow("Invalid relocated native fixture input");
    await cp(join(source, fixtures[0]!), join(root, fixtures[0]!));
    await writeFile(join(root, owners[0]!), "altered staging owner");
    await expect(relocatedNativeImports(root, files, capsule)).rejects.toThrow("Invalid relocated native fixture input");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("reviewed public and synthetic matches do not suppress scanning changed files", async () => {
  const root = await mkdtemp(join(tmpdir(), "crux-reviewed-literals-"));
  const files = [
    "scripts/key-template-evidence.ts", "scripts/gamification-read-evidence.ts", "scripts/official-image-ingress.py", "scripts/stage-official-image.py",
    "test/fixtures/gamification-native/read-failure-owner.patch", "test/fixtures/gamification-native/read-owner.patch",
    "test/fixtures/sqlite-read-native/failure.patch", "test/fixtures/ingress-cohorts/sqlite-read-gamification/http-driver.mjs",
    "test/fixtures/ingress-cohorts/sqlite-read-projections/http-driver.mjs", "test/fixtures/ingress-cohorts/sqlite-read-settings-store/http-driver.mjs",
    "test/fixtures/official-image/key-templates.mjs",
  ];
  try {
    for (const file of files) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await cp(join(import.meta.dir, "..", file), join(root, file));
      const clean: Parameters<typeof scanText>[2] = [];
      await scanText(root, [file], clean);
      expect(clean).toEqual([]);
      await writeFile(join(root, file), '\nconst password = "Qm7vN2pR8tL4wX9cD6fH3kJ5sV1zA0";\n', { flag: "a" });
      const changed: Parameters<typeof scanText>[2] = [];
      await scanText(root, [file], changed);
      expect(changed.some(issue => issue.kind === "secret")).toBe(true);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('public embedding model syntax is exempt only in the exact native fixture', async () => {
  const root = await mkdtemp(join(tmpdir(), 'v1-catalog-package-scan-'));
  const name = 'test/fixtures/v1-catalog-native/lifecycle.mjs';
  try {
    await mkdir(dirname(join(root, name)), {recursive:true});
    await cp(join(import.meta.dir, '..', name), join(root, name));
    const clean: Parameters<typeof scanText>[2] = [];
    await scanText(root, [name], clean);expect(clean).toEqual([]);
    await writeFile(join(root, name), '\nconst password = "Qm7vN2pR8tL4wX9cD6fH3kJ5sV1zA0";\n', {flag:'a'});
    const tampered: Parameters<typeof scanText>[2] = [];
    await scanText(root, [name], tampered);expect(tampered.some(issue => issue.kind === 'secret')).toBe(true);
  } finally {await rm(root,{recursive:true,force:true});}
});


test('v1 catalog fixture imports bind exact staging and pinned source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'v1-catalog-package-imports-'));
  const names = ['test/fixtures/v1-catalog-native/lifecycle.mjs','scripts/v1-catalog-native-stage.ts','src/admin/source-v1-catalog-reads.ts','provenance/route-sources.json','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch'];
  const core = new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
  try {
    for (const name of names) { await mkdir(dirname(join(root,name)),{recursive:true}); await cp(join(import.meta.dir,'..',name),join(root,name)); }
    const imports = await v1CatalogRelocatedImports(root,names,core), issues: Parameters<typeof scanImports>[2] = [];
    await scanImports(root,[names[0]!],issues,new Set(),imports);expect(issues).toEqual([]);
    await expect(v1CatalogRelocatedImports(root,names,new Set())).rejects.toThrow('signed core');
    await writeFile(join(root,names[1]!), 'altered');
    await expect(v1CatalogRelocatedImports(root,names,core)).rejects.toThrow('Invalid catalog fixture input');
    await cp(join(import.meta.dir,'..',names[1]!),join(root,names[1]!));
    await expect(v1CatalogRelocatedImports(root,names.filter(name=>name!==names[2]),core)).rejects.toThrow('Incomplete catalog fixture');
  } finally { await rm(root,{recursive:true,force:true}); }
});

test('discovery native imports require the complete exact source and staging owners', async () => {
  const root = await mkdtemp(join(tmpdir(), 'discovery-package-relocation-'));
  const source = resolve(import.meta.dir, '..');
  const names = [
    'test/fixtures/discovery-native/lifecycle.mjs', 'test/fixtures/discovery-native/failure.mjs',
    'scripts/discovery-native-stage.ts', 'scripts/discovery-fault-stage.ts', 'scripts/sqlite-read-native-replay.ts',
    'test/fixtures/sqlite-read-native/owner.patch', 'test/fixtures/sqlite-read-native/failure.patch',
    'src/admin/source-discovery-catalog.ts', 'provenance/route-sources.json',
    'scripts/pinned-ingress.py', 'test/fixtures/pinned-ingress/source-manifest.json',
  ];
  try {
    for (const name of names) { await mkdir(dirname(join(root, name)), { recursive: true }); await cp(join(source, name), join(root, name)); }
    const core = new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
    const imports = await discoveryRelocatedImports(root, names, core), issues: Parameters<typeof scanImports>[2] = [];
    await scanImports(root, names.slice(0, 2), issues, new Set(), imports);
    expect(issues).toEqual([]);
    await expect(discoveryRelocatedImports(root, names, new Set())).rejects.toThrow('signed core');
    await expect(discoveryRelocatedImports(root, names.filter(name => name !== names[2]), core)).rejects.toThrow('Incomplete discovery fixture');
    await writeFile(join(root, names[2]!), 'changed');
    await expect(discoveryRelocatedImports(root, names, core)).rejects.toThrow('Invalid discovery fixture input');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('discovery and CLI synthetic exemptions require exact bytes and do not hide other credentials', async () => {
  const root = await mkdtemp(join(tmpdir(), 'discovery-package-literals-'));
  const source = resolve(import.meta.dir, '..');
  const names = ['test/fixtures/cli-settings/route-harness.ts', 'test/fixtures/discovery-catalog.fixture.ts', 'test/fixtures/ingress-cohorts/sqlite-read-cli-settings/http-driver.mjs'];
  const receipt = 'provenance/qualification/discovery-native-f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb.json';
  try {
    for (const name of [...names, receipt]) { await mkdir(dirname(join(root, name)), { recursive: true }); await cp(join(source, name), join(root, name)); }
    const clean: Parameters<typeof scanText>[2] = [];
    await scanText(root, [...names, receipt], clean);
    expect(clean).toEqual([]);
    await writeFile(join(root, names[0]!), 'const authorization = "Bearer Z8x7Y6w5V4u3T2s1R0q9";');
    const changed: Parameters<typeof scanText>[2] = [];
    await scanText(root, [names[0]!], changed);
    expect(changed.some(issue => issue.kind === 'secret')).toBe(true);
    await writeFile(join(root, receipt), '{"observations":[{"cases":{"pricing":{"projection":{"providers":[{"models":[{"id":"Z8x7Y6w5V4u3T2s1R0q9"}]}]}}}}]}');
    const tampered: Parameters<typeof scanText>[2] = [];
    await scanText(root, [receipt], tampered);
    expect(tampered.some(issue => issue.kind === 'secret')).toBe(true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('HEAD research group name is exempt only in its exact controller receipt', async () => {
  const root=await mkdtemp(join(tmpdir(),'v1-head-controller-scan-'));
  const name='provenance/qualification/v1-catalog-head-open-controller-6fc0018f54154ea9f861efbf90d1926dd4f25d86eef2002d7af62be8fa707100.json';
  try { await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,'..',name),join(root,name));const clean:Parameters<typeof scanText>[2]=[];await scanText(root,[name],clean);expect(clean).toEqual([]);
    await writeFile(join(root,name),'\n', {flag:'a'});const changed:Parameters<typeof scanText>[2]=[];await scanText(root,[name],changed);expect(changed.some(issue=>issue.kind==='secret')).toBe(true);
  } finally {await rm(root,{recursive:true,force:true});}
});


test('specialty native fixture accepts only the pinned relocated inputs', async () => {
 const root=await mkdtemp(join(tmpdir(),'specialty-package-imports-'));
 const names=['test/fixtures/v1-catalog-native/lifecycle.mjs','scripts/v1-catalog-native-stage.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','src/admin/source-v1-catalog-reads.ts','provenance/route-sources.json','test/fixtures/specialty-five-native/lifecycle.mjs','scripts/specialty-five-native-stage.ts'];
 const core=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
 try{for(const name of names){await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,'..',name),join(root,name));}
  const allowed=await specialtyFiveRelocatedImports(root,names,core),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,[names[6]!],issues,new Set(),allowed);expect(issues).toEqual([]);
  await writeFile(join(root,names[7]!), 'altered');await expect(specialtyFiveRelocatedImports(root,names,core)).rejects.toThrow('Invalid specialty fixture input');
 }finally{await rm(root,{recursive:true,force:true});}
});


test('combo export native imports require exact staging and source bindings', async () => {
 const root=await mkdtemp(join(tmpdir(),'combo-export-package-'));
 const names=['test/fixtures/v1-catalog-native/lifecycle.mjs','scripts/v1-catalog-native-stage.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','src/admin/source-v1-catalog-reads.ts','provenance/route-sources.json','test/fixtures/combo-export-native/lifecycle.mjs','test/fixtures/combo-export-native/failure.mjs','scripts/combo-export-native-stage.ts','scripts/combo-export-failure-run.ts'];
 const core=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
 try{for(const name of names){await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,'..',name),join(root,name));}
  const allowed=await comboExportRelocatedImports(root,names,core),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,names.slice(6,8),issues,new Set(),allowed);expect(issues).toEqual([]);
  await writeFile(join(root,names[9]!), 'altered');await expect(comboExportRelocatedImports(root,names,core)).rejects.toThrow('Invalid combo export fixture input');
 }finally{await rm(root,{recursive:true,force:true});}
});


test('synthetic combo export credential is limited to the exact reviewed fixture', async () => {
 const root=await mkdtemp(join(tmpdir(),'combo-export-scan-')),name='test/fixtures/ingress-cohorts/sqlite-read-combo-export/http-driver.mjs';
 try{await mkdir(dirname(join(root,name)),{recursive:true});await cp(join(import.meta.dir,'..',name),join(root,name));const clean:Parameters<typeof scanText>[2]=[];await scanText(root,[name],clean);expect(clean).toEqual([]);await writeFile(join(root,name),'\n',{flag:'a'});const changed:Parameters<typeof scanText>[2]=[];await scanText(root,[name],changed);expect(changed.some(x=>x.kind==='secret')).toBe(true);}finally{await rm(root,{recursive:true,force:true})}
});
