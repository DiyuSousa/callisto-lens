// Exchange symbols are matched explicitly by CoinGecko ID to avoid ticker collisions.
const products={
 bitcoin:'BTC',ethereum:'ETH',solana:'SOL',ripple:'XRP',dogecoin:'DOGE',cardano:'ADA',litecoin:'LTC',chainlink:'LINK',stellar:'XLM','bitcoin-cash':'BCH',uniswap:'UNI',polkadot:'DOT','avalanche-2':'AVAX',sui:'SUI',tron:'TRX','shiba-inu':'SHIB',tether:'USDT','usd-coin':'USDC',dai:'DAI','near':'NEAR',aave:'AAVE',arbitrum:'ARB',optimism:'OP',aptos:'APT',cosmos:'ATOM',filecoin:'FIL',algorand:'ALGO',zcash:'ZEC','jupiter-exchange-solana':'JUP',bonk:'BONK',pepe:'PEPE',bittensor:'TAO',ondo:'ONDO','ethereum-classic':'ETC',monero:'XMR',binancecoin:'BNB',hedera:'HBAR','internet-computer':'ICP',vechain:'VET','render-token':'RENDER',injective:'INJ',sei:'SEI',mantle:'MNT',worldcoin:'WLD','the-graph':'GRT','pax-gold':'PAXG',eos:'EOS',polygon:'POL','polygon-ecosystem-token':'POL',dash:'DASH',floki:'FLOKI','official-trump':'TRUMP',ethena:'ENA','bitcoin-cash-sv':'BSV',cosmoshub:'ATOM',tezos:'XTZ',quant:'QNT',maker:'MKR','the-sandbox':'SAND',decentraland:'MANA','basic-attention-token':'BAT',pendle:'PENDLE','curve-dao-token':'CRV',cronos:'CRO','wrapped-bitcoin':'WBTC','lido-dao':'LDO','fetch-ai':'FET','ondo-finance':'ONDO',kaspa:'KAS',eigenlayer:'EIGEN',dogwifcoin:'WIF',stacks:'STX','blockstack':'STX',ethena_usde:'USDE','ethena-usde':'USDE',paypal_usd:'PYUSD','paypal-usd':'PYUSD','tether-gold':'XAUT','euro-coin':'EURC',litecoin_cash:'LCC'}
function parseBook(raw){
 if(!Array.isArray(raw?.asks)||!Array.isArray(raw.bids))return null
 const sort=(rows,dir)=>rows.map(([p,q])=>[+p,+q]).filter(([p,q])=>Number.isFinite(p*q)&&p>0&&q>0).sort((a,b)=>dir*(a[0]-b[0]))
 const asks=sort(raw.asks,1),bids=sort(raw.bids,-1)
 if(!bids.length||!asks.length||asks[0][0]<bids[0][0])return null
 return {asks,bids,at:Date.now()}
}
function depthCheck(book,usd,fee=0){
 if(!book||!Number.isFinite(usd)||usd<=0||!(fee>=0&&fee<1))return null
 let dollars=usd/(1+fee),tokens=0
 for(const [p,q] of book.asks){
 const cost=Math.min(dollars,p*q)
 tokens+=cost/p;dollars-=cost
 if(dollars<=usd*1e-12)break
 }
 if(dollars>usd*1e-12)return {partial:'ask'}
 let remain=tokens,gross=0
 for(const [p,q] of book.bids){
 const count=Math.min(remain,q)
 gross+=count*p;remain-=count
 if(remain<=tokens*1e-12)break
 }
 if(remain>tokens*1e-12)return {partial:'bid'}
 const net=gross*(1-fee)
 return {tokens,net,loss:usd-net,buy:usd/(1+fee)/tokens,sell:gross/tokens,fees:fee*(usd/(1+fee)+gross)}
}
function drawdown(series){
 let high=0,worst=0
 for(const n of series){if(!Number.isFinite(n)||n<=0)continue;high=Math.max(high,n);worst=Math.max(worst,1-n/high)}
 return high?worst:null
}
if(typeof module!=='undefined')module.exports={parseBook,depthCheck,drawdown}

async function alternateRates(){
 const r=await priceSources()
 const token=s=>({usd:1/Number(r[s]),brl:Number(r.BRL)/Number(r[s])})
 if(!(r.BRL>0&&r.SOL>0&&r.USDC>0))throw Error('rates')
 return {provider:'Coinbase',solana:token('SOL'),'usd-coin':token('USDC')}
}
async function alternateHistory(id,days){
 const key=products[id]
 if(!key)throw Error('symbol')
 const width={1:5,7:30,30:60}[days]
 const j=await json('https://api.kraken.com/0/public/OHLC?pair='+key+'USD&interval='+width)
 const rows=Object.values(j.result||{}).find(Array.isArray)
 if(!rows)throw Error('history')
 const start=Date.now()-days*86400000
 const points=rows.filter(x=>x[0]*1000>=start&&+x[4]>0).map(r=>({time:r[0]*1000,price:+r[4]}))
 if(points.length<2||points[0].time>start+width*120000)throw Error('incomplete')
 return points
}
