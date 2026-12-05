import { expect, test } from "bun:test";
import { projectResponse } from "../src/admin/registry.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { GAMIFICATION_READ_IDENTITIES, projectGamificationRead } from "../src/admin/source-gamification-reads.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
import { gamificationReadContract, gamificationReadDescriptor, type GamificationRead } from "./fixtures/gamification-read-contract.fixture.ts";

test("reviewed gamification collections project only counts", () => {
  for (const [id, [sha256, gitBlobSha]] of Object.entries(GAMIFICATION_READ_IDENTITIES)) {
    const name = id.slice("GET /api/gamification/".length) as GamificationRead;
    const field = name === 'anomalies' ? 'anomalies' : name === 'leaderboard' ? 'entries' : 'badges';
    const input = name === 'level' ? {level:{totalXp:10,currentLevel:2,apiKeyId:'private-id'},streak:{current:3,longest:4}} : {[field]:[{name:'private-identifier',token:'private-secret'}]};
    const expected = name === 'level' ? {totalXp:10,currentLevel:2,currentStreak:3,longestStreak:4} : {count:1};
    expect(projectResponse(gamificationReadDescriptor(name),input)).toEqual(expected);
    expect(projectGamificationRead({operationId:id,sha256,gitBlobSha},input)).toEqual(expected);
    expect(JSON.stringify(expected)).not.toContain('private');
    expect(()=>projectGamificationRead({operationId:id,sha256,gitBlobSha},{})).toThrow();
    expect(()=>projectGamificationRead({operationId:id,sha256:'0'.repeat(64),gitBlobSha},input)).toThrow();
    expect(()=>projectGamificationRead({operationId:id.replace('GET','HEAD'),sha256,gitBlobSha},input)).toThrow();
  }
});

test("lifecycle reads require confirmation and never replay after uncertain dispatch", async () => {
  for (const name of ["anomalies", "badges", "badges/earned", "level", "leaderboard"] as const satisfies readonly GamificationRead[]) {
    const id = `GET /api/gamification/${name}`, contract = gamificationReadContract(name);
    expect(contract.sideEffect).toBe("lifecycle");
    expect(contract.confirmation.required).toBe(true);
    expect(contract.retry.allowed).toBe(false);
    const descriptor = gamificationReadDescriptor(name);
    const registry = fixtureRegistry([{ ...descriptor, coverage: { status: "invokable", adapterId: `typed.fixture.gamification.${name.replaceAll("/", ".")}`, reason: null } }]);
    let calls = 0;
    const executor = createAdminExecutor({ registry, now: () => 1000, dispatch: async () => { calls++; throw Object.assign(new Error("fixture-private-storage-fault"), { code: "network-lost-response", uncertain: true }); }, readTarget: async () => { throw new Error("unexpected preflight"); }, reconcile: async () => ({ status: "unknown" }) });
    try {
      executor.setAdminBinding({ profileId: "fixture", endpoint: "http://127.0.0.1:3190" }, true);
      executor.bindCredential({ profileId: "fixture", endpoint: "http://127.0.0.1:3190", apiKey: "fixture-manage" });
      const plan = await executor.plan(id, {});
      expect((await executor.apply(plan.planId, { confirmed: false })).status).toBe("denied");
      expect(calls).toBe(0);
      const uncertain = await executor.apply(plan.planId, { confirmed: true });
      expect(uncertain.status).toBe("unknown");
      expect(JSON.stringify(uncertain)).not.toContain("fixture-private-storage-fault");
      await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
      expect(calls).toBe(1);
    } finally { executor.shutdown(); }
  }
});

test('level and leaderboard reject malformed values and drop identifiers',()=>{
 const level=gamificationReadDescriptor('level'),leaderboard=gamificationReadDescriptor('leaderboard');
 expect(()=>projectResponse(level,{level:{totalXp:-1,currentLevel:1},streak:{current:0,longest:0}})).toThrow();
 expect(()=>projectResponse(level,{level:{totalXp:2.5,currentLevel:1},streak:{current:0,longest:0}})).toThrow();
 expect(projectResponse(leaderboard,{entries:[{apiKeyId:'fixture-private-id',name:'fixture-private-name',score:7}],myRank:1,neighbors:{}})).toEqual({count:1});
});

test('the reviewed leaderboard adapter rejects unqualified query identifiers',async()=>{
 const id='GET /api/gamification/leaderboard',descriptor=gamificationReadDescriptor('leaderboard');
 const registry=fixtureRegistry([{...descriptor,coverage:{status:'invokable',adapterId:'typed.fixture.gamification.leaderboard',reason:null}}]);let calls=0;
 const executor=createAdminExecutor({registry,dispatch:async()=>{calls++;return {};}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',apiKey:'fixture-manage'});
  await expect(executor.plan(id,{query:{apiKeyId:'fixture-private-id'}})).rejects.toThrow();expect(calls).toBe(0);
 }finally{executor.shutdown();}
});
