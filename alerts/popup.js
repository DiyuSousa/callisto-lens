const root=document.querySelector('main'),store=chrome.storage.local
async function paint(){
 const all=await store.get(null)
 root.replaceChildren()
 if(!Object.keys(all).length)root.textContent='Carteira → Monitorar no Chrome / Wallet → Watch in Chrome'
 for(const [k,x] of Object.entries(all)){
 const row=document.createElement('div')
 row.textContent=x.name+' · −'+x.limit+'% · '+k.slice(0,6)+'…'
 const p=document.createElement('p')
 p.textContent=(x.failed?'Indisponível / Unavailable · ':'')+(x.at?'US$ '+x.depth.toLocaleString()+' · '+new Date(x.at).toLocaleString():'…')+(x.lastHit?' · ⚠ '+new Date(x.lastHit).toLocaleString():'')
 const b=document.createElement('button')
 b.textContent=x.en?'Stop monitoring':'Parar monitoramento'
 b.onclick=()=>store.remove(k)
 row.append(p,b);root.append(row)
 }
}
chrome.storage.onChanged.addListener(paint);paint()
