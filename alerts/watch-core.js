const LensWatch={
 valid(x){return x&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x.id)&&[5,10,20,30].includes(x.limit)&&Number.isFinite(x.start)&&x.start>0&&typeof x.name==='string'&&x.name.length<=30},
 async check(x){
  if(!this.valid(x))throw Error('config')
  const res=await fetch('https://api.dexscreener.com/latest/dex/pairs/solana/'+x.id,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(13000)})
  if(!res.ok)throw Error('provider')
  const pair=(await res.json()).pairs?.find(p=>p.chainId==='solana'&&p.pairAddress===x.id)
  const depth=pair?.liquidity?.usd
  if(!Number.isFinite(depth)||depth<0)throw Error('depth')
  const drop=(1-depth/x.start)*100
  const hit=depth*100<=x.start*(100-x.limit)
  return {...x,depth,drop,hit,at:Date.now(),failed:false,lastHit:hit&&!x.hit?Date.now():x.lastHit}
 },
 title(x){return 'CALLISTO LENS · '+x.name},
 msg(x){return (x.en?'Pool liquidity down ':'Liquidez do par caiu ')+x.drop.toFixed(2)+'% · US$ '+x.depth.toLocaleString(x.en?'en-US':'pt-BR',{maximumFractionDigits:0})}
}
if(typeof module!=='undefined')module.exports=LensWatch
