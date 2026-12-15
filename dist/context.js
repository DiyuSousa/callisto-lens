function showFactors(){
 label('learn','O que influencia o valor que recebo?','What affects how much I get?')
 label('used','O que entra na estimativa','What the estimate uses')
 label('context','O que pode mudar no mercado','What can change in the market')
 label('scope','Os indicadores das últimas 24 horas ajudam a entender o mercado. Eles não alteram a estimativa.','Past 24-hour activity provides context. It does not change the estimate.')
 const lines=[
 ['Tamanho da venda','Sale size','Quanto maior a venda em relação ao dinheiro disponível para a troca, mais o preço pode cair durante a venda.','The larger your sale relative to available funds, the more the price can drop while you sell.'],
 ['Liquidez','Liquidity','É o valor dos dois ativos disponíveis para troca no mercado analisado. Com mais liquidez, uma venda do mesmo tamanho costuma afetar menos o preço.','This is the combined value of both assets available to trade in the selected pool. More liquidity usually reduces the impact of the same sale.'],
 ['Taxa','Fee','Usamos a porcentagem que você escolheu. A taxa real pode ser diferente.','We use the percentage you choose. Actual fees may differ.'],
 ['Volume','Volume','É o total negociado em 24 horas. Mesmo com muito movimento ontem, pode faltar dinheiro para uma venda grande agora.','This is the value traded over 24 hours. Heavy trading yesterday does not guarantee enough liquidity for a large sale now.'],
 ['Oferta e demanda','Supply and demand','Compras e vendas mudam o preço. Uma venda grande pode pesar mais que muitas compras pequenas. Os números contam operações, não pessoas.','Buys and sells move prices. One large sale can outweigh many small buys. Counts represent trades, not people.'],
 ['Variação e volatilidade','Price change and volatility','A variação compara o preço em dólares com o de 24 horas atrás. A volatilidade mostra quanto os retornos de uma hora para outra oscilaram. O preço pode subir e cair muito e terminar perto de onde começou.','Change compares the USD price with 24 hours ago. Volatility measures how much hourly returns varied. A price can swing widely and finish close to where it started.']]
 for(const [i,row] of lines.entries()){
  const el=$('factor'+i)
  const b=document.createElement('b');b.textContent=t(row[0],row[1])
  el.replaceChildren(b,document.createTextNode(t(row[2],row[3])))
 }
 $('activity').hidden=!live||!data
 if(!live||!data)return
 const rate=cur()==='BRL'?data.fx:1
 const number=(v,format)=>v==null?t('Indisponível','Unavailable'):format(v)
 const count=x=>x.toLocaleString(loc())
 put('marketTitle',data.symbol+t(' • Mercado nas últimas 24 h',' • Last 24 hours'))
 put('origin',t('Volume e operações do par consultado. Liquidez no momento da consulta.','Volume and trades for the selected pool. Liquidity at lookup time.')+' '+data.source+(data.risk!=null&&!data.globalRisk&&!data.source.includes('GeckoTerminal')?' + GeckoTerminal':'')+(data.globalRisk||Number.isFinite(data.globalChange)&&data.change==null?t(' • Dados globais da CoinGecko',' • Global data from CoinGecko'):'')+(!data.loading&&data.risk==null?t(' • Sem histórico completo de 24 h',' • Full 24-hour history unavailable'):''))
 sourceText($('origin'))
 const global=data.change==null&&Number.isFinite(data.globalChange)
 const metrics=[
 [t('Liquidez atual','Current liquidity'),fmt(data.depth*rate,0)],
 [t('Volume negociado','Trading volume'),number(data.volume,x=>fmt(x*rate,x<1?2:0))],
 [t('Compras','Buys'),number(data.buys,count)],
 [t('Vendas','Sells'),number(data.sells,count)],
 [global?t('Variação global em USD','Global USD change'):t('Variação em USD','USD price change'),number(global?data.globalChange:data.change,x=>x.toLocaleString(loc(),{signDisplay:'exceptZero',maximumFractionDigits:4})+'%')],
 [data.globalRisk?t('Volatilidade global por hora','Global hourly volatility'):t('Volatilidade por hora','Hourly volatility'),data.loading?'…':number(data.risk,pct)]]
 $('metrics').replaceChildren(...metrics.map(([title,value])=>{
 const box=document.createElement('div'),num=document.createElement('b')
 num.textContent=value;box.append(title,num);return box
 }))
}
async function loadRisk(snapshot,id){
 try{
 const response=await json('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+snapshot.pool+'/ohlcv/hour?aggregate=1&limit=26&currency=usd&token='+(snapshot.isBase?'base':'quote'))
 const info=response.meta?.[snapshot.isBase?'base':'quote']
 if(!info?.address||info.address===snapshot.mint)snapshot.risk=hourlyRisk(response.data.attributes.ohlcv_list)
 }catch{snapshot.risk=null}
 if(snapshot.risk==null&&id===seq){
  try{
   const key=snapshot.coin||'solana/contract/'+snapshot.mint
   const chart=await json('https://api.coingecko.com/api/v3/coins/'+key+'/market_chart?vs_currency=usd&days=2')
   snapshot.risk=globalRisk(chart.prices)
   snapshot.globalRisk=snapshot.risk!=null
  }catch{snapshot.risk=null}
 }
 snapshot.loading=false
 if(id===seq&&data===snapshot)explain()
}
