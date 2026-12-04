import * as tui from "@oh-my-pi/pi-tui";
import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";

type NativePromptUi = {
  input(title: string, placeholder?: string, options?: { secret?: boolean }): Promise<string | undefined>;
  formDialog?: (html: string) => Promise<{ data: Record<string, unknown> } | undefined>;
};

function html(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** OMP 19 provides masked input and editable form defaults through its UI API. */
export async function nativePrompt(ui: NativePromptUi, prompt: string, secret: boolean, initial: string, helpLines: readonly string[], trim = true): Promise<string | undefined> {
  if (!secret && initial && ui.formDialog) {
    const help = helpLines.map(line => `<p>${html(line)}</p>`).join("");
    const result = await ui.formDialog(`<form>${help}<label>${html(prompt)}<input name="value" type="text" value="${html(initial)}"></label></form>`);
    const value = result?.data.value;
    return typeof value === "string" ? (trim ? value.trim() : value) || undefined : undefined;
  }
  const title = [...helpLines, prompt, ...(!secret && initial ? ["Leave empty to keep the current value."] : [])].join("\n");
  const value = await ui.input(title, !secret && initial ? initial : undefined, secret ? { secret: true } : undefined);
  // A placeholder is not editable prefill. In hosts without forms, accepting
  // an empty response keeps the displayed current value; cancel stays cancel.
  if (value !== undefined && !secret && initial && value.trim() === "") return initial;
  return (trim ? value?.trim() : value) || undefined;
}

export function promptText(context: ExtensionContext, prompt: string, secret = false, initial = "", helpLines: readonly string[] = [], trim = true): Promise<string | undefined> {
  // RPC only forwards a masking hint, and ACP cannot enforce it. Never ask
  // for secrets where the host cannot prove local terminal masking.
  if (secret && context.mode !== "tui") return Promise.resolve(undefined);
  // The OMP 18 types do not yet declare OMP 19's `secret` and `formDialog` API.
  if (typeof tui.Input !== "function") return nativePrompt(context.ui as unknown as NativePromptUi, prompt, secret, initial, helpLines, trim);
  class GuidedInput extends tui.Input {
    override render(width: number): readonly string[] {
      return [...helpLines.flatMap(line => tui.wrapTextWithAnsi(line, width)), ...super.render(width)];
    }
    override describe(context: tui.DescribeContext): tui.NativeNode {
      return helpLines.length === 0 ? super.describe(context) : tui.col([...helpLines.map(line => tui.text(line)), super.describe(context)], { gap: "sm" });
    }
  }
  return context.ui.custom<string | undefined>((_tui, _theme, _keys, done) => {
    const input = new GuidedInput();
    input.prompt = `${prompt}: `;
    input.mask = secret;
    if (initial && !secret) input.setValue(initial);
    const finish = (value: string | undefined) => { input.setValue(""); done(value); };
    input.onSubmit = value => finish((trim ? value.trim() : value) || undefined);
    input.onEscape = () => finish(undefined);
    return input;
  }, { overlay: true });
}
