import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('Explorer renders walking pace, clothing, audio channels and the Walk and Microbus modes',async()=>{
  const {outputFiles}=await build({entryPoints:['src/ui/Explorer.jsx'],bundle:true,
    platform:'node',jsx:'automatic',write:false,packages:'external',format:'cjs'});
  const mod={exports:{}};
  const load=new Function('module','exports','require',outputFiles[0].text);
  load(mod,mod.exports,createRequire(import.meta.url));
  globalThis.document={fullscreenEnabled:true};
  try{
    const render=mode=>renderToStaticMarkup(createElement(mod.exports.Explorer,{
      mode,sceneAvailable:true,traversalReady:{},vehicle:'Microbus',running:true,
      outfit:'Kurta suruwal',layers:{cycle:false},hour:6.6,places:[],
    }));
    const walk=render('Walk');
    assert.match(walk,/Run pace" aria-pressed="true"/);
    assert.match(walk,/Kurta suruwal/);
    assert.equal(walk.match(/type="range"/g).length,7);
    assert.match(walk,/Sunrise/);
    assert.match(walk,/<kbd>B<\/kbd> Microbus/);
    const bar=walk.slice(walk.indexOf('Traversal mode'));
    assert.match(bar,/>Walk /);
    assert.match(bar,/>Microbus /);
    assert.doesNotMatch(walk,/>(Drive|Sail|Fly|Explore)</);
    assert.doesNotMatch(walk,/>Brake</);
    assert.match(render('Explore'),/Traversal mode/);
  }finally{delete globalThis.document;}
});
