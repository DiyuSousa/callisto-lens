// Read-only quote endpoints. No transaction, wallet or signing code.
function parseSide(provider,j,from,to,amount){
 const ray=provider==='Raydium',v=ray?j?.data:j
 if(['COULD_NOT_FIND_ANY_ROUTE','NO_ROUTES_FOUND','ROUTE_NOT_FOUND','NO_ROUTE'].includes(j?.errorCode||j?.msg||j?.code))throw Error('route')
 const output=ray?v?.outputAmount:v?.outAmount
 const input=ray?v?.inputAmount:v?.inAmount
 if((ray&&!j.success)||v?.inputMint!==from||v?.outputMint!==to||String(input)!==String(amount)||!/^\d+$/.test(output)||BigInt(output)<=0n)throw Error('quote')
 const route=[...new Set((v.routePlan||[]).map(r=>ray?r.poolId?.slice(0,6):r.swapInfo?.label).filter(Boolean))].join(' + ')
 return {output:String(output),route,at:Date.now()}
}
function accountStats(report){
 const sorted=report?.topHolders?.slice().sort((a,b)=>b.pct-a.pct).slice(0,10)||[]
 const total=sorted.reduce((s,h)=>s+h.pct,0)
 const valid=sorted.length===10&&sorted.every(h=>Number.isFinite(h.pct)&&h.pct>=0)&&total<=100.00001
 const mint=report?.token||{}
 return {holders:sorted.filter(x=>Number.isFinite(x.pct)&&typeof x.address==="string"),top:valid?total:null,freeze:authority(mint.freezeAuthority),issue:authority(mint.mintAuthority),decimals:mint.decimals,flags:(report?.risks||[]).map(x=>x.name).filter(s=>typeof s==='string'&&/transfer|non.?transferable|freeze|blacklist|honeypot|paus|sell|delegate/i.test(s))}
}
function authority(key){return key===null?false:typeof key==='string'&&key.length>0?true:null}
function tokenAmount(raw,decimals,locale){
 if(!Number.isInteger(decimals)||decimals<0||decimals>30)return null
 return (Number(raw)/10**decimals).toLocaleString(locale,{maximumSignificantDigits:8})
}
function roundTripResult(rawIn,rawOut){
 const start=Number(rawIn),end=Number(rawOut)
 if(!Number.isSafeInteger(start)||start<=0||!Number.isSafeInteger(end)||end<=0)throw Error('amount')
 return {fraction:(start-end)/start,usdc:end/1e6}
}
if(typeof module!=='undefined')module.exports={parseSide,accountStats,tokenAmount,roundTripResult}
