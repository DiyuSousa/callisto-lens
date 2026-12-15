document.documentElement.dataset.lensMonitor='ready'
document.addEventListener('click',async e=>{
 const b=e.target.closest('#wExtension')
 if(!e.isTrusted||!b)return
 const info=document.querySelector('#wExtState')
 try{
 const r=await chrome.runtime.sendMessage({save:JSON.parse(b.dataset.config)})
 if(!r?.ok)throw Error()
 info.textContent=document.documentElement.lang.startsWith('pt')?'Salvo no Chrome. Gerencie na extensão.':'Saved in Chrome. Manage in the extension.'
 }catch{info.textContent='Falha ao salvar · Could not save'}
},true)
