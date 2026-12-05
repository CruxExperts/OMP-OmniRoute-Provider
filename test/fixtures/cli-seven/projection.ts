/** Invoke the client registry projector on actual disposable fixture responses. */
import {projectResponse,type OperationDescriptor} from '../../../src/admin/registry.ts';
export function clientProjection(body:unknown,descriptor:OperationDescriptor){return projectResponse(descriptor,body);}
