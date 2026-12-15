const cgRoot='https://api.coingecko.com/api/v3/',jupRoot='https://api.jup.ag/tokens/v2/'
let board='global',boardRows=[],boardAt=0,boardId=0,autoPrices=true,fxBRL=null,baseRates={},selection=null,boardError=false,boardBusy=false,searchTerm='',detailId=0
const code=s=>String(s||'').toUpperCase().slice(0,18)
const shortAddr=a=>a.slice(0,5)+'…'+a.slice(-5)
const validN=v=>typeof v==='number'&&Number.isFinite(v)
const localNum=(v,o={})=>validN(v)?v.toLocaleString(loc(),o):'—'
const delta=v=>localNum(v,{signDisplay:'exceptZero',maximumFractionDigits:2})+(validN(v)?'%':'')
function cash(v,small=false,den=$('denom').value){
 if(!validN(v)||den==='BRL'&&!fxBRL)return '—'
 const n=den==='BRL'?v*fxBRL:v
 return localNum(n,{style:'currency',currency:den,...(small?{notation:'compact',maximumFractionDigits:2}:n&&Math.abs(n)<1?{maximumSignificantDigits:5}:{maximumFractionDigits:2})})
}
function cleanCoin(x){
 return {id:x.id,name:x.name,symbol:code(x.symbol),icon:x.image,price:x.current_price,change:x.price_change_percentage_24h,cap:x.market_cap,vol:x.total_volume,rank:x.market_cap_rank,line:x.sparkline_in_7d?.price,updated:Date.parse(x.last_updated),high:x.high_24h,low:x.low_24h,mint:x.id==='solana'?coins.SOL:x.id==='usd-coin'?coins.USDC:x.id==='jupiter-exchange-solana'?coins.JUP:null}
}
function cleanSol(x){
 const h=x.stats24h||{}
 return {id:x.id,mint:x.id,name:x.name,symbol:code(x.symbol),icon:x.icon,price:x.usdPrice,change:h.priceChange,cap:x.mcap,vol:validN(h.buyVolume)||validN(h.sellVolume)?(h.buyVolume||0)+(h.sellVolume||0):null,depth:x.liquidity,updated:Date.parse(x.updatedAt)}
}
function graph(host,line){
 if(!line?.length){host.textContent='—';return}
 const pts=line.filter(validN),min=Math.min(...pts),max=Math.max(...pts)
 if(pts.length<2)return
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'polyline')
 svg.setAttribute('viewBox','0 0 110 35')
 path.setAttribute('points',pts.map((v,i)=>[i*109/(pts.length-1),32-29*(v-min)/(max-min||1)].join(',')).join(' '))
 path.setAttribute('fill','none');path.setAttribute('stroke',pts.at(-1)>=pts[0]?'#57dfbd':'#ff8492');path.setAttribute('stroke-width','1.8')
 svg.append(path);host.append(svg)
}
function paintBoard(){
 const sol=board==='sol',list=$('list')
 label('marketHead','Explore o mercado','Explore markets')
 label('jumpTrade','Analisar uma moeda','Analyze a token')
 label('backMarket','Voltar ao mercado','Back to markets')
 label('globalTab','Top 30 global','Global top 30');label('solTab','Solana • 30','Solana • 30')
 label('marketRefresh','Atualizar','Refresh');label('searchGo','Buscar','Search')
 label('findToken','Buscar por nome ou símbolo','Find by name or symbol')
 $('lookup').placeholder=t('Nome, símbolo ou endereço Solana','Name, ticker or Solana mint')
 $('lookup').setAttribute('aria-label',$('lookup').placeholder)
 $('globalTab').classList.toggle('on',!sol);$('solTab').classList.toggle('on',sol)
 put('tick',autoPrices?t('Pausar • 60 s','Pause • 60 s'):t('Retomar • 60 s','Resume • 60 s'))
 const src=sol?'Jupiter':boardRows[0]?.alt?'CoinLore':'CoinGecko'
 let title=searchTerm?t('Resultados','Results'):sol?t('Por volume em 24 h','By 24h volume'):t('Por valor de mercado','By market cap')
 const age=boardAt?Date.now()-boardAt:0
 put('marketInfo',(boardRows.length?src+' · ':'')+title+(boardAt?' · '+timeOf(boardAt):'')+(boardBusy?t(' · Buscando…',' · Loading…'):boardError?t(' · Falha ao atualizar',' · Update failed'):!boardRows.length?t(' · Sem resultados',' · No matches'):'')+(age>120000?t(' · Dados antigos',' · Stale'):'')+(!fxBRL&&$('denom').value==='BRL'?t(' · Câmbio indisponível, use USD',' · FX unavailable, use USD'):''))
 if(boardRows.length&&src==='CoinGecko'){
  const info=$('marketInfo'),more=info.textContent.slice(src.length)
  info.replaceChildren();credit(info,src,t('Dados por','Data provided by'));info.append(more)
 }
 if(boardRows.length&&fxBRL&&$('denom').value==='BRL')$('marketInfo').append(t(' · Câmbio Coinbase',' · Coinbase FX'))
 const old=list.scrollTop
 list.replaceChildren()
 const head=node(list,'div',null,'coin hd')
 for(const x of ['#',t('Moeda','Asset'),t('Preço','Price'),'24h',t('Volume 24h','24h volume'),t('Valor de mercado','Market cap'),sol?t('Liquidez','Liquidity'):t('7 dias','7 days')])node(head,'span',x)
 boardRows.forEach((x,i)=>{
 const row=node(list,'button',null,'coin'+(selection?.id===x.id?' picked':''))
 node(row,'span',x.rank||i+1)
 const title=node(row,'span',null,'title')
 if(typeof x.icon==='string'&&/^https:\/\/[a-zA-Z0-9.-]+\//.test(x.icon)&&/^(coin-images\.coingecko\.com|assets\.coingecko\.com|img\.jup\.ag|static\.jup\.ag)$/.test(new URL(x.icon).hostname)){
 const img=node(title,'img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();img.src=x.icon
 }else node(title,'b',x.symbol.slice(0,1),'round')
 const name=node(title,'span');node(name,'b',x.symbol);node(name,'small',x.name)
 node(row,'span',cash(x.price));node(row,'span',delta(x.change),x.change<0?'down':'up')
 node(row,'span',cash(x.vol,true));node(row,'span',cash(x.cap,true))
 if(sol)node(row,'span',cash(x.depth,true));else graph(node(row,'span'),x.line)
 row.onclick=()=>pick(x)
 })
 list.scrollTop=old
 if(window.worldReady)paintWorld()
}
async function priceSources(){
 const r=await json('https://api.coinbase.com/v2/exchange-rates?currency=USD')
 return r.data.rates
}
async function listCoins(sol,term){
 if(sol){
 const url=term?'search?query='+encodeURIComponent(term):'toptraded/24h?limit=30'
 const r=await json(jupRoot+url)
 return r.filter(x=>mintOK(x.id)).slice(0,30).map(cleanSol)
 }
 let ids=''
 if(term){
 const found=await json(cgRoot+'search?query='+encodeURIComponent(term))
 const matches=found.coins.slice(0,20)
 if(!matches.length)return []
 ids='&ids='+encodeURIComponent(matches.map(c=>c.id).join(','))
 }
 let j
 try{j=await json(cgRoot+'coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=true'+ids)}
 catch(e){
 if(term)throw e
 const alt=await json('https://api.coinlore.net/api/tickers/?start=0&limit=30')
 const keyed=Object.entries(products)
 return alt.data.map(r=>{
 const symbol=code(r.symbol),id=keyed.find(([k,v])=>v===symbol&&[r.nameid,r.name.toLowerCase().replaceAll(' ','-')].includes(k))?.[0]||('unknown-'+r.id)
 return {id,name:r.name,symbol,price:+r.price_usd,change:+r.percent_change_24h,cap:+r.market_cap_usd,vol:+r.volume24,rank:r.rank,updated:alt.info?.time*1000,alt:true,mint:id==='solana'?coins.SOL:null}
 })
 }
 return j.slice(0,30).map(cleanCoin)
}
async function refreshBoard(reset=false){
 if(boardBusy&&!reset)return
 const id=++boardId
 if(reset){boardRows=[];boardAt=0;selection=null;detailId++;$('desk').hidden=true;$('list').scrollTop=0}
 boardBusy=true;boardError=false;paintBoard()
 const [a,b]=await Promise.allSettled([listCoins(board==='sol',searchTerm),priceSources()])
 if(id!==boardId)return
 baseRates=b.value||{};fxBRL=+baseRates.BRL||null
 if(a.status==='fulfilled'){boardRows=a.value;boardAt=Date.now()}
 else boardError=true
 boardBusy=false
 if(board==='global'&&!boardError&&window.worldReady)syncWorld(boardRows)
 if(selection){const found=boardRows.find(x=>x.id===selection.id);selection=found?{...found,mint:found.mint||selection.mint}:null;paintDesk()}
 paintBoard()
}
async function pick(x){
 const id=++detailId;selection=x;if(board==='global')focusCoin(x);paintBoard();paintDesk()
 $('desk').scrollIntoView({block:'nearest'})
 if(board==='global'&&!x.mint&&!x.id.startsWith('unknown-')){
 try{
 const r=await json(cgRoot+'coins/'+encodeURIComponent(x.id)+'?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false')
 if(id===detailId&&selection&&mintOK(r.platforms?.solana||'')){selection.mint=r.platforms.solana;paintDesk()}
 }catch{}
 }
}
function launchToken(mint){
 if(window.gotoLens)gotoLens('scan')
 selected=mint===coins.SOL?'SOL':mint===coins.JUP?'JUP':'+'
 $('mint').value=mint
 if(mint===coins.USDC){buying=false;live=true;units=false;selected='USDC';clearData();ui()}
 else startBuy()
 $('currency').value=$('denom').value;render();document.querySelector('header').scrollIntoView({block:'start'})
}
function paintDesk(){
 const el=$('desk'),x=selection;el.hidden=!x;el.replaceChildren();if(!x)return
 const top=node(el,'div',null,'spread')
 node(top,'h3',x.name+' · '+x.symbol+'   '+cash(x.price))
 const close=node(top,'button',t('Fechar','Close'));close.onclick=()=>{selection=null;detailId++;paintDesk();paintBoard()}
 node(el,'p',t('Volume 24h ','24h volume ')+cash(x.vol,true)+t('  ·  Valor de mercado ','  ·  Market cap ')+cash(x.cap,true)+' · 24h '+delta(x.change))
 if(validN(x.low))node(el,'p',t('Mínima e máxima em 24h ','24h low and high ')+cash(x.low)+' – '+cash(x.high))
 if(validN(x.updated))node(el,'p',t('Fonte atualizada às ','Source updated at ')+new Date(x.updated).toLocaleString(loc()),Date.now()-x.updated>300000?'warn':'')
 if(board==='global'&&!x.alt)credit(node(el,'div',null,'lens-origin'),'CoinGecko',t('Dados de mercado por','Market data by'))
 const cb=1/Number(baseRates[x.symbol])
 const known={bitcoin:'BTC',ethereum:'ETH',solana:'SOL','usd-coin':'USDC',tether:'USDT',ripple:'XRP',dogecoin:'DOGE',cardano:'ADA',chainlink:'LINK',litecoin:'LTC','avalanche-2':'AVAX','jupiter-exchange-solana':'JUP','bitcoin-cash':'BCH',polkadot:'DOT',stellar:'XLM',uniswap:'UNI'}
 if(board==='global'&&known[x.id]===x.symbol&&validN(cb)&&cb>0&&x.price>0)node(el,'p','Coinbase '+cash(cb)+(x.alt?' · CoinLore ':' · CoinGecko ')+cash(x.price)+t(' · Diferença ',' · Difference ')+delta((cb/x.price-1)*100))
 if(board==='global'){
 const more=node(el,'div',null,'pickMore')
 node(more,'button',t('Gráfico e riscos','Chart and risk')).onclick=()=>{focusCoin(x);$('world').scrollIntoView()}
 if(hasBooks(x))node(more,'button',t('Simular na corretora','Compare exchanges'),'on').onclick=()=>{focusCoin(x);openBooks()}
 const f=node(el,'div');f.id='focus'
 const metric=(title,note,desc)=>{const a=node(f,'div');node(a,'small',title);node(a,'b',note);node(a,'p',desc)}
 const down=drawdown(x.line||[])
 metric(t('Maior queda • 7 dias','Max drawdown • 7 days'),down==null?'—':pct(down),t('Da máxima até uma mínima posterior, pelos preços amostrados.','Largest drop from an earlier peak, using sampled prices.'))
 metric(t('Volume ÷ valor de mercado','Volume ÷ market cap'),x.cap>0&&validN(x.vol)?pct(x.vol/x.cap):'—',t('Mede o giro em 24 h. Não garante compradores.','24h turnover. It does not guarantee buyers.'))
 metric(t('Distância da máxima • 24h','Below 24h high'),x.high>0&&x.price>0?pct(Math.max(0,1-x.price/x.high)):'—',t('Diferença entre o preço atual e o maior preço do dia.','Gap between the current price and the 24h high.'))
 }
 if(x.mint){
 node(el,'p',t('Endereço na Solana • ','Solana mint • ')+x.mint)
 node(el,'button',x.mint===coins.USDC?t('Simular venda','Model a sale'):t('Analisar na Solana','Analyze on Solana'),'on').onclick=()=>launchToken(x.mint)
 }else node(el,'p',t('Dados globais. Para analisar uma troca, selecione um token na Solana e confira o endereço.','Global data. To check a swap, select a Solana token and verify its mint.'))
}
function searchBoard(){
 const term=$('lookup').value.trim()
 if(mintOK(term)){launchToken(term);return}
 if(term.length>60||term.split(/\s+/).length>=12){put('marketInfo',t('Informe apenas o nome, símbolo ou endereço público.','Use only a token name, symbol or public mint.'));return}
 searchTerm=term;refreshBoard(true)
}
$('globalTab').onclick=()=>{board='global';searchTerm=$('lookup').value='';refreshBoard(true)}
$('solTab').onclick=()=>{board='sol';searchTerm=$('lookup').value='';refreshBoard(true)}
$('searchGo').onclick=searchBoard
$('lookup').onkeydown=e=>{if(e.key==='Enter')searchBoard()}
$('findToken').onclick=()=>{gotoLens('markets');$('solTab').click();$('lookup').focus();$('radar').scrollIntoView()}
$('marketRefresh').onclick=()=>refreshBoard()
$('tick').onclick=()=>{autoPrices=!autoPrices;paintBoard();if(autoPrices)refreshBoard()}
$('denom').onchange=()=>{paintBoard();paintDesk()}
setInterval(()=>{if(!document.hidden&&!$('marketsView').hidden){if(autoPrices)refreshBoard();else paintBoard()}},60000)
paintBoard()

$('jumpTrade').onclick=()=>document.querySelector('header').scrollIntoView()
$('backMarket').onclick=()=>gotoLens('markets')
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('marketsView').hidden&&Date.now()-boardAt>60000){if(autoPrices)refreshBoard();else paintBoard()}})
