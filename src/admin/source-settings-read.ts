/** Exact source identities whose cold imports were independently observed. */
export const SETTINGS_READ_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/settings/auto-disable-accounts": ["38329005afbc8fd8dc573ba8b33b5a2dd6c229a7db939837d34805647632edf9", "ccb3a4294b945105f2090494dc76c823f10a445d"],
  "GET /api/settings/combo-defaults": ["79c71ef6e7e13086ead073def9966ee9ded6fbcbac597e268cfddab0f9563cad", "176e46bbfb7624ae31a478f62a1ca9963dda8a67"],
  "GET /api/settings/thinking-budget": ["378b59313fd91f35dde8246420458aefd032896d98ace3d3a6169c388cd04450", "485ea732473f6ae0d2600d92bf1fe574fb65230d"],
  "GET /api/settings/system-prompt": ["d5e611980c0edfcc2420e113c91f71bfd2205b68def868f2037bf08bd420ca65", "01c958effbae7fd063e6293212c190ba1d93168e"],
  "GET /api/settings/payload-rules": ["08e631a81f9dd1a9e74381eba9f83fb2710f1a8e213df206b6ca26741332c53d", "7a632e7e6a614aa54afb17ac4d89009acf905638"],
};
export function settingsReadIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(SETTINGS_READ_IDENTITIES, id) ? SETTINGS_READ_IDENTITIES[id] : undefined;
}
