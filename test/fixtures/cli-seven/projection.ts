/** Import-free source-bound projection shared by the two offline CLI producers. */
import {projectCliSettings} from '../../../src/admin/source-cli-settings-reads.ts';
export function clientProjection(body:unknown,identity:{operationId:string;sha256:string;gitBlobSha:string}){return projectCliSettings(identity,body);}
