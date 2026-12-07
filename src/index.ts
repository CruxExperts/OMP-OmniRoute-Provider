import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { createProviderSession } from "./provider-session.ts";

export default async function registerOmniRouteProvider(pi: ExtensionAPI): Promise<void> {
	const session = await createProviderSession(pi);
	if ("diagnosticCommand" in session) {
		pi.registerCommand("omniroute", session.diagnosticCommand);
		pi.registerCommand("cruxomni", session.diagnosticCommand);
		return;
	}
	pi.registerCommand("omniroute-admin", session.administrationCommand);
	pi.registerCommand("cruxomni-admin", session.administrationCommand);
	pi.registerCommand("omniroute", session.providerCommand);
	pi.registerCommand("cruxomni", session.providerCommand);
	pi.registerCommand("omniroute-pricing", session.pricingCommand);
	pi.registerCommand("cruxomni-pricing", session.pricingCommand);
	pi.on("before_agent_start", async (_event, context) => session.beforeAgentStart(context));
	pi.on("session_start", async (_event, context) => session.sessionStart(context));
	pi.on("session_shutdown", async (_event, context) => session.sessionShutdown(context));
	await session.start();
}

export { registerOmniRouteProvider };
