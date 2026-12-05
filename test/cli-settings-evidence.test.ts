import {afterAll,expect,test} from 'bun:test';
import {chmodSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {CLI_SETTINGS_SOURCE_SHA256,CLI_SETTINGS_CONTROLLER_SHA256,CLI_SETTINGS_HTTP_SHA256,validateCliSettingsResearch} from '../scripts/cli-settings-evidence.ts';
import {replayCliSettingsImage,replayCliSettingsSource} from '../scripts/cli-settings-replay.ts';
const root=process.cwd(),dir=mkdtempSync(resolve(tmpdir(),'cli-settings-test-'));
afterAll(()=>rmSync(dir,{recursive:true,force:true}));
test('retained source and image evidence bind all reviewed inputs',()=>{expect(()=>validateCliSettingsResearch(root)).not.toThrow();expect(()=>replayCliSettingsSource(root,'/not-private')).toThrow();});
test('tampered source input or controller cannot be reused',()=>{
 const source=JSON.parse(readFileSync(`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`,'utf8'));
 const paths=[...Object.keys(source.inputSha256),`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`,`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`,`provenance/qualification/cli-settings-http-${CLI_SETTINGS_HTTP_SHA256}.json`,'test/fixtures/official-image/sqlite-read-profiles.json','test/fixtures/official-image/sqlite-read-groups/cli-settings.json','test/fixtures/ingress-cohorts/sqlite-read-cli-settings/http-driver.mjs','scripts/official-image-ingress.py'];
 const copy=resolve(dir,'copy');mkdirSync(copy);for(const p of paths){const dest=resolve(copy,p);mkdirSync(resolve(dest,'..'),{recursive:true});writeFileSync(dest,readFileSync(p));}expect(()=>validateCliSettingsResearch(copy)).not.toThrow();
 const route=resolve(copy,'src/admin/source-cli-settings-reads.ts');writeFileSync(route,'altered');expect(()=>validateCliSettingsResearch(copy)).toThrow();writeFileSync(route,readFileSync('src/admin/source-cli-settings-reads.ts'));
 const controller=resolve(copy,`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`);const c=JSON.parse(readFileSync(controller,'utf8'));c.network='host';writeFileSync(controller,JSON.stringify(c));expect(()=>validateCliSettingsResearch(copy)).toThrow();
});
test('portable image replay validates a retained result and cleans its workspace',()=>{
 const bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');
 writeFileSync(python,`#!/bin/sh
set -eu
out=""
while [ "$#" -gt 0 ]; do if [ "$1" = --output-dir ]; then shift; out="$1"; fi; shift; done
mkdir -p "$out"
cp "$FIXTURE_CLI_CONTROLLER" "$out/controller.json"
cp "$FIXTURE_CLI_RESULT" "$out/result.json"
printf '{"profile":"sqlite-read","completed":true}\\n'
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_PODMAN','FIXTURE_CLI_CONTROLLER','FIXTURE_CLI_RESULT'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;process.env.PINNED_INGRESS_PODMAN='/fixture/approved';process.env.FIXTURE_CLI_CONTROLLER=resolve(`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`);process.env.FIXTURE_CLI_RESULT=resolve(`provenance/qualification/cli-settings-http-${CLI_SETTINGS_HTTP_SHA256}.json`);
  const result=replayCliSettingsImage(root);expect(result.resultBytes.equals(readFileSync(process.env.FIXTURE_CLI_RESULT))).toBe(true);expect(readdirSync(dir).filter(x=>x.startsWith('cli-settings-image-replay-'))).toEqual([]);
 }finally{for(const k of keys){const v=old[k];if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
