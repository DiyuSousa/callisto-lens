// Keep credit next to the dataset, even when only part of it uses CoinGecko.
const cgAPIPage='https://www.coingecko.com/en/api/?utm_source=callistolens&utm_medium=referral'
function credit(el,source,caption='',href=''){
 const cg=source==='CoinGecko',gt=source==='GeckoTerminal'
 if(!cg&&!gt){el.append([caption,source].filter(Boolean).join(' '));return}
 const a=external(el,href||(gt?'https://www.geckoterminal.com/':cgAPIPage),'')
 a.className='lens-credit'+(gt?' terminal':'')
 if(caption)node(a,'span',caption)
 const img=node(a,'img')
 img.src=gt?'gt.svg':'cg.svg';img.alt='';img.width=18;img.height=18
 node(a,'span',source)
 return a
}
function sourceText(el){
 const parts=el.textContent.split(/(CoinGecko|GeckoTerminal)/g)
 if(parts.length<2)return
 el.replaceChildren()
 parts.forEach((v,i)=>i%2?credit(el,v):el.append(v))
}
function marketCredit(el,d){
 el.replaceChildren()
 if(!d)return
 credit(el,d.priceLabel,t('Preço por','Price by'))
 el.append(' · ')
 credit(el,d.poolSource,t('Liquidez por','Liquidity by'))
 if(cur()==='BRL'&&d.provider!==d.priceLabel){
  el.append(' · ');credit(el,d.provider,t('Câmbio por','FX by'))
 }
}
function positiveRef(value){
 const n=Number(value)
 return Number.isFinite(n)&&n>0?n:null
}
async function walletReference(mint){
 if(!mintOK(mint))return null
 const path='simple/networks/solana/token_price/'+mint
 const urls=[
  [cgRoot+'simple/token_price/solana?contract_addresses='+mint+'&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true','CoinGecko'],
  [cgRoot+'onchain/'+path,'CoinGecko'],
  ['https://api.geckoterminal.com/api/v2/'+path,'GeckoTerminal']
 ]
 for(const [url,source] of urls){
  try{
   const r=await json(url)
   const price=positiveRef(r?.[mint]?.usd??r?.data?.attributes?.token_prices?.[mint])
   if(price)return {price,source,stats:r?.[mint],at:Date.now()}
  }catch{}
 }
 return null
}
function referenceGap(raw,dec,usd,usdc,sale){
 if(!(positiveRef(usd)&&positiveRef(usdc)&&positiveRef(sale)))return null
 const benchmark=Number(raw)/10**dec*usd/usdc
 if(!positiveRef(benchmark))return null
 return {benchmark,diff:sale-benchmark,relative:sale/benchmark-1}
}
if(typeof module!=='undefined')module.exports={referenceGap,positiveRef}
function explainSources(){
 const block=$('sourceGuide')
 block.replaceChildren()
 const head=node(block,'div',null,'cg-by')
 credit(head,'CoinGecko',t('Dados de mercado por','Market data by'))
 node(block,'p',t('Na carteira, multiplicamos a quantidade de tokens pelo preço de referência. Depois comparamos esse valor com a cotação de venda da Raydium ou da Jupiter para a mesma quantidade.','In Wallet, we multiply your tokens by the market reference price. Then we compare that value with a Raydium or Jupiter sell quote for the same quantity.'))
 credit(block,'GeckoTerminal',t('Dados da rede por','On-chain data provided by'))
 node(block,'p',t('A liquidez e as negociações do par ajudam a entender a diferença. Quando usamos uma fonte alternativa, o nome dela aparece junto ao valor.','Pool liquidity and trades help explain the difference. When we use an alternate source, we name it beside the data.'))
}
