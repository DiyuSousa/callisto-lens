let intel=null,radarTimer=null
const rpcBase='https://solana-rpc.publicnode.com'
async function rpc(method,params){
 const res=await fetch(rpcBase,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000)})
 const j=await res.json()
 if(!j.result?.value)throw Error('rpc')
 return j.result.value
}
function classify(trade,mint){
 if(trade.from_token_address===mint)return 'sell'
 if(trade.to_token_address===mint)return 'buy'
 return null
}
function events(list,mint){
 const seen=new Set()
 return list.map(x=>x.attributes).filter(x=>{
 const ok=x&&classify(x,mint)&&x.tx_hash&&!seen.has(x.tx_hash)&&Number.isFinite(+x.volume_in_usd)&&+x.volume_in_usd>=10000
 if(ok)seen.add(x.tx_hash)
 return ok
 }).sort((a,b)=>Date.parse(b.block_timestamp)-Date.parse(a.block_timestamp)).slice(0,15)
}
const dollars=v=>validN(v)?v.toLocaleString(loc(),{style:'currency',currency:'USD',maximumFractionDigits:2}):'—'
function entry(p,a,b,c){
 const row=node(p,'div',null,'entry')
 for(const x of [a,b,c]){if(typeof x==='function')x(node(row,'span'));else node(row,'span',x)}
}
function addrLink(el,a){
 if(!mintOK(a||''))return node(el,'span','—')
 const link=external(el,'https://solscan.io/account/'+a,shortAddr(a)+'');link.title=a
}
function balances(s,accounts){
 const result=[]
 for(let i=0;i<accounts.length;i++){
 const item=s.top[i],info=accounts[i]?.data?.parsed?.info
 if(!info||info.mint!==s.mint)continue
 const now=Number(info.tokenAmount.uiAmountString)
 if(!Number.isFinite(now))continue
 const before=s.start.get(item.address)
 if(before==null)s.start.set(item.address,now)
 result.push({...item,now,change:before==null?null:now-before})
 }
 return result
}
async function readWallets(ids,s){
 const native=s.mint===coins.SOL
 if(!native&&!s.program){
 const [mint]=await rpc('getMultipleAccounts',[[s.mint],{encoding:'jsonParsed'}])
 if(mint?.data?.parsed?.type!=='mint')throw Error('mint')
 s.program=mint.owner
 }
 const addresses=native?ids:await Promise.all(ids.map(a=>associated(a,s.mint,s.program)))
 const result=await rpc('getMultipleAccounts',[[...ids,...addresses],{encoding:'jsonParsed',commitment:'confirmed'}])
 return ids.map((a,i)=>{
 const account=result[i],ata=result[i+ids.length]
 if(native)return Number.isFinite(account?.lamports)?account.lamports/1e9:null
 const provided=account?.data?.parsed?.info
 const info=provided?.mint?provided:ata?.data?.parsed?.info
 if(!info||info.mint!==s.mint||(!provided?.mint&&info.owner!==a))return null
 return Number(info.tokenAmount.uiAmountString)
 })
}
async function wallets(s){
 if(!s.wallets.length)return
 const ids=s.wallets.slice()
 s.walletBusy=true;paintIntel()
 const vals=await readWallets(ids,s).catch(()=>[])
 if(s!==intel)return
 s.walletResults=ids.map((a,i)=>{
 const v=vals[i],first=s.opening.get(a)
 if(validN(v)&&first==null)s.opening.set(a,v)
 return {a,v,diff:validN(v)&&first!=null?v-first:null}
 })
 s.walletBusy=false;s.walletStamp=Date.now();paintIntel()
}
async function getIntel(s){
 if(s!==intel||s.busy)return
 s.busy=true;paintIntel()
 const addr=s.top.map(x=>x.address)
 const [accounts,trades,dex,pool,ref]=await Promise.allSettled([
 addr.length?rpc('getMultipleAccounts',[addr,{encoding:'jsonParsed',commitment:'confirmed'}]):Promise.resolve([]),
 s.pool?json('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+s.pool+'/trades'):Promise.reject(),
 json('https://api.dexscreener.com/token-pairs/v1/solana/'+s.mint),
 s.pool?json('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+s.pool):Promise.reject(),
 s.at?json(cgRoot+'simple/token_price/solana?contract_addresses='+s.mint+'&vs_currencies=usd'):Promise.reject()
 ])
 if(s!==intel)return
 if(ref.value?.[s.mint]?.usd>0){s.quote=ref.value[s.mint].usd;s.source='CoinGecko';s.initial=Date.now()}
 s.busy=false;s.at=Date.now()
 s.positions=accounts.value?balances(s,accounts.value):[]
 s.flow=null
 if(Array.isArray(trades.value?.data)){
 const rows=trades.value.data.map(x=>x.attributes).filter(x=>x&&classify(x,s.mint)&&x.volume_in_usd!=null&&validN(+x.volume_in_usd)&&Number.isFinite(Date.parse(x.block_timestamp)))
 if(rows.length){
 const sum=side=>rows.reduce((total,x)=>total+(classify(x,s.mint)===side?+x.volume_in_usd:0),0)
 s.flow={buy:sum('buy'),sell:sum('sell'),n:rows.length,start:Math.min(...rows.map(r=>Date.parse(r.block_timestamp))),end:Math.max(...rows.map(r=>Date.parse(r.block_timestamp)))}
 }
 }
 s.trades=trades.value?.data?events(trades.value.data,s.mint):null
 const other=dex.value?.filter?.(v=>v.baseToken?.address===s.mint&&+v.priceUsd>0).sort((a,b)=>+b.liquidity?.usd- +a.liquidity?.usd)[0]
 s.dex=other?+other.priceUsd:null
 const v=pool.value?.data?.attributes
 s.current=Number(v?.reserve_in_usd)
 if(s.current>0&&Number.isFinite(s.current)){
 s.hist.push({at:s.at,depth:s.current});s.hist=s.hist.slice(-61)
 }
 if(s.wallets.length&&!s.walletBusy)wallets(s)
 paintIntel()
}
function disposeIntel(){
 clearInterval(radarTimer);radarTimer=null;intel=null;$('intel').hidden=true
}
function beginIntel(q){
 if(q!==review||!buying||busy||!q||!q.raw||intel?.q===q)return
 disposeIntel()
 const s=intel={q,mint:q.mint,pool:data?.pool,top:q.mint===coins.SOL?[]:q.audit?.holders||[],start:new Map(),opening:new Map(),hist:[],positions:[],wallets:[],walletResults:[],quote:data?.price,source:data?.priceLabel,initial:Date.now(),trades:null}
 const el=$('intel');el.hidden=false;el.replaceChildren()
 const title=node(el,'div',null,'spread');node(title,'h2').id='intelTitle'
 const ctl=node(title,'div',null,'row')
 node(ctl,'button').id='again';node(ctl,'button').id='follow'
 for(const key of ['intelTime','signals','flows','holders','large'])node(el,'div').id=key
 const extra=node(el,'details',null,'block')
 node(extra,'summary').id='customTitle';node(extra,'p').id='walletText'
 const input=node(extra,'textarea');input.rows=3;input.maxLength=520;input.id='walletBox'
 const send=node(extra,'button');send.id='scan'
 node(extra,'p').id='walletNote';node(extra,'div').id='walletResults'
 send.onclick=()=>{
 const ids=[...new Set(input.value.trim().split(/[\s,;]+/).filter(Boolean))]
 if(ids.length>5||!ids.every(mintOK)){put('walletNote',t('Use até cinco endereços públicos válidos.','Use up to five valid public addresses.'));return}
 put('walletNote','');s.wallets=ids;s.walletResults=[];s.opening.clear();if(ids.length)wallets(s);else paintIntel()
 }
 $('again').onclick=()=>getIntel(s)
 $('follow').onclick=()=>{s.active=!s.active;if(s.active) getIntel(s);paintIntel()}
 s.active=true
 radarTimer=setInterval(()=>{if(!document.hidden&&s.active)getIntel(s);else if(!document.hidden)paintIntel()},60000)
 getIntel(s)
}
function paintIntel(){
 const s=intel;if(!s)return
 const na=missing(),qty=n=>validN(n)?localNum(n,{maximumSignificantDigits:8}):na
 put('intelTitle',s.q.name+t(' • Monitor da Solana',' • Solana monitor'))
 label('again','Atualizar','Refresh');$('again').disabled=!!s.busy
 put('follow',s.active?t('Pausar • 60 s','Pause • 60 s'):t('Retomar','Resume'))
 put('intelTime',(s.at?t('Consulta ','Checked ')+timeOf(s.at):'')+(s.busy?t(' Buscando dados…',' Fetching data…'):'')+(s.at&&Date.now()-s.at>120000?t(' • Dados antigos',' • Stale data'):'')+t(' • Apenas com a aba visível. As cotações de compra e revenda são atualizadas separadamente.',' • Only while visible. Buy and sell quotes refresh separately.'))
 const signals=$('signals');signals.replaceChildren()
 const warn=(a,b)=>node(signals,'p',t(a,b),'warn')
 if(Date.now()-s.initial>120000)warn('Referência de preço antiga. Atualize a análise.','Old price reference. Refresh the analysis.')
 const compare=Date.now()-s.initial<=120000&&s.dex&&s.quote&&s.source!=='DEX Screener'
 if(compare){
 const gap=(s.dex/s.quote-1)*100
 node(signals,'p',s.source+' ('+timeOf(s.initial)+') '+cash(s.quote,false,'USD')+' · DEX Screener '+cash(s.dex,false,'USD')+t(' · Diferença ',' · Gap ')+delta(gap))
 sourceText(signals.lastElementChild)
 if(Math.abs(gap)>=3)warn('Diferença de preço de 3% ou mais. Confira os horários e os mercados antes de comparar.','Price gap of at least 3%. Check timestamps and pools before comparing.')
 }else node(signals,'p',t('Segunda referência de preço','Second price reference')+' · '+(s.busy?'…':na))
 if(s.q.audit?.top>=50)warn('As dez maiores contas detêm pelo menos metade da oferta. Podem incluir reservas e corretoras.','The top ten accounts hold at least half of supply. Some may be reserves or exchanges.')
 if(s.trades?.filter(x=>classify(x,s.mint)==='sell'&&Date.now()-Date.parse(x.block_timestamp)<900000).length>=3)warn('Três ou mais vendas de US$ 10 mil ou mais observadas em 15 minutos.','Three or more sales of at least $10,000 observed in 15 minutes.')
 const flows=$('flows');flows.replaceChildren();flows.className='block'
 node(flows,'h3',t('Histórico da liquidez','Liquidity history'))
 if(s.hist.length||s.flow)credit(node(flows,'div',null,'lens-origin'),'GeckoTerminal',t('Dados da rede por','On-chain data provided by'),'https://www.geckoterminal.com/solana/pools/'+s.pool)
 const last=s.hist.at(-1)
 if(last){
 const amount=last.depth-s.hist[0].depth
 node(flows,'p',dollars(last.depth)+' · '+timeOf(last.at)+(s.hist.length>1?' · '+(amount>0?'+':'')+dollars(amount)+t(' desde ',' since ')+timeOf(s.hist[0].at):t(' • Primeiro registro',' • First reading')))
 if(!validN(s.current))node(flows,'p',t('Falha na atualização. Exibindo a última leitura.','Refresh failed. Showing last reading.'))
 const chart=node(flows,'div',null,'lgraph'),max=Math.max(...s.hist.map(x=>x.depth))
 for(const pt of s.hist){const bar=node(chart,'i');bar.style.height=(100*pt.depth/max)+'%';bar.title=timeOf(pt.at)+' · '+dollars(pt.depth)}
 if(amount/s.hist[0].depth<=-.1)warn('A liquidez em dólares caiu pelo menos 10% durante o acompanhamento.','USD liquidity has fallen at least 10% during tracking.')
 }else node(flows,'p',s.busy?'…':na)
 node(flows,'p',t('Até 61 leituras do mesmo par nesta sessão. O preço dos ativos também altera esse saldo. Uma queda não confirma retirada de fundos.','Up to 61 samples from the same pool this session. Asset prices also affect this balance. A drop does not prove funds were withdrawn.'))
 if(s.flow){
 const v=s.flow
 node(flows,'h3',t('Fluxo de negociações','Trade flow'))
 node(flows,'p',t('Compras ','Buys ')+dollars(v.buy)+t(' · Vendas ',' · Sells ')+dollars(v.sell)+t(' · Diferença ',' · Difference ')+dollars(v.buy-v.sell))
 node(flows,'p',v.n+t(' trocas observadas entre ',' swaps observed between ')+new Date(v.start).toLocaleString(loc())+t(' e ',' and ')+new Date(v.end).toLocaleString(loc())+t('. A amostra não mede depósitos ou retiradas de liquidez.','. This sample does not measure liquidity deposits or withdrawals.'))
 if(Date.now()-v.end>900000)node(flows,'p',t('Última troca observada há mais de 15 minutos.','Latest observed swap is over 15 minutes old.'),'warn')
 }
 node(signals,'p',t('Os alertas indicam pontos para investigar. Não comprovam manipulação nem garantem segurança.','Flags warrant investigation. They do not prove manipulation or guarantee safety.'))
 const holders=$('holders')
 const expanded=holders.querySelector('details')?.open
 holders.className='block';holders.replaceChildren()
 const details=node(holders,'details');details.open=!!expanded
 node(details,'summary',t('Ver as maiores contas de tokens','View largest token accounts')+' · '+s.top.length)
 node(details,'p',t('Lista inicial do RugCheck. Saldos consultados na Solana. Uma mudança pode ser transferência ou troca. A parcela da oferta é da consulta inicial.','Initial RugCheck list. Balances from Solana. Changes may be transfers or trades. Supply shares are from the initial snapshot.'))
 if(!s.top.length)node(details,'p',s.mint===coins.SOL?t('O SOL usado nas trocas é WSOL e não representa todas as carteiras SOL.','WSOL used in swaps does not represent all SOL wallets.'):na)
 else{
 entry(details,t('Conta • oferta','Account • supply'),t('Saldo','Balance'),t('Mudança','Change'))
 for(const x of s.top){
 const p=s.positions.find(v=>v.address===x.address)
 entry(details,el=>{addrLink(el,x.address);node(el,'small',pct(x.pct/100))},p?qty(p.now):na,p?.change==null?'—':qty(p.change))
 }
 }
 const large=$('large');large.className='block';large.replaceChildren()
 node(large,'h3',t('Grandes negociações • US$ 10 mil ou mais','Large trades • $10,000 or more'))
 node(large,'p',t('Amostra recente do par no GeckoTerminal. Até 15 transações. Um endereço pode ser um serviço, não um investidor individual.','Recent GeckoTerminal pool sample. Up to 15 transactions. An address may be a service, not an individual.'))
 sourceText(large.lastElementChild)
 if(!s.trades?.length)node(large,'p',s.trades?t('Nenhuma nessa amostra.','None in this sample.'):s.busy?'…':na)
 else{
 entry(large,t('Endereço','Address'),t('Negociação','Trade'),t('Comprovante','Transaction'))
 for(const tr of s.trades){
 const isSell=classify(tr,s.mint)==='sell'
 entry(large,el=>addrLink(el,tr.tx_from_address),el=>{node(el,'b',isSell?t('Venda','Sell'):t('Compra','Buy'),isSell?'down':'up');node(el,'small',dollars(+tr.volume_in_usd))},el=>external(el,'https://solscan.io/tx/'+encodeURIComponent(tr.tx_hash),new Date(tr.block_timestamp).toLocaleString(loc())+''))
 }
 }
 label('customTitle','Acompanhar até 5 carteiras públicas','Track up to 5 public wallets')
 put('walletText',t('Cole endereços públicos, um por linha. Via PublicNode, lemos SOL nativo ou a conta padrão do token. Contas extras ficam de fora. Você também pode colar uma conta específica do token. Nunca cole senhas, chaves privadas ou frases de recuperação. Limpe a lista e consulte novamente para parar.','Paste public addresses, one per line. PublicNode checks native SOL or the standard associated token account only. Other accounts are excluded. You can enter a specific token account directly. Never paste secrets or seed phrases. Clear and check again to stop.'))
 $('walletBox').setAttribute('aria-label',$('customTitle').textContent)
 label('scan','Consultar saldos','Check balances');$('scan').disabled=!!s.walletBusy
 const wr=$('walletResults');wr.replaceChildren()
 if(s.walletResults.length){
 node(wr,'p',timeOf(s.walletStamp)+' · '+s.q.name)
 entry(wr,t('Carteira','Wallet'),t('Saldo','Balance'),t('Mudança','Change'))
 for(const row of s.walletResults)entry(wr,el=>addrLink(el,row.a),qty(row.v),row.diff==null?'—':qty(row.diff))
 }
}
const oldLang=$('lang').onclick
$('lang').onclick=()=>{oldLang();paintBoard();paintDesk();paintIntel()}
