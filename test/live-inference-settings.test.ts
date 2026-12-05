import { expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPluginSettings } from '@oh-my-pi/pi-coding-agent/extensibility/plugins/loader';
import { parseLiveInferenceSetting, parseVscodeInferenceAliasSetting } from '../src/inference.ts';
import { PACKAGE_NAME } from '../src/identity.ts';

test('OMP project plugin settings select live inference only for boolean true', async () => {
  const root=await mkdtemp(join(tmpdir(),'omp-live-setting-'));
  try {
    await mkdir(join(root,'.omp'));
    for(const [value,expected] of [[true,true],[false,false],['true',false],[null,false]] as const){
      await writeFile(join(root,'.omp','plugin-overrides.json'),JSON.stringify({settings:{[PACKAGE_NAME]:{liveInference:value}}}));
      const settings=await getPluginSettings(PACKAGE_NAME,root);
      expect(parseLiveInferenceSetting(settings)).toBe(expected);
    }
    expect(parseLiveInferenceSetting({})).toBe(false);
    expect(parseVscodeInferenceAliasSetting({})).toBeUndefined();
    expect(parseVscodeInferenceAliasSetting({vscodeInferenceAlias:'canonical'})).toBeUndefined();
    expect(parseVscodeInferenceAliasSetting({vscodeInferenceAlias:'normal-responses'})).toBe('POST /api/v1/vscode/{token}/responses');
    expect(parseVscodeInferenceAliasSetting({vscodeInferenceAlias:'__proto__'})).toBe('invalid');
  }finally{await rm(root,{recursive:true,force:true});}
});
