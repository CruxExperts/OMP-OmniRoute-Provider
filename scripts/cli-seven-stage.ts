/** Stage an offline stock-image CLI group with only synthetic version probes. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {getOperation} from '../src/admin/registry.ts';
import {CLI_SEVEN_IDS} from '../src/admin/source-cli-seven.ts';
import {cliSettingsContract} from '../src/admin/source-cli-settings-contracts.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
export function cliDescriptors(ids: readonly string[]) {
  return Object.fromEntries(ids.map(id => {
    const operation = getOperation(id);
    if (!operation) throw Error('missing CLI source operation');
    // A receipt describes a prior test run and is never part of its input.
    const { qualification: _receipt, ...source } = operation;
    return [id, {
      ...source,
      ...cliSettingsContract(id, source),
      coverage: { status: 'invokable', adapterId: 'typed.fixture.cli-seven', reason: null },
    }];
  }));
}
export function cliSevenDescriptors(){return cliDescriptors(CLI_SEVEN_IDS);}
export function stageCliSeven(root:string,parent:string,sourcePath:string){return stageCliGroup(root,parent,sourcePath,'cli-seven',CLI_SEVEN_IDS);}
export function stageCliGroup(root:string,parent:string,sourcePath:string,groupName:string,ids:readonly string[]){
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(groupName)||!ids.length||new Set(ids).size!==ids.length)throw Error('invalid CLI group');
 const bundle=resolve(parent,'cli-seven-client.mjs');execFileSync('bun',['build',resolve(root,'test/fixtures/cli-seven/projection.ts'),'--target=node','--format=esm','--outfile',bundle],{cwd:root,stdio:'ignore',timeout:120000});const code=readFileSync(bundle),descriptors=cliDescriptors(ids);
 const bootstrap=`const {clientProjection}=await import('data:text/javascript;base64,${code.toString('base64')}');\nconst projectionDescriptors=${JSON.stringify(descriptors)};\n`,driver=bootstrap+readFileSync(resolve(root,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}/http-driver.mjs`),'utf8');
 const owner=readFileSync(resolve(root,'scripts/official-image-ingress.py'),'utf8');if(hash(owner)!=='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118')throw Error('image owner changed');const needle="'--env', 'HOME=/tmp', '--env', 'HOSTNAME=127.0.0.1'";if(owner.split(needle).length!==2)throw Error('image PATH boundary changed');const stagedOwner=owner.replace(needle,"'--env', 'HOME=/tmp', '--env', 'PATH=/tmp/cli-seven-bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', '--env', 'HOSTNAME=127.0.0.1'");
 const state=resolve(root,'.agents/state/cli-seven');mkdirSync(state,{recursive:true,mode:0o700});const stage=mkdtempSync(resolve(state,'image-stage-'));mkdirSync(resolve(stage,'scripts'));mkdirSync(resolve(stage,'provenance'));mkdirSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}`),{recursive:true});writeFileSync(resolve(stage,'scripts/official-image-ingress.py'),stagedOwner);cpSync(resolve(root,'provenance/route-sources.json'),resolve(stage,'provenance/route-sources.json'));cpSync(resolve(root,'test/fixtures/official-image'),resolve(stage,'test/fixtures/official-image'),{recursive:true});writeFileSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}/http-driver.mjs`),driver);
 const corpus=JSON.parse(readFileSync(resolve(root,'provenance/route-sources.json'),'utf8')).root,group={driverSha256:hash(driver),nativeSha256:hash(readFileSync(sourcePath)),sourceArchiveSha256:corpus.sourceArchiveSha256,effectiveTreeSha256:corpus.effectiveTreeSha256,seedCounts:{synthetic_home:0},caseKeys:ids.map(x=>x.slice('GET /api/cli-tools/'.length,-'-settings'.length))};const descriptor=JSON.stringify(group,null,2)+'\n',fixture=resolve(stage,'test/fixtures/official-image');writeFileSync(resolve(fixture,`sqlite-read-groups/${groupName}.json`),descriptor);writeFileSync(resolve(fixture,'sqlite-read-profiles.json'),JSON.stringify({schemaVersion:1,groups:{[groupName]:hash(descriptor)}},null,2)+'\n');return {stage,group,bundleSha256:hash(code),descriptorSha256:hash(JSON.stringify(descriptors)),producerSha256:hash(stagedOwner)};
}
