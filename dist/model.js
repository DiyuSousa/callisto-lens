function estimate(value,depth,fee,others=0){
 if(![value,depth,fee,others].every(Number.isFinite)||value<=0||depth<=0||fee<0||fee>=1||others<0)throw Error('Invalid inputs')
 const reserve=depth/2, prior=others*value, effective=value*(1-fee)
 const available=reserve*reserve/(reserve+prior*(1-fee))
 const received=available*effective/(reserve+prior+effective)
 return {received,loss:value-received,impact:1-received/value}
}
function mintOK(s){
 const chars='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
 if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s))return false
 let n=0n;for(const c of s)n=n*58n+BigInt(chars.indexOf(c))
 return s.match(/^1*/)[0].length+(n?Math.ceil(n.toString(2).length/8):0)===32
}
if(typeof module!=='undefined')module.exports={estimate,mintOK}

// 24 completed hourly candles only. Missing hours must not look like flat prices.
function hourlyRisk(rows,now=Date.now()){
 const end=Math.floor(now/3600000)*3600
 const hours=new Map(rows.map(r=>[r[0],r]))
 const returns=[]
 for(let h=end-24*3600;h<end;h+=3600){
  const r=hours.get(h)
  if(!r||!(r[1]>0&&r[4]>0))return null
  returns.push(Math.log(r[4]/r[1]))
 }
 const avg=returns.reduce((a,b)=>a+b)/24
 const sigma=Math.sqrt(returns.reduce((s,r)=>s+(r-avg)**2,0)/24)
 return Number.isFinite(sigma)?sigma:null
}
function activity(volume,transactions,change,isBase){
 const number=v=>v==null||String(v).trim()===''||!Number.isFinite(+v)?null:+v
 return {volume:number(volume),buys:number(transactions?.[isBase?'buys':'sells']),sells:number(transactions?.[isBase?'sells':'buys']),change:isBase?number(change):null,isBase}
}
if(typeof module!=='undefined')Object.assign(module.exports,{activity,hourlyRisk})
function globalRisk(prices,now=Date.now()){
 const hour=3600000,end=Math.floor(now/hour)*hour
 const points=new Map()
 for(const [ms,price] of prices){
  const start=Math.floor(ms/hour)*hour
  if(ms-start<900000&&price>0&&ms<=now&&!points.has(start))points.set(start,price)
 }
 const rows=[]
 for(let h=end-24*hour;h<end;h+=hour)rows.push([h/1000,points.get(h),0,0,points.get(h+hour)])
 return hourlyRisk(rows,now)
}
if(typeof module!=='undefined')module.exports.globalRisk=globalRisk
