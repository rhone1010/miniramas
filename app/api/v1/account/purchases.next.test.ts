import {it,expect,vi,beforeEach} from 'vitest';
const mock=vi.hoisted(()=>({reads:[] as any[],user:{id:'owner',email:'test@example.com'} as any,rows:{} as Record<string,any[]>}));
vi.mock('@/lib/store/auth',()=>({getUser:async()=>mock.user}));
vi.mock('@/lib/store/collection-unlocks',()=>({collectionUnlockBalance:async()=>8,COLLECTION_UNLOCK_LOCK:'collection',COLLECTION_UNLOCK_OFFERS:[]}));
vi.mock('@/lib/supabase',()=>({supabaseAdmin:{from:(table:string)=>{const entry={table,filters:[] as any[]};mock.reads.push(entry);const q:any={};for(const method of ['select','eq','not','in','order','limit','range'])q[method]=(...args:any[])=>{entry.filters.push([method,...args]);return q};q.then=(resolve:any)=>Promise.resolve({data:mock.rows[table]||[],error:null}).then(resolve);return q}}}));
vi.mock('@/lib/store/preview',()=>({PREVIEW_BUCKET:'previews'}));
import {GET} from './route';
beforeEach(()=>{mock.user={id:'owner'};mock.reads=[];mock.rows={}});
it('combines consumed packs and paid physical gifts with original purchases, scoped to owner',async()=>{
 mock.rows.purchases=[{sku_id:'single',amount_cents:299,status:'paid',created_at:'2026-10-20'}];
 mock.rows.gift_preview_packs=[{id:'pack',amount_cents:299,status:'consumed',paid_at:'2026-10-27'}];
 mock.rows.gift_sessions=[{order_id:'order'}];mock.rows.print_orders=[{id:'order',retail_total_cents:4400,status:'awaiting_artwork',paid_at:'2026-10-26'}];
 const data=await (await GET()).json();expect(data.purchases.map((p:any)=>p.amount_cents)).toEqual([299,4400,299]);
 expect(data.purchases.every((p:any)=>p.status==='paid')).toBe(true);
 for(const table of ['purchases','gift_preview_packs','gift_sessions'])expect(mock.reads.find(r=>r.table===table).filters).toContainEqual(['eq','user_id','owner']);
 expect(mock.reads.find(r=>r.table==='print_orders').filters).toContainEqual(['eq','owner_key','owner']);
 expect(mock.reads.find(r=>r.table==='print_orders').filters).toContainEqual(['in','id',['order']]);
});
it('rejects signed out callers without reading purchase records',async()=>{mock.user=null;expect((await GET()).status).toBe(401);expect(mock.reads).toEqual([])});
it('identifies refunded packs instead of describing them as unfinished',async()=>{mock.rows.gift_preview_packs=[{id:'pack',amount_cents:299,status:'refunded',paid_at:'2026-10-27'}];const d=await(await GET()).json();expect(d.purchases[0].label).toContain('refunded');expect(d.purchases[0].status).toBe('paid')});

it('links activity only to the consumed artwork ID and keeps missing history',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 mock.rows.entitlements=[{consumed_at:'2026-10-28',locked_variant:id},{consumed_at:'2026-10-27',locked_variant:null}];
 mock.rows.preview_ledger=[{id,preset:'action_figures',series:'groups',unlocked_at:null}];
 const d=await(await GET()).json();
 expect(d.ledger[0]).toMatchObject({artworkId:id,effectName:'Action Figures',delta:-1});
 expect(d.ledger[1]).toMatchObject({artworkId:null,thumbnail:null,delta:-1});
 expect(mock.reads.find(r=>r.table==='preview_ledger').filters).toContainEqual(['in','id',[id]]);
});
