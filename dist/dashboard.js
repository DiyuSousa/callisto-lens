// Common cohort: market value and gross proceeds always use the same accounts.
const Health=(()=>{
 const day=stamp=>{const d=new Date(stamp);return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')}
 function previousDay(stamp){const d=new Date(stamp);d.setDate(d.getDate()-1);return day(d)}
 function score(gap,size){
  if(!Number.isFinite(gap)||!Number.isFinite(size)||size<=0)return null
  return Math.max(0,Math.min(100,Math.round(100-70*Math.min(1,Math.max(0,gap)/.1)-30*Math.min(1,size/.05))))
 }
 function profile(a,s,now){
  const coin=a.mint===coins.SOL?'solana':a.mint===coins.JUP?'jupiter-exchange-solana':a.mint===coins.USDC?'usd-coin':''
  const fx=s.fx?.['usd-coin']?.usd
  const primary=s.fx?.[coin]?.usd
  const ref=primary>0?{price:primary,stats:s.fx[coin],source:s.fx.provider||'CoinGecko',at:s.fxAt}:a.reference||(!a.poolError&&a.pool?.price>0?{price:a.pool.price,source:'DEX Screener',at:a.pool.at}:null)
  const usd=ref?.price*Number(a.raw)/10**a.dec
  const market=Number.isFinite(usd)&&usd>0?usd:null
  const q=a.q[100],stable=a.mint===coins.USDC
  const failed=a.tests[100]?.state==='failed'
  const refOld=!!ref&&(!Number.isFinite(ref.at)||now-ref.at>120000||(ref.stats?.last_updated_at>0&&now-ref.stats.last_updated_at*1000>120000))
  const quoteOld=!!(!stable&&q?.u&&(!Number.isFinite(q.at)||now-q.at>120000))
  const fxOld=!!s.fx&&(!Number.isFinite(s.fxAt)||now-s.fxAt>120000||(s.fx['usd-coin']?.last_updated_at>0&&now-s.fx['usd-coin'].last_updated_at*1000>120000))
  const old=quoteOld||refOld||fxOld
  const usable=!a.excluded&&!a.frozen&&!failed&&!old&&!a.unchecked
  const sale=usable&&q?.u>0&&fx>0?q.u*fx:null
  const gap=market&&sale?1-sale/market:null
  const depth=!a.poolError&&a.pool?.depth>0&&now-a.pool.at<=120000?a.pool.depth:null
  const rating=gap!=null&&depth&&!stable?score(gap,market/depth):null
  const key=a.account||a.mint
  return {a,key,ref,refOld,quoteOld,fxOld,market,sale,gap,rating,depth,old:!!old,stable,failed,provider:q?.provider}
 }
 function summary(s,now=Date.now()){
  const all=s.rows.map(a=>profile(a,s,now))
  const good=all.filter(r=>r.gap!=null)
  const total=key=>good.reduce((n,r)=>n+r[key],0)
  const market=total('market'),sale=total('sale')
  const worst=good.filter(r=>!r.stable&&r.gap>0).sort((a,b)=>b.gap-a.gap)[0]
  const scores=good.filter(r=>r.rating!=null)
  const weight=scores.reduce((n,r)=>n+r.market,0)
  const weighted=weight?Math.round(scores.reduce((n,r)=>n+r.rating*r.market,0)/weight):null
  const valued=all.filter(r=>!r.a.excluded&&!r.a.unchecked&&r.market&&!r.refOld)
  const worth=valued.reduce((n,r)=>n+r.market,0)
  const coverage=worth?Math.min(1,market/worth):null
  const complete=all.length>0&&all.length===good.length&&!s.fail?.length&&!s.scanned
  const rating=complete&&good.every(r=>r.stable||r.rating!=null)?weighted:null
  return {all,good,market,sale,worst,valued,worth,coverage,complete,recovery:market?sale/market:null,rating,scores}
 }
 function snapshot(d,now=Date.now()){
  const positions={},priced=new Set(d.valued)
  for(const r of d.all)positions[r.key]={id:r.a.pool?.id,depth:r.depth,gap:r.gap,unavailable:!!r.a.q[100]?.bad,quoted:!!r.a.q[100]?.u,raw:r.a.raw.toString(),mint:r.a.mint,market:priced.has(r)?r.market:null,sale:r.sale,source:r.ref?.source}
  return {at:now,positions,worth:d.worth,coverage:d.coverage,complete:d.complete,market:d.market,sale:d.sale,recovery:d.recovery,score:d.rating,n:d.good.length,count:d.all.length}
 }
 function changes(r,prior){
  const p=prior?.positions?.[r.key]
  if(!p||p.mint!==r.a.mint)return {}
  const drop=p.depth>0&&p.id===r.a.pool?.id&&r.depth!=null?1-r.depth/p.depth:null
  const gap=p.gap!=null&&r.gap!=null&&p.raw===String(r.a.raw)&&p.source===r.ref.source?r.gap-p.gap:null
  return {drop,gap,lost:p.quoted&&r.a.q[100]?.bad,returned:p.unavailable&&!!r.a.q[100]?.u}
 }
 function comparable(d,p){return !!p&&!!d.good.length&&p.n===d.good.length&&d.good.every(r=>{const x=p.positions[r.key];return x?.gap!=null&&x.mint===r.a.mint&&x.raw===String(r.a.raw)&&x.source===r.ref.source})}
 return {comparable,day,previousDay,profile,summary,score,snapshot,changes}
})()
if(typeof module!=='undefined')module.exports=Health
