/** The five same-source specialty-list operations; all other v1 routes are independent. */
import {V1_CATALOG_IDENTITIES} from './source-v1-catalog-reads.ts';
export const SPECIALTY_FIVE_IDS=['GET /api/v1/embeddings','GET /api/v1/multimodal-embeddings','GET /api/v1/images/generations','GET /api/v1/music/generations','GET /api/v1/videos/generations'] as const;
export function specialtyFiveIdentity(id:string):readonly [string,string]|undefined{return SPECIALTY_FIVE_IDS.includes(id as typeof SPECIALTY_FIVE_IDS[number])?V1_CATALOG_IDENTITIES[id]:undefined;}
