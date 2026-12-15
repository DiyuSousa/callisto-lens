const assert=require('node:assert/strict')
global.coins={SOL:'SOL',USDC:'USDC',JUP:'JUP'}
const h=require('./dist/dashboard.js'),at=Date.now()
const a={mint:'SOL',dec:1,raw:10n,q:{100:{u:99,at}},pool:{id:'p',depth:10000,at},tests:{}}
const s={rows:[a,{...a,mint:'X',account:'x',reference:{price:50,source:'DEX',at},frozen:true}],fx:{solana:{usd:100},'usd-coin':{usd:1}},fxAt:at}
const d=h.summary(s,at),p=h.snapshot(d,at)
assert.equal(d.rating,null);assert.equal(h.summary({...s,rows:[a]}).rating,87);assert.equal(d.worth,150);assert.equal(d.sale,99);assert.equal(d.recovery,.99);assert.equal(d.worst.a,a)
assert(h.comparable(d,p));assert.equal(h.summary(s,at+121000).rating,null)
a.pool.depth=5000
assert.equal(h.changes(h.summary(s).worst,p).drop,.5)
a.pool.id='other';assert.equal(h.changes(h.summary(s).worst,p).drop,null)
a.raw=20n;assert(!h.comparable(h.summary(s),p))
a.tests[100]={state:'failed'};assert.equal(h.summary(s).recovery,null)
assert.equal(h.previousDay(new Date(2026,0,1)),'2025-12-31')
assert.equal(h.score(.2,.06),0)
console.log('Dashboard coverage, scoring, history and liquidity checks passed')
const pos=(n,i)=>({mint:'m'+i,dec:0,raw:BigInt(n),reference:{price:1,at,source:'CoinGecko'},q:{100:{u:n,at}},tests:{},pool:{id:'pool'+i,depth:1e7,at}})
const sample={...s,rows:[pos(100,1),pos(9900,2)]}
sample.rows[1].q[100]={bad:true}
const low=h.summary(sample,at)
assert.equal(low.worth,10000);assert.equal(low.rating,null);assert.equal(low.coverage,.01)
sample.rows[0].q[100].at=at-121000
const stale=h.summary(sample,at)
assert.equal(stale.worth,10000);assert.equal(stale.sale,0);assert.equal(stale.coverage,0)
for(const n of [1,30,250,1000]){
 const wallet={...s,rows:Array.from({length:n},(_,i)=>pos(i+1,i))}
 const totals=h.summary(wallet,at)
 assert.equal(totals.coverage,1);assert.equal(totals.worth,n*(n+1)/2);assert(totals.rating>0)
 wallet.rows[0].pool=null;assert.equal(h.summary(wallet,at).rating,null)
 wallet.rows[0].reference.at-=121000;assert.equal(h.summary(wallet,at).worth,totals.worth-1)
}
console.log('1% coverage, expired quotes, expired prices, missing pools and 1/30/250/1000 position fixtures passed')
{
 const fresh={...a,raw:10n,tests:{},q:{100:{u:99,at}}}
 for(const id of ['solana','usd-coin']){
  const fx={...s.fx,[id]:{...s.fx[id],last_updated_at:Math.floor(at/1000)-121}}
  const result=h.summary({...s,rows:[fresh],fx},at)
  assert.equal(result.rating,null)
  assert.equal(result.good.length,0)
 }
}
