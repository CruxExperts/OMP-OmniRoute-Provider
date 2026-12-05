import { expect, test } from 'bun:test';
import { projectLatency, projectRun } from './fixtures/ingress-cohorts/stored-usage/stored-usage-cases.mjs';

test('hosted candidate summaries exclude arbitrary private labels and reject invalid metrics', () => {
  expect(projectRun({ runId: 'private', rows: [{ amountUsd: 2, provider: 'private', requestId: 'private' }] })).toEqual({ rows: [{ amountUsd: 2 }] });
  expect(projectRun({ rows: [] })).toEqual({ rows: [] });
  expect(() => projectRun({ rows: [{ amountUsd: '2' }] })).toThrow();
  const entry = { provider: 'private', model: 'private', totalRequests: 2, successfulRequests: 1, successRate: 0.5, avgLatencyMs: 2000, p50LatencyMs: 3000, p95LatencyMs: 3000 };
  expect(projectLatency({ windowHours: 24, entries: [entry], generatedAt: 'private' })).toEqual({ windowHours: 24, entries: [{ totalRequests: 2, successfulRequests: 1, successRate: 0.5, avgLatencyMs: 2000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] });
  expect(() => projectLatency({ windowHours: 24, entries: [{ ...entry, successRate: Infinity }] })).toThrow();
});

test('closed usage summaries reject non-finite metrics and never copy nested source text', () => {
  const secret = 'synthetic-private-nested-marker';
  const run = projectRun({ rows: [{ amountUsd: 0, usageEvidence: { note: secret }, model: secret }] });
  const latency = projectLatency({ windowHours: 24, entries: [{ provider: secret, model: secret, details: { secret }, totalRequests: 0, successfulRequests: 0, successRate: 0, avgLatencyMs: 0, p50LatencyMs: 0, p95LatencyMs: 0 }] });
  expect(JSON.stringify({ run, latency })).not.toContain(secret);
  expect(projectLatency({ windowHours: 24, entries: [] })).toEqual({ windowHours: 24, entries: [] });
  for (const bad of [NaN, Infinity, -Infinity, null, '1']) {
    expect(() => projectRun({ rows: [{ amountUsd: bad }] })).toThrow();
    expect(() => projectLatency({ windowHours: bad, entries: [] })).toThrow();
    expect(() => projectLatency({ windowHours: 24, entries: [{ totalRequests: bad }] })).toThrow();
  }
});
