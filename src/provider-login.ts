import type { ProviderConfig } from "@oh-my-pi/pi-coding-agent";
import { registerNativeLogin } from "./auth.ts";
import { PROVIDER_LIST_NAME } from "./identity.ts";

export function createProviderLogin(
  settleInvitation: () => Promise<void>,
  onSetupComplete: (endpoint: string, candidateKey: string) => Promise<void>,
): NonNullable<ProviderConfig["oauth"]> {
  const nativeLogin = registerNativeLogin({ providerName: PROVIDER_LIST_NAME, onSetupComplete });
  return {
    name: nativeLogin.name,
    login: async callbacks => {
      await settleInvitation();
      return nativeLogin.login({
        ...(callbacks.signal ? { signal: callbacks.signal } : {}),
        onPrompt: async options => callbacks.onPrompt({
          message: options.message,
          ...(options.placeholder === undefined ? {} : { placeholder: options.placeholder }),
          ...(options.secret === undefined ? {} : { secret: options.secret }),
        }),
        onConfirm: async options => {
          const answer = await callbacks.onPrompt({
            message: `${options.message}${options.detail ? `\n${options.detail}` : ""}`,
            placeholder: "yes/no",
          });
          return typeof answer === "string" && /^(?:y|yes)$/i.test(answer.trim());
        },
        onMessage: message => callbacks.onProgress?.(message),
      });
    },
  };
}
