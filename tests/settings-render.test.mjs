import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('collection event bindings do not use the single-element selector',()=>{
 assert.doesNotMatch(source,/(?<!\$)\$\((['"])[^'"]+\1\)\.forEach\(/);
});
test('settings mounts recipe inbox with zero recurring or deleted entries, and binds multiple entries',()=>{
 const renderer=source.slice(source.indexOf('function renderSettings(){'),source.indexOf('function downloadBlob('));
 for(const count of [0,2]){
  const nodes=new Map(); const node=id=>{if(!nodes.has(id))nodes.set(id,{addEventListener(){}});return nodes.get(id)};
  const groups=new Map(['[data-cancel-schedule]','[data-restore-entry]'].map(key=>[key,Array.from({length:count},()=>({}))]));
  let mounted=false;
  const context={$:id=>groups.has(id)?groups.get(id)[0]||null:node(id),$$:id=>groups.get(id)||[],user:{email:'test@example.invalid'},e:String,lastSyncError:'',failedOps:[],trusted:false,APP_BUILD:'test',todoSettingsCard:()=>'',deletedCard:()=>'',exportBackup(){},exportCompleteBackup(){},importBackup(){},install(){},navigator:{},recipeInbox:{mount(host){assert.equal(host,node('#recipeInboxSettings'));mounted=true;}}};
  vm.runInNewContext(renderer+'\nrenderSettings();',context);
  assert.equal(mounted,true);
  for(const group of groups.values())for(const button of group)assert.equal(typeof button.onclick,'function');
 }
});
