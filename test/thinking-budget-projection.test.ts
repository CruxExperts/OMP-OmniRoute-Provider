import { expect, test } from "bun:test";
import { projectResponse } from "../src/admin/registry.ts";
import { localSettingsReadContract, localSettingsReadDescriptor } from "./fixtures/local-settings-read-contract.fixture.ts";

test("thinking-budget output is closed and cold initialization requires confirmation", () => {
  const descriptor = localSettingsReadDescriptor("thinking-budget"), contract = localSettingsReadContract("thinking-budget");
  const body = { mode: "custom", customBudget: 500, effortLevel: "low", privateField: "fixture-secret" };
  expect(projectResponse(descriptor, body)).toEqual({ mode: "custom", customBudget: 500, effortLevel: "low" });
  expect(() => projectResponse(descriptor, { ...body, mode: "unknown" })).toThrow();
  expect(() => projectResponse(descriptor, { ...body, customBudget: "fixture-secret" })).toThrow();
  expect(contract.sideEffect).toBe("lifecycle");
  expect(contract.confirmation.required).toBe(true);
  expect(contract.retry.allowed).toBe(false);
});
