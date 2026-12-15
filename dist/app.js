const $=id=>document.getElementById(id), put=(id,s)=>$(id).textContent=s
const coins={SOL:'So11111111111111111111111111111111111111112',JUP:'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',USDC:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'}
const sample={LUNAIR:[24000,.25],MOSS:[1200,.005],WAVE:[250000,12]}
let buying=true,units=false,en=true, live=false, selected='LUNAIR',data,seq=0,busy=false,err='',stamp
try{const pref=localStorage.getItem('lens.lang');if(pref)en=pref==='en'
 const currency=localStorage.getItem('lens.fiat')
 if(['BRL','USD'].includes(currency))for(const k of ['wFiat','currency','denom'])$(k).value=currency
}catch{}
const launchDemo=new URLSearchParams(location.search).get('demo')==='1'
if(launchDemo){en=true;for(const id of ['wFiat','currency','denom'])$(id).value='USD'}
const t=(pt,eng)=>en?eng:pt,loc=()=>t('pt-BR','en-US'),cur=()=>$('currency').value
const fmt=(v,d=2)=>v.toLocaleString(loc(),{style:'currency',currency:cur(),minimumFractionDigits:d,maximumFractionDigits:d})
const pct=v=>(v>0&&v<.0001?'<0.01%':v.toLocaleString(loc(),{style:'percent',maximumFractionDigits:2}))
const label=(id,a,b)=>put(id,t(a,b))
function ui(){
 document.documentElement.lang=loc()
 label('lang','EN','PT');label('help','Como funciona','How it works');explainSources();put('how',$('help').textContent)
 label('heading','Análise de token','Token analysis')
 label('subtitle','Simule a venda de um token da Solana sem conectar sua carteira.','Model a Solana token sale without connecting a wallet.')
 label('demo','Exemplo','Example');label('live','Mercado','Market')
 label('position','O que você quer vender?','What would you sell?');label('assetLabel',live?'Token na Solana':'Token fictício',live?'Solana token':'Fictional token')
 label('amountLabel',units?'Quantidade de tokens':'Valor atual dos tokens',units?'Token quantity':'Current token value');label('unit',units?'Usar valor':'Usar tokens',units?'Enter value':'Enter tokens')
 label('feeLabel','Taxa de venda simulada','Assumed selling fee')
 label('net','Você poderia receber','You could receive')
 label('notice','Simulação • Não é uma previsão','Illustrative scenarios only')
 label('question','E se alguém vendesse antes de você?','What if someone sold before you?')
 label('breakdown','Ver detalhes do cálculo','Show calculation details')
 label('basis','Por que o valor muda? Uma venda pode baixar o preço da moeda. Aqui, supomos que ninguém compre entre essa venda e a sua. Na prática, o resultado pode ser diferente.','Why does the amount change? A sale can lower the price. We assume nobody buys between that sale and yours. Actual results may differ.')
 label('disclaimer','A venda pode não ser possível. A estimativa exclui taxas de rede, impostos e custos para converter o valor em dinheiro.','A sale may not be possible. Estimates exclude network fees, taxes and cash conversion costs.')
 $('method').replaceChildren()
 for(const pair of [
 ['Informe quanto seus tokens já valem. A simulação estima uma venda única. No modo Exemplo, todos os ativos e preços são fictícios.','Enter the current value of tokens you already hold. This models one sale. All Example assets and prices are fictional.'],
 ['O simulador de venda prioriza a CoinGecko e usa um dos pares com maior liquidez encontrados para o token na Solana. A cotação em reais usa o câmbio implícito do SOL.','The sale model prioritizes CoinGecko and uses a high-liquidity pool for the Solana mint. The BRL exchange rate is implied by SOL prices.'],
 ['Supomos reservas iguais em valor e produto constante. Se cada lado vale R e sua venda após a taxa vale V, a estimativa é R × V ÷ (R + V). A diferença inclui taxa e impacto no preço.','We assume equal-value reserves and constant product. With R on each side and V after the fee, proceeds are R × V ÷ (R + V). The gap includes the fee and price impact.'],
 ['Liquidez concentrada, preços divergentes, restrições do token e rotas entre pools podem mudar muito o resultado. Não é uma cotação executável nem uma verificação de segurança.','Concentrated liquidity, different pool prices, token restrictions and routing can change results substantially. This is neither an executable quote nor a safety check.']]){
 let p=document.createElement('p');p.textContent=t(...pair);$('method').append(p)}
 $('mint').placeholder=t('Cole o endereço do token','Paste a token mint address')
 $('demo').classList.toggle('active',!live);$('live').classList.toggle('active',live)
 $('choices').replaceChildren()
 for(const k of buying?['SOL','JUP','+']:live?[...Object.keys(coins),'+']:Object.keys(sample)){
 let b=document.createElement('button');b.textContent=k==='+'?t('Outro','Other'):k;b.classList.toggle('active',selected===k);b.onclick=()=>{selected=k;clearData();ui();if(k==='+')$('mint').focus()};$('choices').append(b)}
 $('custom').hidden=selected!=='+';$('currency').title=t('Moeda dos resultados','Output currency');render()
}
function clearData(){if(typeof disposeIntel==="function")disposeIntel();resetBuy();seq++;data=null;busy=false;err=''}
function mode(m){if(!buying&&live===m)return;buying=false;live=m;if(units)$('value').value='1000';units=false;selected=m?'SOL':'LUNAIR';clearData();ui()}
$('unit').onclick=()=>{
 if(data){
 const px=data.price*(cur()==='BRL'?data.fx:1)
 $('value').value=Number((+$('value').value*(units?px:1/px)).toPrecision(10))
 }
 units=!units;ui()
}
$('demo').onclick=()=>mode(false);$('live').onclick=()=>mode(true)
$('help').onclick=()=>$('info').showModal();$('lang').onclick=()=>{en=!en;ui()}
$('mint').oninput=()=>{clearData();render()}
for(const k of ['currency','value','fee'])$(k).oninput=()=>{if(buying)clearData();err='';render()}
function draw(a,d,f){
 const y=v=>138-119*(1-estimate(v,d,f).impact)
 const points=Array.from({length:101},(_,i)=>[48+i*4.4,y(a*(.01+i*.0299))])
 const line='M'+points.map(([x,z])=>x+','+z).join(' L'),x=48+440*.99/2.99
 const txt=(u,v,s,c='#a8c8c6',anchor='start')=>'<text x="'+u+'" y="'+v+'" font-size="13" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>'
 $('plot').innerHTML='<div class="mini">'+t('Quanto você manteria se vendesse mais ou menos?','How much could you keep at different sale sizes?')+'</div><svg class="chart" aria-hidden="true" viewBox="0 0 510 166"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#48ebbd" stop-opacity=".38"/><stop offset="1" stop-color="#48ebbd" stop-opacity=".01"/></linearGradient></defs>'+[0,50,100].map(n=>'<path d="M48 '+(138-1.19*n)+'h440" stroke="#ffffff24" stroke-dasharray="4 4"/>'+txt(40,142-1.19*n,n+'%',undefined,'end')).join('')+'<path d="'+line+' L488 138 H48Z" fill="url(#shade)"/><path d="'+line+'" fill="none" stroke="#71f0c7" stroke-width="3"/><path d="M'+x+' '+y(a)+'V138" stroke="#bcffe9" stroke-dasharray="4 4"/><circle cx="'+x+'" cy="'+y(a)+'" r="6" fill="#80ffd1" stroke="#fff" stroke-width="2"/>'+txt(48,159,'0.01×')+txt(x,159,t('Sua venda','Your sale'),'#91ffe0','middle')+txt(341,159,'2×')+txt(488,159,'3×',undefined,'end')+'</svg>'
}
function render(){
 setScreen();if(buying){drawBuy();return}
 const input=+$('value').value,f=+$('fee').value,valid=input>0&&input<=1e15
 if(!live){const [depth,price]=sample[selected];data={symbol:selected,depth,price,fx:5,source:''}}
 $('run').disabled=busy;put('run',busy?t('Consultando…','Checking…'):live?t('Consultar mercado','Check market'):t('Usar dados de mercado','Use market data'))
 let message=!valid?t('Insira um número positivo de até 15 dígitos.','Enter a positive number up to 15 digits.'):err==='mint'?t('Endereço inválido. Cole um mint Solana de 32 bytes.','Invalid address. Paste a 32-byte Solana mint.'):err==='pool'?t('Nenhum par com liquidez disponível. Tente outro token.','No liquid pool available. Try a different token.'):err?t('Dados indisponíveis. Confira a conexão ou tente novamente mais tarde.','Data unavailable. Check your connection or retry later.'):live?(data?t('Consulta às ','Fetched at ')+stamp.toLocaleTimeString(loc())+' · '+data.source:t('Somente leitura. Nenhuma transação.','Read only. No transactions.')):t('Exemplo com dados fictícios. Altere o valor ou o token para comparar.','Fictional data. Change the amount or token to compare.')
 put('status',message);if(live&&data)sourceText($('status'));
 for(const name of ['saleCredit','stressCredit'])marketCredit($(name),live&&valid?data:null);$('status').className=err||!valid?'error':'';$('fresh').replaceChildren()
 put('badge',live?t('Mercado','Market'):t('Exemplo','Example'))
 showFactors()
 $('details').hidden=$('stress').hidden=!data||!valid
 if(!data||!valid){
 put('gap','');put('split','');put('big','—');put('difference',busy?t('Buscando preço e liquidez…','Fetching price and liquidity…'):t('Aguardando dados válidos','Waiting for valid inputs'))
 put('plot',t('Escolha uma moeda e consulte o mercado para ver a estimativa.','Select a token and check the market for an estimate.'));put('stats','');return}
 const rate=cur()==='BRL'?data.fx:1,px=data.price*rate,a=units?input*px:input,d=data.depth*rate,r=estimate(a,d,f)
 if(live){
 let link=document.createElement('a');link.href='https://solscan.io/token/'+data.mint;link.target='_blank';link.rel='noopener';link.textContent=data.symbol+''
 let pool=document.createElement('a');pool.href='https://www.geckoterminal.com/solana/pools/'+data.pool;pool.target='_blank';pool.rel='noopener';pool.textContent='Pool'
 $('fresh').append(link,' · ',pool,' · '+t('Preço de referência ','Reference price ')+fmt(data.price*rate,Math.min(12,Math.max(2,3-Math.floor(Math.log10(data.price*rate))))))}
 put('big',r.received<.005?'< '+fmt(.01):fmt(r.received));put('difference',(a/px).toLocaleString(loc(),{maximumSignificantDigits:6})+' '+data.symbol+' ≈ '+fmt(a)+t(' antes da venda',' before selling'))
 put('gap',fmt(r.loss)+t(' a menos que o valor inicial',' below the starting value'))
 put('split',t('Taxa ','Fee ')+fmt(a*f)+t('  ·  Impacto no preço ','  ·  Price impact ')+fmt(Math.max(0,r.loss-a*f))+t('  ·  Total ','  ·  Total ')+fmt(r.loss))
 draw(a,d,f)
 $('stats').innerHTML=[[t('Recuperação estimada','Est. recovery'),pct(1-r.impact)],[t('Custo estimado','Est. cost'),pct(r.impact)],[t('Liquidez total','Pool liquidity'),fmt(d,0)]].map(([l,v])=>'<div><span>'+l+'</span>'+v+'</div>').join('')
 const money=v=>v<.005?'< '+fmt(.01):fmt(v,Number.isInteger(v)?0:2)
 put('hint',t('Imagine que você tenha ','Imagine you hold ')+money(a)+t(' nessa moeda. Compare quatro cenários independentes.',' worth of this token. Compare four separate scenarios.'))
 const table=$('rows')
 table.replaceChildren()
 const head=table.createTHead().insertRow()
 for(const title of [t('Cenário','Scenario'),t('Você poderia receber','You could receive')]){
   const th=document.createElement('th');th.scope='col';th.textContent=title;head.append(th)
 }
 const body=table.createTBody()
 for(const n of [0,1,5,10]){
   const tr=body.insertRow(),amount=estimate(a,d,f,n).received
   tr.insertCell().textContent=n?t('Se alguém vendesse ','If someone sold ')+money(a*n)+t(' antes',' first'):t('Se você vendesse primeiro','If you sold first')
   tr.insertCell().textContent=amount<.005?money(amount):'≈ '+fmt(amount)
 }
}
const shortCache=new Map()
async function json(url){
 const ttl=url.includes('/market_chart?')?120000:url.includes('coins/markets?')||url.includes('/simple/price?')?35000:0
 const old=shortCache.get(url)
 if(ttl&&old&&Date.now()-old.at<ttl)return old.val
 const res=await fetch(url,{signal:AbortSignal.timeout(10500),credentials:'omit'})
 if(!res.ok){
  if(res.status===400&&/swap-base-in|swap\/v2\/order/.test(url)){
   const b=await res.json().catch(()=>null)
   if(['COULD_NOT_FIND_ANY_ROUTE','NO_ROUTES_FOUND','ROUTE_NOT_FOUND','NO_ROUTE'].includes(b?.errorCode||b?.msg||b?.code))throw Error('route')
  }
  throw Error(String(res.status))
 }
 const val=await res.json()
 if(ttl){if(shortCache.size>40)shortCache.clear();shortCache.set(url,{at:Date.now(),val})}
 return val
}
async function market(mint){
 const cg='https://api.coingecko.com/api/v3/',path='networks/solana/tokens/'+mint+'/pools'
 const coin={SOL:'solana',USDC:'usd-coin',JUP:'jupiter-exchange-solana'}[selected]
 const rates=json(cg+'simple/price?ids=solana,usd-coin'+(coin&&coin!=='solana'&&coin!=='usd-coin'?','+coin:'')+'&vs_currencies=usd,brl&include_24hr_change=true').catch(alternateRates)
 async function pools(url,source){
 const j=await json(url)
 return j.data.map(p=>{const v=p.attributes,isBase=p.relationships.base_token.data.id==='solana_'+mint
 return {...activity(v.volume_usd?.h24,v.transactions?.h24,v.price_change_percentage?.h24,isBase),source,pool:v.address,symbol:v.name.split(' / ')[isBase?0:1]?.split(' ')[0]||mint.slice(0,6),depth:+v.reserve_in_usd,price:+(isBase?v.base_token_price_usd:v.quote_token_price_usd)}})}
 async function dex(){const j=await json('https://api.dexscreener.com/token-pairs/v1/solana/'+mint)
 return j.filter(p=>p.baseToken.address===mint).map(p=>({...activity(p.volume?.h24,p.txns?.h24,p.priceChange?.h24,true),source:'DEX Screener',pool:p.pairAddress,symbol:p.baseToken.symbol,depth:+p.liquidity?.usd,price:+p.priceUsd}))}
 const [fx,list]=await Promise.all([rates,pools(cg+'onchain/'+path,'CoinGecko').catch(()=>pools('https://api.geckoterminal.com/api/v2/'+path,'GeckoTerminal')).catch(dex)])
 const best=list.filter(p=>Number.isFinite(p.depth)&&Number.isFinite(p.price)&&p.depth>0&&p.price>0&&mintOK(p.pool)).sort((a,b)=>b.depth-a.depth)[0]
 if(!best)throw Error('pool')
 let globalChange=fx[coin]?.usd_24h_change,price=fx[coin]?.usd,exchange=fx.solana?.brl/fx.solana?.usd
 if(!coin){let direct=await json(cg+'simple/token_price/solana?contract_addresses='+mint+'&vs_currencies=usd&include_24hr_change=true').catch(()=>null);price=direct?.[mint]?.usd;globalChange=direct?.[mint]?.usd_24h_change}
 const provider=fx.provider||'CoinGecko'
 if(!Number.isFinite(exchange)||exchange<=0)throw Error('fx')
 return {...best,poolSource:best.source,provider,priceLabel:price?(coin?provider:'CoinGecko'):best.source,usdc:fx['usd-coin']?.usd,coin,globalChange,mint,fx:exchange,price:price||best.price,source:best.source===provider?provider:provider+' + '+best.source}
}
$('run').onclick=async()=>{
 if(buying){analyze();return}
 if(!live){mode(true);return}
 clearData();let id=seq,mint=coins[selected]||$('mint').value.trim()
 if(!mintOK(mint)){err='mint';render();return}
 busy=true;render()
 try{const result=await market(mint);if(seq!==id)return;data=result;stamp=new Date();data.loading=true;loadRisk(data,id)}
 catch(e){if(seq!==id)return;err=e.message==='pool'?'pool':'data'}
 busy=false;render()
}

// Preserve the exact base-unit quantity when bringing a holding into the model.
function modelHolding(a){
 const raw=String(a.raw).padStart(a.dec+1,'0')
 const amount=a.dec?(raw.slice(0,-a.dec)+'.'+raw.slice(-a.dec)).replace(/0+$/,'').replace(/\.$/,''):raw
 buying=false;live=true;units=true
 selected=a.mint===coins.SOL?'SOL':a.mint===coins.JUP?'JUP':'+'
 $('mint').value=a.mint
 $('value').value=amount
 $('currency').value=$('wFiat').value
 clearData();ui();gotoLens('scan')
 $('tradeArea').scrollIntoView({block:'start'})
 if(+amount>0&&+amount<=1e15)$('run').click()
}
