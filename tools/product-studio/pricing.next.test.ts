import {describe,it,expect} from 'vitest';
import {allProducts} from '../../lib/v1/print/catalog';
import {HOLIDAY_2026} from '../../lib/v1/print/pricing';
import {priceHtml,addOnHtml} from '../../public/product-studio/studio.next';
import fs from 'node:fs';
describe('server-owned pricing presentation',()=>{
 it('shows backend holiday and regular prices for every family, with quantity applied once',()=>{
  const products=allProducts(Date.parse(HOLIDAY_2026.startsAt!));
  expect(new Set(products.filter(p=>p.status==='launch').map(p=>p.family)).size).toBe(8);
  for(const p of products.filter(p=>p.retailCents!==null)){
   const html=priceHtml({retailCents:p.retailCents!,pricing:p.pricing},2);
   expect(html.includes('<del>')).toBe(!!p.pricing?.promotion);
   expect(html).toContain(new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(p.retailCents!*2/100));
  }
 });
 it('does not advertise expired discounts or promise unconditional card pricing',()=>{
  for(const p of allProducts(Date.parse(HOLIDAY_2026.endsAt!)).filter(p=>p.retailCents!==null))expect(priceHtml({retailCents:p.retailCents!,pricing:p.pricing})).not.toContain('<del>');
  const card=allProducts(Date.parse(HOLIDAY_2026.startsAt!)).find(p=>p.family==='card')!;
  expect(priceHtml({retailCents:card.retailCents!,pricing:card.pricing})).toBe('$7.99');
  expect(addOnHtml(card)).toContain('$5.99 when bought with another product made from the same artwork');
 });
 it('Print quote identity participates in request and stale-response detection',()=>{
  const source=fs.readFileSync('public/portraits.next.html','utf8');
  const body=source.slice(source.indexOf('function askQuote()'),source.indexOf('function printCheckout()'));
  expect(body).toContain('renderId:l.renderId');
  expect(body.match(/\[l.renderId, l.size, l.finish, l.copies\]/g)).toHaveLength(2);
 });
});
