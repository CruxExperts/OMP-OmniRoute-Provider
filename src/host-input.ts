import { VERSION } from "@oh-my-pi/pi-utils";
import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";

/** Older OMP hosts expose a masked input widget but lack the secret option on
 * ui.input. Use the widget only when it is available; 19.x owns both prompts. */
export async function promptHostInput(context: ExtensionContext, title: string, secret = false, initial = "", helpLines: readonly string[] = []): Promise<string | undefined> {
  // Secret masking is documented for the supported 19.4 feature line.
  // Unknown hosts may ignore the option, so never offer them unmasked entry.
  const nativeSecretInput = /^19\.4\.(?:0|[1-9]\d*)$/.test(VERSION);
  const legacy = nativeSecretInput ? undefined : await import("@oh-my-pi/pi-tui").catch(() => undefined);
  if (typeof legacy?.Input === "function") {
    class LegacyInput extends legacy.Input {
      override render(width: number): readonly string[] {
        return [...helpLines.flatMap(line => legacy!.wrapTextWithAnsi(line, width)), ...super.render(width)];
      }
      override describe(ctx: import("@oh-my-pi/pi-tui").DescribeContext): import("@oh-my-pi/pi-tui").NativeNode {
        return helpLines.length ? legacy!.col([...helpLines.map(line => legacy!.text(line)), super.describe(ctx)], { gap: "sm" }) : super.describe(ctx);
      }
    }
    return context.ui.custom<string | undefined>((_tui, _theme, _keys, done) => {
      const input = new LegacyInput();
      input.prompt = `${title}: `;
      input.mask = secret;
      if (initial && !secret) input.setValue(initial);
      const finish = (value: string | undefined) => { input.setValue(""); done(value); };
      input.onSubmit = value => finish(value);
      input.onEscape = () => finish(undefined);
      return input;
    }, { overlay: true });
  }
  // RPC clients are only asked to honor masking; require the native TUI,
  // where OMP documents that it enforces the secret option.
  if (secret && (!nativeSecretInput || context.mode !== "tui")) {
    context.ui.notify("Masked credential entry is unavailable on this host.", "warning");
    return undefined;
  }
  // The documented 19.x option is absent from the 18.x types used to build.
  return context.ui.input([title, ...helpLines].join("\n"), initial || undefined, secret ? { secret: true } as Parameters<typeof context.ui.input>[2] : undefined);
}
