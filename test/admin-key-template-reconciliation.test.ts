import {expect,test} from 'bun:test';
import {observeKeyTemplateWrite} from '../src/admin/source-key-templates.ts';

test('acknowledged template writes require exact identity and a subsequent matching read',()=>{
 const row=(revision:number)=>({template:{id:'fixture-id',revision,name:'fixture-name',policy:{schemaVersion:1,key:{value:'fixture-policy'}}}});
 const update={operationId:'PATCH /api/key-templates/{id}',targetId:'fixture-id',requestBody:{revision:1},writeStatus:200,writeBody:row(2),before:row(1),readStatus:200,readBody:row(2)};
 expect(observeKeyTemplateWrite(update)).toBe('observed');
 expect(observeKeyTemplateWrite({...update,requestBody:{revision:1,name:'different'}})).toBe('unknown');
 expect(observeKeyTemplateWrite({...update,requestBody:{revision:1,description:'private'}})).toBe('unknown');
 expect(observeKeyTemplateWrite({...update,readBody:{template:{...row(2).template,id:'other-id'}}})).toBe('unknown');
 expect(observeKeyTemplateWrite({...update,readStatus:0,readBody:null})).toBe('unknown');
 expect(observeKeyTemplateWrite({...update,writeStatus:0,writeBody:null})).toBe('unknown');
 expect(observeKeyTemplateWrite({...update,requestBody:{revision:2}})).toBe('unknown');
 const conflict={...update,requestBody:{revision:1},writeStatus:409,writeBody:{code:'REVISION_CONFLICT',message:'private-message'},before:row(2)};
 expect(observeKeyTemplateWrite(conflict)).toBe('conflict-observed');
 expect(observeKeyTemplateWrite({...conflict,readBody:row(3)})).toBe('unknown');
 const create={operationId:'POST /api/key-templates',requestBody:{name:'fixture-name',policy:row(1).template.policy},writeStatus:201,writeBody:row(1),before:[],readStatus:200,readBody:row(1)};
 expect(observeKeyTemplateWrite(create)).toBe('observed');
 expect(observeKeyTemplateWrite({...create,before:['fixture-id']})).toBe('unknown');
 const deletion={operationId:'DELETE /api/key-templates/{id}',targetId:'fixture-id',writeStatus:200,writeBody:{success:true},before:row(2),readStatus:404,readBody:{code:'TEMPLATE_NOT_FOUND'}};
 expect(observeKeyTemplateWrite(deletion)).toBe('observed');
 expect(observeKeyTemplateWrite({...deletion,writeStatus:0})).toBe('unknown');
 expect(observeKeyTemplateWrite({...deletion,readBody:{code:'NOT_FOUND'}})).toBe('unknown');
});
