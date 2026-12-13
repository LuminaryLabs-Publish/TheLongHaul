// Run at the repository root. --write refreshes only machine-derived records.
import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {deepStrictEqual,ok} from 'node:assert';
const read=p=>readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const save=(name,data)=>{
  const path='.agent/'+name+'.json';
  if(process.argv.includes('--write'))writeFileSync(path,JSON.stringify(data,null,2)+'\n');
  else deepStrictEqual(json(path),data,'Review drift in '+path);
};
const ownership=json('.agent/system-ownership.json');
for(const owner of ownership.owners){
  for(const path of [owner.source,owner.extension,...(owner.related??[])].filter(Boolean))ok(existsSync(path),path);
}
const readiness=json('.agent/platform-readiness.json');
ok(readiness.profiles.length>0);
for(const record of ['spine','performance-baseline','visual-findings','visual-review'])json('.agent/'+record+'.json');
const vendor=json('vendor/manifest.json');
for(const [path,hash] of Object.entries(vendor.sha256))deepStrictEqual(digest('vendor/'+path),hash,path);
const bootstrap=read('src/app/bootstrap.mjs');
const hosts=[...new Set([...bootstrap.matchAll(/'\.\/([\w-]+\.js)'/g)].map(m=>'src/app/'+m[1]))];
const chunks=[...read('vendor/app-runtime.js').matchAll(/^\/\/ app-chunk-(\d+)\.js$/gm)].map(m=>'src/app/app-chunk-'+m[1]+'.js');
ok(chunks.length===22&&hosts.length>=10);
const entry=Array.from(read('index.html').matchAll(/<script[^>]+src="\.\/(src\/app\/[\w-]+\.m?js)/g),m=>m[1]);
const modules=Array.from(bootstrap.matchAll(/from ['"]\.\/([\w-]+\.mjs)['"]/g),m=>'src/app/'+m[1]);
const scripts=[...new Set([...entry,...chunks,...hosts,...modules])];
const allScripts=readdirSync('src/app').filter(n=>/\.m?js$/.test(n)).map(n=>'src/app/'+n);
const unclassified=allScripts.filter(path=>!scripts.includes(path));
const hooks=Object.create(null);
for(const path of scripts){
  const src=read(path);
  for(const m of src.matchAll(/\b(?:function\s+([\w$]+)\s*\(|([\w$.]+)\s*=\s*function(?:\s+[\w$]+)?\s*\()/g)){
    const name=m[1]??m[2];
    (hooks[name]??=[]).push(path);
  }
}
for(const name of ['signTexture','createSign'])deepStrictEqual(hooks[name],['src/app/app-chunk-4.js']);
deepStrictEqual(hooks.surfaceAt,['src/app/app-chunk-7.js','src/app/app-chunk-19.js']);
const inventory=json('.agent/asset-inventory.json');
const files=readdirSync('assets',{recursive:true}).filter(p=>/\.gl(?:b|tf)$/i.test(p)).map(p=>'assets/'+p).sort();
deepStrictEqual(files,inventory.models.map(m=>m.path).sort());
for(const model of inventory.models)deepStrictEqual(digest(model.path),model.sha256,model.path);
const hashes=new Map();
for(const path of readdirSync('assets',{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.parentPath+'/'+e.name).sort()){
  const key=digest(path);
  if(!hashes.has(key))hashes.set(key,[]);
  hashes.get(key).push(path);
}
const collisions=Object.fromEntries(Object.entries(hooks).filter(([,v])=>v.length>1));
const dependencies=json('package.json');
save('legacy-audit',{
  scope:'Ordered runtime chunks and bootstrap script declarations. Static name matches include local helpers. A match is a review lead, never removal authority.',
  scripts,unclassified,collisions,identicalAssetGroups:[...hashes.values()].filter(v=>v.length>1),
  tooling:Object.keys(dependencies.devDependencies),runtime:Object.keys(dependencies.dependencies??{}),
  retired:['superseded signTexture','superseded createSign','superseded surfaceAt','per-query road neighborhood reconstruction','V3 full candidate score sort','unreachable chunk 14 pole loop (chunk 17 delegates with empty roads)'],
  retained:['V1/V2 checkpoint generation','arcade surface wrapper','procedural tree failure fallback','truck fallback','terminal resume path','campaign']
});
const pin=vendor.nexusEngineRevision;
save('nexus-capabilities',{pin,shippedExports:vendor.exports,
  worldChildrenDisabled:/createCoreWorldDomain\(\{childDomains:false/.test(read(chunks[0])),
  buildExports:vendor.exports.filter(n=>/build|openxr|webxr/i.test(n)),
  decisions:['Keep Core World and patch preparation. Require real contact parity before enabling Foundation and Features.','Preserve vehicle simulation. No alternate physics provider qualified.','Verify external Build targets separately from the game pin.']});
console.log({scripts:scripts.length,repeatedNames:Object.keys(collisions).length,assetHashes:hashes.size,models:files.length});
