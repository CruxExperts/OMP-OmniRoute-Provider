import type { ProviderConfig } from "@oh-my-pi/pi-coding-agent";

// Extension instances can share a model registry while their callbacks live in
// the process-wide API registry. Keep each registry's live owners apart.
export type ProviderOwner = { current: ProviderConfig; restore(): void };
const ownerKey = Symbol.for("cruxomni.provider-owners.v1");
const processState = globalThis as typeof globalThis & { [ownerKey]?: WeakMap<object, ProviderOwner[]> };
const owners = processState[ownerKey] ??= new WeakMap<object, ProviderOwner[]>();

export function addProviderOwner(registry: object, owner: ProviderOwner): void {
	const group = owners.get(registry) ?? [];
	group.push(owner);
	owners.set(registry, group);
}

export function updateProviderOwner(registry: object, owner: ProviderOwner, next: ProviderConfig): boolean {
	owner.current = next;
	return owners.get(registry)?.at(-1) === owner;
}

export function isProviderOwner(registry: object, owner: ProviderOwner): boolean {
	return owners.get(registry)?.at(-1) === owner;
}

export function retireProviderOwner(registry: object, owner: ProviderOwner | undefined, unregister: () => void): void {
	const group = owners.get(registry);
	if (group && owner) {
		const wasCurrent = group[group.length - 1] === owner;
		const index = group.indexOf(owner);
		if (index >= 0) group.splice(index, 1);
		if (wasCurrent) {
			unregister();
			group[group.length - 1]?.restore();
		}
		if (!group.length) owners.delete(registry);
	} else {
		unregister();
		group?.[group.length - 1]?.restore();
	}
}
