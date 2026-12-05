/** Candidate contracts for the four source-bound catalog operations. */
import type {OperationSourceContract} from './eligibility.ts';
import {v1CatalogContract,v1CatalogIdentity} from './source-v1-catalog-contracts.ts';
export const CATALOG_FOUR_IDS=['GET /api/v1/models','GET /api/v1/models/query','POST /api/v1/models/query','GET /api/v1/models/{model}'] as const;
export function catalogFourIdentity(id:string):readonly [string,string]|undefined{return CATALOG_FOUR_IDS.includes(id as typeof CATALOG_FOUR_IDS[number])?v1CatalogIdentity(id):undefined;}
export function catalogFourContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!catalogFourIdentity(id))throw Error('unreviewed catalog operation');
 const contract=v1CatalogContract(id,base);
 return {...contract,auth:{domain:'runtime',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'client-api',localOnly:false,alternatives:[{kind:'runtime-api-key',sourceScopes:[]}]}}};
}
