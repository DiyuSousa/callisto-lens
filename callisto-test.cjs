const {callistoInsight,poolActivity}=require('./dist/callisto.js')
const assert=require('node:assert/strict')
const pos=(mint,n)=>({market:100,sale:100-n,key:mint,depth:876,a:{mint,pool:{id:'p'}}})
const all=[pos('X',1),pos('X',2),pos('Y',3),pos('Z',2),pos('W',2),pos('V',-4)]
const d={all,good:all},y={positions:{X:{mint:'X',id:'p',depth:1000}}}
let a=callistoInsight(d,y)
assert.equal(a.leaders.length,3);assert.equal(a.n,8);assert.equal(a.share,.8)
assert(Math.abs(a.drop.change+.124)<1e-8)
assert.equal(callistoInsight(d).drop,null)
y.positions.X.id='other'
assert.equal(callistoInsight(d,y).drop,null)
assert.equal(callistoInsight({all:[],good:[]}).share,0)
const data={attributes:{address:'p',volume_usd:{h24:'44'},transactions:{h24:{buys:30,sells:17}}},relationships:{base_token:{data:{id:'solana_X'}},quote_token:{data:{id:'solana_Y'}}}}
assert.deepEqual(poolActivity(data,'X','p'),{buys:30,sells:17,usd:44})
assert.equal(poolActivity(data,'Y','p').buys,17)
assert.throws(()=>poolActivity(data,'Z','p'))
assert.throws(()=>poolActivity(data,'X','q'))
async function watchTest(){
 const source=require('node:fs').readFileSync('dist/wallet.js','utf8')
 const body=source.slice(source.indexOf('async function pollWatch()'),source.indexOf('setInterval(pollWatch'))
 const context={watch:{owners:['a','b'],data:new Map()},page:'home',document:{hidden:false},holdings:async()=>({accounts:[],sol:'100'})}
 require('node:vm').runInNewContext(body,context)
 await context.pollWatch()
 assert.equal(context.watch.data.size,2)
 context.holdings=async owner=>{if(owner==='b')throw Error();return {accounts:[],sol:'130'}}
 await context.pollWatch()
 assert.equal(context.watch.data.get('a').changed,1)
 assert.equal(context.watch.data.get('b').error,true)
 context.document.hidden=true
 context.holdings=async()=>({accounts:[],sol:'200'})
 await context.pollWatch()
 assert.equal(context.watch.data.get('a').sol,'130')
 console.log('Favorite wallet monitor checks passed with simulated changes, API failures and hidden page')
}
watchTest().catch(e=>{console.error(e);process.exitCode=1})
const {walletViewKind}=require('./dist/callisto.js')
const active={address:'SOL_A'},wallet={owner:active.address}
assert.equal(walletViewKind(null,active),'entry')
assert.equal(walletViewKind(wallet,null),'public')
assert.equal(walletViewKind(wallet,active),'connected')
assert.equal(walletViewKind(wallet,{address:'SOL_B'}),'public')
assert.equal(walletViewKind({...wallet,demo:true},active),'demo')
