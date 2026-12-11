import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/app/app-chunk-6.js',import.meta.url),'utf8');
const start=source.indexOf('    function campaignAttemptWasSettled('),end=source.indexOf('    let campaignAutoStarted=',start);
assert.ok(start>=0&&end>start,'actual campaign startup host is present');
const activeKey='longhaul-active-campaign',retiredKey='longhaul-retired-campaign-attempt',saveKey='longhaul-campaign-v1';
const storage=(entries={})=>{const map=new Map(Object.entries(entries));return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}};
const session=(attemptId='a')=>({route:{id:'route'},attemptId});
function boot({active=null,retired=null,save=null,query='?campaign=1',reuse=null}={}){
  const sessionStorage=reuse??storage({...active!==null?{[activeKey]:typeof active==='string'?active:JSON.stringify(active)}:{},...retired?{[retiredKey]:retired}:{}});
  const localStorage=storage(save===null?{}:{[saveKey]:JSON.stringify(save)});
  const location={href:`https://example.test/index.html${query}#keep`,search:query};
  const history={state:null,replaceState(_state,_title,url){location.href=new URL(url,location.href).href;location.search=new URL(location.href).search}};
  const context=vm.createContext({sessionStorage,localStorage,location,history,URL,URLSearchParams,crypto:{randomUUID:()=> 'legacy-attempt'}});
  vm.runInContext(source.slice(start,end)+'\n globalThis.api={get:()=>campaignLaunch,retire:retireCampaignLaunch,activate:activateCampaignLaunch};',context);
  return {...context.api,sessionStorage,location};
}
assert.equal(boot().get(),null,'fresh start has no ghost campaign');
assert.equal(boot({active:'{broken'}).get(),null,'malformed session is discarded');
assert.equal(boot({active:session(),query:''}).get(),null,'unrequested campaign does not launch');
const live=boot({active:session()});assert.equal(live.get().attemptId,'a');
assert.equal(live.retire('other'),false);assert.equal(JSON.parse(live.sessionStorage.getItem(activeKey)).attemptId,'a');
assert.equal(live.retire('a'),true);assert.equal(live.sessionStorage.getItem(activeKey),null);assert.equal(live.location.search,'');
assert.equal(boot({reuse:live.sessionStorage}).get(),null,'terminal reload does not resurrect attempt');
for(const key of ['completedCampaignAttempts','failedCampaignAttempts']){
  const result=boot({active:session(),save:{[key]:['a']}});assert.equal(result.get(),null);assert.equal(result.sessionStorage.getItem(activeKey),null);
}
assert.equal(boot({active:session(),retired:'a'}).get(),null);
assert.equal(boot({active:{route:{id:'legacy'}}}).get().attemptId,'legacy-attempt');
console.log('Campaign host session recovery: fresh, malformed, active, retired, completed, failed, legacy and unrelated retirement passed');
