// Research fixture controls the source lifecycle global. This does not claim an actual boot or shutdown.
if (process.env.INGRESS_APPROVED_SANDBOX !== '1') throw Error('sandbox required');
globalThis.__omnirouteServerLifecycle = 'starting';
process.on('SIGUSR1', () => { globalThis.__omnirouteServerLifecycle = 'ready'; });
process.on('SIGUSR2', () => { globalThis.__omnirouteServerLifecycle = 'stopping'; });
