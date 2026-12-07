import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

// Isolate module overrides so the legacy-host tests keep the real host packages.
for (const [version, mode, shouldPrompt] of [["19.4.8", "tui", true], ["19.4.8", "rpc", false], ["19.5.0", "tui", false], ["18.12.5", "tui", false]] as const) {
  test(`secret input is ${shouldPrompt ? "masked" : "refused"} on host ${version} (${mode}) without legacy widget`, () => {
    const script = `
      import { mock } from "bun:test";
      mock.module("@oh-my-pi/pi-utils", () => ({ VERSION: ${JSON.stringify(version)} }));
      mock.module("@oh-my-pi/pi-tui", () => ({}));
      const { promptHostInput } = await import("./src/host-input.ts");
      let options, calls = 0, warnings = 0;
      const context = { mode: ${JSON.stringify(mode)}, ui: { input: async (_title, _placeholder, value) => { calls++; options = value; return "secret"; }, notify: () => warnings++ } };
      const result = await promptHostInput(context, "Credential", true);
      if (${shouldPrompt} ? calls !== 1 || options?.secret !== true || result !== "secret" : calls !== 0 || warnings !== 1 || result !== undefined) process.exit(1);
    `;
    const result = spawnSync(process.execPath, ["-e", script], { cwd: process.cwd(), encoding: "utf8" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });
}
