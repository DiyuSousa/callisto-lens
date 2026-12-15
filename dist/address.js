// Public Solana addresses only. Standard associated token account derivation.
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function decodeKey(s){
 if(!mintOK(s))throw Error('invalid address')
 let n=0n;for(const c of s)n=n*58n+BigInt(alphabet.indexOf(c))
 const bytes=new Uint8Array(32)
 for(let i=31;i>=0;i--){bytes[i]=Number(n&255n);n>>=8n}
 return bytes
}
function encodeKey(bytes){
 let n=0n,s=''
 for(const v of bytes)n=n*256n+BigInt(v)
 while(n){s=alphabet[Number(n%58n)]+s;n/=58n}
 return '1'.repeat(bytes.findIndex(v=>v!==0)<0?32:bytes.findIndex(v=>v!==0))+s
}
const prime=2n**255n-19n
function modPow(n,p){
 let v=1n;n=(n%prime+prime)%prime
 for(;p>0n;p>>=1n){if(p&1n)v=v*n%prime;n=n*n%prime}
 return v
}
function onCurve(key){
 let y=BigInt(key[31]&127)
 for(let i=30;i>=0;i--)y=256n*y+BigInt(key[i])
 if(y>=prime)return false
 const y2=y*y%prime
 // x^2 = (y^2-1)/(1+d*y^2), d=-121665/121666.
 const product=(y2-1n)*121666n*(121666n-121665n*y2)
 return modPow(product,(prime-1n)/2n)!==prime-1n
}
async function associated(owner,mint,program){
 const seeds=[...decodeKey(owner),...decodeKey(program),...decodeKey(mint)]
 const end=[...decodeKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'),...new TextEncoder().encode('ProgramDerivedAddress')]
 for(let i=255;i>=0;i--){
 const key=new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array([...seeds,i,...end])))
 if(!onCurve(key))return encodeKey(key)
 }
 throw Error('No address')
}
