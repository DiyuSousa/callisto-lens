let review=null,watcher=null,watchBusy=false,historyPool=[],watchError=false,jupiterAt=0
const missing=()=>t('Indisponível','Unavailable')
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function node(parent,tag,text,css){
 const child=document.createElement(tag)
 if(text!=null)child.textContent=text
 if(css)child.className=css
 parent.append(child);return child
}
function external(parent,url,txt){
 const a=node(parent,'a',txt);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
}
function resetBuy(){
 clearInterval(watcher);watcher=null;review=null;historyPool=[];watchBusy=false;watchError=false
}
function setScreen(){
 document.body.classList.toggle('buying',buying)
 $('buy').classList.toggle('active',buying);$('live').classList.toggle('active',live&&!buying)
 for(const key of ['buy','live','demo'])$(key).setAttribute('aria-pressed',$(key).classList.contains('active'))
 label('buy','Compra','Buy model');label('live','Venda','Sale model')
 $('buyResult').hidden=!buying;$('result').hidden=buying;$('unit').hidden=buying
 $('fee').parentElement.hidden=buying;$('paths').hidden=$('checks').hidden=true
 if(!buying)return
 $('stress').hidden=true
 label('heading','Análise de token','Token analysis')
 label('subtitle','Compare a compra e a revenda em USDC na Solana. Sem conectar a carteira.','Compare a purchase and resale in USDC on Solana. No wallet required.')
 label('position','Simule uma compra','Simulate a purchase')
 label('assetLabel','Qual moeda você quer analisar?','Which token do you want to check?')
 label('amountLabel','Quanto você pretende gastar?','How much would you spend?')
 label('learn','O que influencia o valor que recebo?','What affects how much I get?')
 label('used','Como ler a comparação','Reading the comparison')
 label('scope','Esses dados descrevem um único par de negociação. As cotações podem passar por vários mercados.','These figures describe one trading pair. Quotes may cross several markets.')
 label('disclaimer','Estimativas sem execução. Custos de rede, conversão em dinheiro e impostos não estão incluídos.','Indicative quotes only. Network costs, cash conversion and taxes are excluded.')
}
function explain(){
 showFactors()
 if(!buying)return
 label('used','Como ler a comparação','Reading the comparison')
 label('scope','Volume e liquidez são de um único par. As cotações podem passar por vários mercados.','Volume and liquidity describe one pool. Quotes may cross multiple markets.')
 label('factor0','Compra. Convertemos seu valor para USDC pela CoinGecko ou pela Coinbase. Cada serviço informa quantos tokens você poderia receber.','Buy. We convert your budget to USDC using CoinGecko or Coinbase. Each provider quotes how many tokens you could receive.')
 label('factor1','Revenda. Pedimos ao mesmo serviço a cotação de volta para USDC. Quanto maior o valor em relação à liquidez disponível, maior pode ser a diferença.','Resale. We ask the same provider for a quote back to USDC. Larger orders relative to available liquidity may result in a wider gap.')
 label('factor2','Custos. A diferença pode incluir taxas da troca, movimento de preço e rotas diferentes. Não aplicamos a taxa manual do simulador.','Costs. The gap can include swap fees, price movement and different routes. We do not add the simulator’s manual fee.')
}
function startBuy(){
 if(units)$('value').value='1000'
 buying=true;units=false;live=true
 if(!['SOL','JUP','+'].includes(selected))selected='SOL'
 clearData();ui()
}
$('buy').onclick=startBuy
const helpSale=$('help').onclick
$('help').onclick=()=>{
 if(!buying)return helpSale()
 $('method').replaceChildren()
 for(const key of ['factor0','factor1','factor2'])node($('method'),'p',$(key).textContent)
 node($('method'),'p',t('A sua compra não ocorre na rede. A revenda usa o mercado observado, sem simular o efeito da primeira troca nas reservas. O resultado pode mudar em segundos.','No purchase occurs on chain. The reverse quote sees the observed market without adjusting reserves for the first swap. Results can change in seconds.'))
 $('info').showModal()
}
async function leg(name,from,to,amount,id){
 if(name==='Jupiter'){
 const when=Math.max(Date.now(),jupiterAt);jupiterAt=when+2250
 await pause(when-Date.now())
 }
 if(id!==seq)throw Error('cancel')
 const params=new URLSearchParams({inputMint:from,outputMint:to,amount:String(amount)})
 const url=name==='Jupiter'?'https://api.jup.ag/swap/v2/order?'+params:'https://transaction-v1.raydium.io/compute/swap-base-in?'+params+'&slippageBps=50&txVersion=V0'
 return parseSide(name,await json(url),from,to,amount)
}
async function routeCheck(name,q,id){
 const route=q.routes[name]={}
 try{
 route.buy=await leg(name,coins.USDC,q.mint,q.raw,id)
 if(id!==seq)return
 drawBuy()
 route.sell=await leg(name,q.mint,coins.USDC,route.buy.output,id)
 route.result=roundTripResult(q.raw,route.sell.output)
 }catch{route.failed=true}
 if(id===seq)drawBuy()
}
async function audit(q,id){
 try{
 const r=await json('https://api.rugcheck.xyz/v1/tokens/'+q.mint+'/report')
 if(r.mint&&r.mint!==q.mint)throw Error()
 q.audit=accountStats(r)
 }catch{q.audit=accountStats(null)}
 if(id===seq)drawBuy()
}
async function analyze(){
 clearData();const id=seq,mint=coins[selected]||$('mint').value.trim(),budget=+$('value').value
 if(!mintOK(mint)||mint===coins.USDC){err='mint';drawBuy();return}
 if(!Number.isFinite(budget)||budget<.01||budget>1e9){err='amount';drawBuy();return}
 const q=review={mint,budget,routes:{},name:coins[selected]?selected:mint.slice(0,6)+'…'}
 busy=true;drawBuy()
 const check=audit(q,id)
 try{
 let fx
 try{fx=await market(mint);if(id!==seq)return;data=fx;stamp=new Date();data.loading=true;loadRisk(data,id);record(data)}
 catch{
 if(id!==seq)return
 const f=await alternateRates()
 fx={provider:f.provider,usdc:f['usd-coin'].usd,fx:f['usd-coin'].brl/f['usd-coin'].usd}
 }
 if(id!==seq)return
 q.provider=fx.provider||'CoinGecko';q.rate=fx.usdc*(cur()==='BRL'?fx.fx:1)
 q.raw=Math.floor(budget/q.rate*1e6)
 if(!(q.rate>0&&q.raw>0&&Number.isSafeInteger(q.raw)))throw Error()
 q.name=data?.symbol||q.name
 await Promise.all([routeCheck('Jupiter',q,id),routeCheck('Raydium',q,id),check])
 }catch{if(id===seq)err='rates'}
 if(id!==seq)return
 busy=false;drawBuy();beginIntel(q)
}
function record(d){
 const last=historyPool.at(-1)
 if(last&&last.pool!==d.pool)historyPool=[]
 historyPool.push({at:new Date(),value:d.depth,pool:d.pool})
 if(historyPool.length>61)historyPool.shift()
}
const timeOf=d=>new Date(d).toLocaleTimeString(loc())
function drawChecks(){
 const q=review,box=$('checks')
 box.hidden=!q
 if(!q)return
 box.replaceChildren()
 node(box,'h2',t('O que merece atenção?','What needs attention?'))
 const stats=node(box,'div',null,'cards')
 const field=(title,value,detail)=>{
 const c=node(stats,'div');node(c,'h3',title);node(c,'b',value);node(c,'p',detail)
 }
 const report=q.audit,sol=q.mint===coins.SOL
 const state=v=>!report?'…':v==null?missing():v?t('Ativa','Active'):t('Desativada','Disabled')
 field(t('10 maiores contas','Top 10 accounts'),sol?t('Não se aplica','Not applicable'):!report?'…':report.top==null?missing():pct(report.top/100),sol?t('O SOL usado nas trocas (WSOL) representa só parte do SOL existente.','Wrapped SOL balances do not represent all SOL.'):t('Fatia da oferta em contas de tokens. Podem incluir corretoras e reservas do projeto.','Share of supply in token accounts. These may include exchanges and project reserves.'))
 field(t('Permissão para congelar','Freeze authority'),state(report?.freeze),t('Se ativa, o responsável pode impedir transferências de contas específicas.','If active, the authority can block transfers from individual accounts.'))
 field(t('Permissão para emitir','Mint authority'),state(report?.issue),t('Se ativa, o responsável pode criar mais unidades da moeda.','If active, the authority can issue more tokens.'))
 if(report?.flags.length)node(box,'p',t('Alertas do RugCheck • ','RugCheck flags • ')+report.flags.join(' · '),'warn')
 if(report?.freeze)node(box,'p',t('Atenção: a permissão para congelar contas está ativa. Isso não confirma que a sua conta esteja congelada.','Freeze authority is active. This does not mean your account is frozen.'),'warn')
 node(box,'p',t('Uma cotação não garante que sua carteira consiga vender. Esta consulta não verifica bloqueios individuais nem todas as regras de transferência.','A quote does not guarantee that your wallet can sell. This check cannot detect individual blocks or every transfer rule.'))
 external(box,'https://rugcheck.xyz/tokens/'+q.mint,'RugCheck')
}
function drawBuy(){
 explain()
 const q=review,box=$('buyResult'),paths=$('paths')
 box.replaceChildren();paths.replaceChildren();$('fresh').replaceChildren()
 $('run').disabled=busy
 put('run',busy?t('Consultando…','Checking…'):q?t('Atualizar análise','Refresh analysis'):t('Comparar compra e revenda','Compare buy and resale'))
 $('status').className=err?'error':''
 put('status',err==='mint'?t('Use o endereço de um token Solana diferente de USDC.','Enter a Solana mint other than USDC.'):err==='amount'?t('Informe um valor de 0,01 a 1 bilhão.','Enter an amount from 0.01 to 1 billion.'):err?t('Não foi possível converter para USDC. Tente novamente.','USDC conversion failed. Try again.'):t('Somente consulta. Nenhuma ordem será enviada.','Read only. No trade will be placed.'))
 paths.hidden=!q?.raw||!!err
 drawChecks()
 if(!q){
 node(box,'span',t('Antes de investir','Before you invest'),'badge')
 node(box,'h2',t('Veja o caminho do seu dinheiro','Follow your money'))
 for(const [i,line] of [t('Convertemos o valor em USDC, uma moeda digital ligada ao dólar.','We convert the budget to USDC, a digital token linked to the dollar.'),t('Consultamos quanto você poderia comprar e receber de volta.','We check how much you could buy and get back.'),t('Comparamos os custos e verificamos sinais de risco.','We compare costs and check risk indicators.')].entries()){
 const guide=node(box,'div',null,'guide');node(guide,'b',i+1);node(guide,'span',line)}
 return
 }
 const usdc=n=>n.toLocaleString(loc(),{maximumFractionDigits:6})+' USDC'
 const quantity=route=>{
 const decimals=q.mint===coins.SOL?9:q.mint===coins.JUP?6:q.audit?.decimals
 const amount=tokenAmount(route.buy.output,decimals,loc())
 return amount?amount+' '+q.name:q.name
 }
 external($('fresh'),'https://solscan.io/token/'+q.mint,q.name+'')
 if(selected==='+')node($('fresh'),'div',q.mint)
 if(data){$('fresh').append(' · ');external($('fresh'),'https://www.geckoterminal.com/solana/pools/'+data.pool,t('Ver mercado','View pool'))}
 if(q.rate>0){const c=node($('fresh'),'div');credit(c,q.provider,t('Câmbio por','FX by'));c.append(' · 1 USDC ≈ '+fmt(q.rate,4))}
 const done=Object.entries(q.routes).filter(([,v])=>v.result).sort((a,b)=>b[1].result.usdc-a[1].result.usdc)
 if(!done.length){
 node(box,'h2',busy?t('Comparando cotações…','Checking quotes…'):t('Sem estimativa de revenda','No resale estimate'))
 node(box,'p',busy?t('Primeiro consultamos a compra. Depois, a revenda da mesma quantidade.','First we quote the buy, then the resale of that exact quantity.'):t('Dados insuficientes. Uma consulta sem resposta não comprova bloqueio de venda.','Insufficient data. A failed request does not prove that selling is blocked.'))
 }else{
 const [name,r]=done[0],v=r.result.usdc*q.rate,diff=q.budget-v
 const tag=node(box,'span',name+' · '+timeOf(r.sell.at),'badge')
 const oldest=Math.min(...done.map(([,route])=>route.buy.at))
 const stale=()=>{if(tag.isConnected)tag.textContent=name+' · '+timeOf(r.sell.at)+t(' • Há mais de 1 min. Atualize a análise.',' • Over 1 min old. Refresh the analysis.')}
 setTimeout(stale,Math.max(0,60000-Date.now()+oldest))
 node(box,'h2',busy?t('Resultado parcial','Partial result'):done.length>1?t('Maior valor de revenda entre as duas cotações','Higher of the two quoted returns'):t('Uma cotação completa','One complete quote'))
 node(box,'div','≈ '+fmt(v),'big')
 node(box,'p',fmt(Math.abs(diff))+t(diff>=0?' a menos':' a mais',diff>=0?' less':' more')+' ('+pct(Math.abs(r.result.fraction))+')','loss')
 credit(node(box,'div',null,'lens-origin'),q.provider,t('Conversão de USDC por','USDC conversion by'))
 const flow=node(box,'div',null,'flow')
 for(const [index,[str,val]] of [[t('Entrada','Start'),usdc(q.raw/1e6)],[t('Compra','Buy'),quantity(r)],[t('Volta','Return'),usdc(r.result.usdc)]].entries()){
 if(index)node(flow,'span','→','arrow')
 const sub=node(flow,'div');node(sub,'span',str);node(sub,'b',val)
 }
 node(box,'small',t('São duas cotações separadas. A primeira troca não aconteceu e seu efeito no preço seguinte não foi calculado. A diferença não é lucro ou perda garantida.','Two independent quotes. The first swap was not executed, so its effect on the second price is unknown. The difference is not guaranteed profit or loss.'))
 }
 if(paths.hidden)return
 node(paths,'h2',t('Compare os caminhos','Compare routes'))
 node(paths,'p',t('Cada serviço calcula a ida e a volta para o mesmo valor inicial. A rota pode mudar em segundos.','Each service quotes both directions for the same starting amount. Routes can change in seconds.'))
 credit(node(paths,'div',null,'lens-origin'),q.provider,t('Conversão de USDC por','USDC conversion by'))
 const ways=node(paths,'div',null,'ways')
 for(const name of ['Jupiter','Raydium']){
 const r=q.routes[name]||{},card=node(ways,'div')
 node(card,'h3',name)
 node(card,'b',r.result?'≈ '+fmt(r.result.usdc*q.rate):r.failed?missing():t('Consultando…','Checking…'))
 if(r.buy)node(card,'p',t('Compra','Buy')+' · '+quantity(r)+' · '+timeOf(r.buy.at))
 if(r.sell)node(card,'p',t('Revenda','Resale')+' · '+usdc(r.result.usdc)+' · '+timeOf(r.sell.at))
 if(r.failed)node(card,'p',r.buy?t('A compra teve cotação, mas a revenda não retornou um valor válido.','Buy quoted, but no valid resale quote returned.'):t('Não foi possível obter a cotação de compra.','No valid buy quote returned.'))
 if(r.buy?.route)node(card,'p',t('Ida','In')+' · '+r.buy.route+' / '+t('Volta','Out')+' · '+(r.sell?.route||'—'),'mini')
 }
 node(paths,'p',t('As rotas podem usar os mesmos mercados. As siglas da Raydium identificam as reservas usadas. Custos de rede e de saque ficam de fora.','Routes may share markets. Raydium codes identify pools. Network and withdrawal costs are excluded.'),'mini')
 if(!data)node(paths,'p',t('Dados do par indisponíveis. Sem monitor de liquidez nesta consulta.','Pool unavailable. Liquidity tracking is unavailable for this lookup.'))
}
startBuy()
