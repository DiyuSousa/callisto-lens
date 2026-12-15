let historySource="CoinGecko",featured=null,solRef=null,days=7,trail=[],chartId=0,phase='',hoverIndex=-1,bookId=0,bookRows=[],bookPending=false,bookCurrency='BRL',bookAsset=null
const hasBooks=x=>x&&Object.hasOwn(products,x.id)&&products[x.id]===x.symbol
const denom=()=>$('denom').value
function syncWorld(rows){
 solRef=rows.find(x=>x.id==='solana')||solRef
 const found=rows.find(x=>x.id===featured?.id)
 if(!featured)focusCoin(solRef||rows[0])
 else if(found){
 featured=found
 if(days===7&&phase==='fallback')fromSpark()
 }
}
function focusCoin(x){
 if(!x)return
 if(featured?.id===x.id&&trail.length){featured=x;paintWorld();return}
 if(featured?.id!==x.id)hideBooks()
 featured=x;days=7;newTrail()
}
function fromSpark(){
 trail=(featured.line||[]).map((price,i)=>({price,time:null})).filter(p=>p.price>0)
 phase=trail.length?'fallback':'empty'
}
async function newTrail(){
 if(!featured)return
 const id=++chartId,token=featured.id
 historySource='CoinGecko';phase='busy';trail=[];hoverIndex=-1
 if(days===7)fromSpark()
 paintWorld()
 try{
 if(token.startsWith('unknown-'))throw Error('unmapped')
 const r=await json(cgRoot+'coins/'+encodeURIComponent(token)+'/market_chart?vs_currency=usd&days='+days)
 if(id!==chartId)return
 const pts=r.prices.filter(([time,price])=>validN(time)&&price>0).map(([time,price])=>({time,price}))
 if(pts.length<2)throw Error()
 trail=pts;phase='ok'
 }catch{
 if(id!==chartId)return
 if(days===7&&featured.line?.length)fromSpark()
 else try{
 const pts=await alternateHistory(token,days)
 if(id!==chartId)return
 historySource='Kraken';trail=pts;phase='ok'
 }catch{if(id!==chartId)return;phase='empty'}
 }
 paintWorld()
}
function svgNode(host,name,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',name)
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
 host.append(el);return el
}
function drawTrace(){
 const host=$('trace');host.replaceChildren()
 host.setAttribute('aria-label',t('Histórico de preço. Use as setas para explorar.','Price history. Use arrow keys to explore.'))
 const n=trail.length
 if(n<2){node(host,'small',phase==='empty'?missing():t('Buscando histórico…','Loading history…'));put('hoverRead','');return}
 const w=540,h=144,min=Math.min(...trail.map(p=>p.price)),max=Math.max(...trail.map(p=>p.price))
 const scale=i=>6+i/(n-1)*(w-13),height=v=>max===min?70:131-120*(v-min)/(max-min)
 const svg=svgNode(host,'svg',{viewBox:'0 0 '+w+' '+h,preserveAspectRatio:'none'})
 const color=trail[n-1].price>=trail[0].price?'#6df0ce':'#ff95aa'
 const grad=svgNode(svgNode(svg,'defs',{}),'linearGradient',{id:'tint',x1:0,y1:0,x2:0,y2:1})
 for(const [offset,opacity] of [[0,.36],[1,0]])svgNode(grad,'stop',{offset,'stop-color':color,'stop-opacity':opacity})
 for(let y=12;y<144;y+=40)svgNode(svg,'path',{d:'M5 '+y+'H535',stroke:'#ffffff24','stroke-dasharray':'3 5'})
 const d=trail.map((p,i)=>(i?'L':'M')+scale(i).toFixed(2)+' '+height(p.price).toFixed(2)).join('')
 svgNode(svg,'path',{d:d+'L533 144L6 144Z',fill:'url(#tint)'})
 svgNode(svg,'path',{d,fill:'none',stroke:color,'stroke-width':2.3,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'})
 const guide=svgNode(svg,'path',{stroke:'#b9f3de90','stroke-dasharray':'4 3'})
 const point=svgNode(svg,'circle',{r:5,fill:color,stroke:'#08322c','stroke-width':2})
 const display=i=>{
 i=Math.max(0,Math.min(n-1,i));hoverIndex=i
 const p=trail[i],x=scale(i),y=height(p.price)
 point.setAttribute('cx',x);point.setAttribute('cy',y);guide.setAttribute('d','M'+x+' '+y+'V144')
 put('hoverRead',(p.time?new Date(p.time).toLocaleString(loc(),{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):t('Amostra ','Sample ')+(i+1))+' · '+cash(p.price))
 }
 host.onpointermove=e=>{const r=host.getBoundingClientRect();display(Math.round((e.clientX-r.left)/r.width*(n-1)))}
 host.onpointerleave=()=>display(n-1)
 host.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();display(hoverIndex+(e.key==='ArrowRight'?1:-1))}}
 display(n-1)
}
function paintWorld(){
 label('lead','Mercado cripto','Crypto markets')
 label('brief','Explore as moedas abaixo ou compare o custo de comprar e revender nas corretoras.','Explore assets below or compare the cost of buying and selling on exchanges.')
 label('startSol','Analisar SOL','Analyze SOL')
 label('navWorld','Mercados','Markets');label('navDepth','Comparar corretoras','Compare exchanges');label('navSol','Analisar','Scan')
 label('hideSim','Fechar','Close')
 $('periods').querySelectorAll('button').forEach(b=>{b.classList.toggle('active',Number(b.dataset.period)===days);b.setAttribute('aria-pressed',Number(b.dataset.period)===days)})
 const x=featured
 $('pulse').replaceChildren()
 if(!x){put('featuredName',boardError?t('Dados indisponíveis','No data'):t('Buscando mercado…','Loading market…'));return}
 $('toExchange').hidden=!hasBooks(x)
 put('toExchange',x.symbol+t(' nas corretoras',' on exchanges'))
 put('featuredName',x.name+' · '+x.symbol)
 put('featuredPrice',cash(x.price))
 const move=trail.length>1?(trail.at(-1).price/trail[0].price-1)*100:null
 put('featuredChange',validN(move)?delta(move)+' · '+(days===1?'24h':days+'d'):'')
 $('featuredChange').className=move<0?'down':'up'
 const source=$('chartSource');source.replaceChildren()
 if(x.alt)external(source,'https://www.coinlore.com/','CoinLore')
 else credit(source,'CoinGecko',t('Dados por','Data provided by'),'https://www.coingecko.com/en/coins/'+encodeURIComponent(x.id))
 if(x.alt&&historySource==='CoinGecko'&&trail.length){source.append(' · ');credit(source,'CoinGecko',t('Gráfico por','Chart by'))}
 if(historySource==='Kraken')source.append(t(' • Gráfico Kraken',' • Kraken chart'))
 source.append(' · '+(denom()==='BRL'?t('Câmbio Coinbase','Coinbase FX'): 'USD')+' · '+(validN(x.updated)?new Date(x.updated).toLocaleTimeString(loc()):'—'))
 if(Date.now()-x.updated>180000)source.append(t(' • Preço antigo',' • Stale price'))
 drawTrace()
 for(const [k,v] of [[t('Variação • 24h','Change • 24h'),delta(x.change)],[t('Volume • 24h','Volume • 24h'),cash(x.vol,true)],[t('Mínima • 24h','24h low'),cash(x.low)],[t('Máxima • 24h','24h high'),cash(x.high)]]){
 const el=node($('pulse'),'div');node(el,'small',k);node(el,'b',v)
 }
 if(!$('simulation').hidden&&!$('simulation').querySelector('.inputs').hidden)paintBooks()
}
function hideBooks(){bookId++;bookRows=[];bookPending=false;$('simulation').hidden=true}
function openBooks(){
 if(!featured||!hasBooks(featured)){
 if(!solRef){$('radar').scrollIntoView();return}
 if(!featured)focusCoin(solRef)
 else{
 hideBooks();$('simulation').hidden=false
 put('simTitle',featured.symbol+t(' • Par não mapeado',' • Pair not mapped'))
 put('simNote',t('Selecione uma moeda com par em dólar, como BTC, ETH ou SOL.','Select a supported USD pair such as BTC, ETH or SOL.'))
 $('simulation').querySelector('.inputs').hidden=true
 $('simulation').querySelector('details').hidden=true
 $('venues').replaceChildren()
 put('bookStatus','');$('simulation').scrollIntoView();return
 }
 }
 $('simulation').querySelector('.inputs').hidden=false;$('simulation').querySelector('details').hidden=false;bookAsset=featured;bookCurrency=denom();$('simulation').hidden=false
 refreshBooks();$('simulation').scrollIntoView({block:'start'})
}
async function refreshBooks(){
 const id=++bookId,s=products[bookAsset.id]
 bookPending=true;bookRows=[];paintBooks()
 const endpoints=[['Coinbase','https://api.exchange.coinbase.com/products/'+s+'-USD/book?level=2'],['Kraken','https://api.kraken.com/0/public/Depth?pair='+s+'USD&count=100']]
 const r=await Promise.all(endpoints.map(async ([name,url])=>{
 try{
 const j=await json(url)
 const b=parseBook(j.result?Object.values(j.result)[0]:j)
 return {name,b}
 }catch{return {name,b:null}}
 }))
 if(id!==bookId)return
 bookPending=false;bookRows=r;paintBooks()
 setTimeout(()=>{if(id===bookId)paintBooks()},61000)
}
function paintBooks(){
 const x=bookAsset
 if(!x)return
 put('simTitle',x.name+t(' • Compra e revenda',' • Buy and resell'))
 label('simNote','Usamos as ofertas públicas em dólar para estimar uma compra e a venda imediata da mesma quantidade. Nenhuma ordem é enviada.','We use public USD orders to estimate buying and immediately reselling the same quantity. No orders are placed.')
 put('sizeText',t('Valor em ','Budget in ')+bookCurrency)
 label('feeText','Taxa por operação','Fee per trade')
 label('getBooks','Atualizar ofertas','Refresh orders')
 label('bookHelp','De onde vem a diferença?','Why is there a gap?')
 label('bookExplanation','Compramos primeiro pelas menores ofertas de venda e revendemos pelas maiores ofertas de compra. Pedidos grandes podem passar por vários preços. A taxa escolhida é hipotética e se aplica nas duas etapas. Câmbio, impostos e saques podem gerar outros custos. Os saldos e limites da sua conta não são verificados.','The model buys at the lowest asks and resells into the highest bids. Large trades may cross multiple prices. The assumed fee applies on both sides. FX, tax and withdrawal costs may apply. We do not check account limits or balances.')
 const host=$('venues');host.replaceChildren()
 const amount=Number($('funds').value),rate=bookCurrency==='USD'?1:fxBRL,fee=+$('charge').value
 $('getBooks').disabled=bookPending
 if(!rate||amount<.01||amount>1e9||!Number.isFinite(amount)){put('bookStatus',!rate?t('Câmbio indisponível. Selecione USD no ranking.','FX unavailable. Select USD in Markets.'):t('Use um valor entre 0,01 e 1 bilhão.','Enter a value between 0.01 and 1 billion.'));return}
 if(bookPending){put('bookStatus',t('Consultando as corretoras…','Checking exchanges…'));return}
 const cost=value=>value>0&&value*rate<.005?'< '+cash(.01/rate,false,bookCurrency):cash(value,false,bookCurrency)
 const results=bookRows.map(({b,name})=>({b,name,r:depthCheck(b,amount/rate,fee)}))
 const stale=results.some(z=>z.b&&Date.now()-z.b.at>60000)
 for(const {name,b,r} of results){
 const card=node(host,'div');node(card,'h3',name+' · '+x.symbol+'/USD')
 if(!r||r.partial){node(card,'p',r?t('As ofertas consultadas não cobrem o valor inteiro.','Available orders do not cover this amount.'):t('Par ou ofertas indisponíveis.','Pair or offers unavailable.'),'bad');continue}
 node(card,'div','≈ '+cost(r.net),'value')
 node(card,'p',t('Diferença estimada ','Estimated gap ')+cost(r.loss)+' · '+pct(r.loss*rate/amount))
 node(card,'small',localNum(r.tokens,{maximumSignificantDigits:7})+' '+x.symbol+' · '+t('Taxas ','Fees ')+cost(r.fees))
 node(card,'small',t('Preço médio de compra ','Average buy ')+cost(r.buy)+t(' · Venda ',' · Sell ')+cost(r.sell))
 node(card,'small',t('Consultado às ','Fetched at ')+timeOf(b.at))
 }
 const count=results.filter(z=>z.r&&!z.r.partial).length
 put('bookStatus',(stale?t('Ofertas com mais de 1 minuto. Atualize. ','Offers over 1 minute old. Refresh. '):'')+(count?(fee===0?t('Taxas desligadas. ','Fees excluded. '):'')+t('Os preços podem mudar antes de uma negociação.','Prices may change before execution.'):t('Nenhuma estimativa completa. Verifique o valor e a disponibilidade do par.','No full estimate. Check the amount and pair availability.')))
 $('bookStatus').className='hint'+(stale||!count?' bad':'')
}
$('getBooks').onclick=refreshBooks
$('hideSim').onclick=hideBooks
$('funds').oninput=$('charge').onchange=paintBooks
$('periods').onclick=e=>{if(e.target.dataset.period){days=Number(e.target.dataset.period);newTrail()}}
$('navWorld').onclick=()=>$('radar').scrollIntoView()
$('navDepth').onclick=openBooks
$('navSol').onclick=()=>document.querySelector('header').scrollIntoView()
$('startSol').onclick=()=>{launchToken(coins.SOL);if($('value').valueAsNumber>0)analyze()}
$('toExchange').onclick=openBooks;window.worldReady=true;paintWorld()
