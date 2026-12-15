// Generate an original, stylized icy satellite with multi-scale terrain and crater relief.
const fs=require('fs'),z=require('zlib'),size=768,R=size/2-2
let seed=7541
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const noise=new Float32Array(1024*1024).map(()=>random()-.5)
function sample(x,y){
 const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v
 const s=a*a*(3-2*a),t=b*b*(3-2*b),at=(i,j)=>noise[(i&1023)+((j&1023)<<10)]
 return (at(u,v)*(1-s)+at(u+1,v)*s)*(1-t)+(at(u,v+1)*(1-s)+at(u+1,v+1)*s)*t
}
const H=new Float32Array(size*size),luma=H.slice()
for(let j=0;j<size;j++)for(let i=0;i<size;i++){
 let d=0,e=0,x=i+sample(i/61,j/61)*45,y=j+sample(j/59,i/62)*44
 for(let a=1;a<=256;a*=2){let g=sample(x/a+5,y/a+11);d+=g*a**.31;e+=g*a**.12}
 H[j*size+i]=d*.36;luma[j*size+i]=e*.12
}
for(let c=0;c<6500;c++){
 const x=random()*size,y=random()*size,r=1+random()**8*(c<300?39:10),k=.55+random()*.55
 const nx=(x-size/2)/R,ny=(y-size/2)/R,stretch=Math.min(5,1/Math.max(.2,1-nx*nx-ny*ny))
 if(stretch<0)continue
 for(let j=Math.max(0,Math.floor(y-1.6*r));j<Math.min(size,y+1.6*r);j++)for(let i=Math.max(0,Math.floor(x-1.6*r));i<Math.min(size,x+1.6*r);i++){
 const dx=i-x,dy=j-y,q=Math.sqrt(dx*dx+dy*dy+(dx*nx+dy*ny)**2*stretch)/r
 if(q>1.55)continue
 const rim=Math.exp(-((q-.97)**2)*45),id=j*size+i
 H[id]+=k*r*(rim*.125-.2*Math.max(0,1-q*q))
 luma[id]+=k*(rim*.24+(q<.8?-.1:.015))
 }
}
const raw=Buffer.alloc(size*(size*4+1)),clamp=n=>Math.max(0,Math.min(255,Math.round(n)))
for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){
 const x=(i-size/2)/R,y=(j-size/2)/R,h=1-x*x-y*y;if(h<=0)continue
 const w=Math.sqrt(h),id=j*size+i,dx=(H[id+1]-H[id-1])*.43,dy=(H[id+size]-H[id-size])*.43
 const sun=-.8*x-.59*y+.065*w,light=Math.max(0,sun+(dx*.8+dy*.59)*Math.min(1,Math.max(.04,sun+.22)))
 const rock=Math.max(.25,.79+luma[id]),lit=light**.8*rock,edge=Math.exp(-w*9),halo=Math.exp(-w*3)*Math.max(0,x),blue=Math.max(0,x*.8+y*.6)**3
 const off=j*(size*4+1)+1+4*i
 raw[off]=clamp(11+lit*193+edge*116+halo*48+blue*rock*32)
 raw[off+1]=clamp(14+lit*185+edge*126+halo*110+blue*rock*41)
 raw[off+2]=clamp(36+lit*240+edge*190+halo*113+blue*rock*64)
 raw[off+3]=clamp(255*h*R*.5)
}
const u=n=>{let b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
function chunk(s,d){let b=Buffer.concat([Buffer.from(s),d]),crc=-1;for(let x of b){crc^=x;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return Buffer.concat([u(d.length),b,u(~crc)])}
fs.writeFileSync('dist/callisto.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u(size),u(size),Buffer.from([8,6,0,0,0])])),chunk('IDAT',z.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))
