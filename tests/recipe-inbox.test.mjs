import test from 'node:test';
import assert from 'node:assert/strict';
import {planRecipe,recipeId} from '../recipe-inbox.mjs';
const filename='12345678-1234-1234-1234-123456789abc.json';
function context(existing=[],records=new Map()){let n=0;return {ingredients:existing,get:id=>records.get(id),date:'2026-12-15',stamp:'2026-12-15T00:00:00.000Z',uuid:()=>('test_'+(++n))}}
const recipe={version:1,title:'Pasta',ingredients:[{name:'Scallion',amount:'2'},{name:'Lemon'},{name:'lemon',notes:'zest'}],method:['Cook pasta.','Add lemon.'],notes:'No extra salt.'};
test('aliases, new ingredient reuse, unknown amounts and structured method',()=>{
 const ops=planRecipe(recipe,filename,context([{id:'onion',title:'Green onion',aliases:['Scallion']}]));
 assert.equal(ops.length,2);const r=ops[1].value;
 assert.equal(r.recipeIngredients[0].ingredientId,'onion');assert.equal(r.recipeIngredients[1].ingredientId,ops[0].id);
 assert.equal(r.recipeIngredients[2].ingredientId,ops[0].id);assert.equal(r.recipeIngredients[1].amount,'');assert.equal(r.method,'Cook pasta.\n\nAdd lemon.');assert.equal(r.richText,false);assert.equal(r.servings,undefined);
});
test('existing or deleted recipe is never recreated or overwritten',()=>{
 assert.deepEqual(planRecipe(recipe,filename,context([],new Map([[recipeId(filename),{deleted:true}]]))),[]);
});
test('invalid format, category, date and ambiguous aliases rejected',()=>{
 assert.throws(()=>planRecipe({...recipe,category:'Other'},filename,context()));
 assert.throws(()=>planRecipe({...recipe,date:'2026-02-30'},filename,context()));
 assert.throws(()=>planRecipe({...recipe,version:2},filename,context()));
 assert.throws(()=>planRecipe(recipe,filename,context([{id:'a',title:'Scallion'},{id:'b',title:'Green onion',aliases:['Scallion']}])));
});
