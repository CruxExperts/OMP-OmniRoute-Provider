/** Stage only the analytics variant probe in the existing pinned source owner. */
import {copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageUsageReporting} from './usage-reporting-native-stage.ts';
export function stageUsageAnalyticsVariants(root:string,parent:string){const out=stageUsageReporting(root,parent);copyFileSync(resolve(root,'test/fixtures/usage-analytics-variants/native.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));return out;}
