/** Source-bound, identifier-free projections; these identities do not grant eligibility. */
export const GAMIFICATION_READ_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/gamification/anomalies": ["58f5c529d88926c443eb2f4ba854d2c0765ffc15d1db95598bb21a1a733f653d", "79c2144be34670f5d6ea5c57a1af6638d791aa8a"],
  "GET /api/gamification/badges": ["9e8c678aafd42f1ea9336ebd1be5580676f0a8f10a2dab88771841196d040fe0", "6eeccf062ebed29da9f5b8ef5548887f4447438c"],
  "GET /api/gamification/badges/earned": ["736eaa692a18f51be0ca99a0dbc544191c6f72bcce7adc4cf89ddad2558c70ec", "65a0944a9dce3721435959b64a760594a4412979"],
  "GET /api/gamification/level": ["991ada185e8065eb824732f5b5899be7bcd2594123d754c4258501318063c155", "dc4d94b7ed4189599ffdaaf53d67143951e39fec"],
  "GET /api/gamification/leaderboard": ["7d1237d0f523dc7e1fe534c67016efe0f5b6628d80fadd6c4ae56cb94c8aea29", "eb52fa2e8e3a97482271a21a374e794b2057de5f"],
};
export function gamificationReadIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(GAMIFICATION_READ_IDENTITIES, id) ? GAMIFICATION_READ_IDENTITIES[id] : undefined;
}
export function projectGamificationRead(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): Record<string, number> {
  const expected = gamificationReadIdentity(identity.operationId);
  if (!expected || identity.sha256 !== expected[0] || identity.gitBlobSha !== expected[1]) throw new Error("unreviewed gamification source");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid gamification response");
  if (identity.operationId.endsWith('/level')) {
    const source=value as Record<string,unknown>,level=source.level,streak=source.streak;
    if (!level || typeof level !== 'object' || Array.isArray(level) || !streak || typeof streak !== 'object' || Array.isArray(streak)) throw Error('invalid level response');
    const a=level as Record<string,unknown>,b=streak as Record<string,unknown>;
    const number=(x:unknown):number=>{if(!Number.isSafeInteger(x)||(x as number)<0)throw Error('invalid level number');return x as number;};
    return {totalXp:number(a.totalXp),currentLevel:number(a.currentLevel),currentStreak:number(b.current),longestStreak:number(b.longest)};
  }
  const field = identity.operationId.endsWith('/leaderboard') ? 'entries' : identity.operationId.endsWith("/anomalies") ? "anomalies" : "badges";
  const entries = (value as Record<string, unknown>)[field];
  if (!Array.isArray(entries)) throw new Error("invalid gamification collection");
  return { count: entries.length };
}

