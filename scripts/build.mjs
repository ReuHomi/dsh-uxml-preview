import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const manifest = JSON.parse(await readFile('package.json', 'utf8'));
await mkdir('lib',{recursive:true});
const result = await build({entryPoints:['src/dsh.js'], outfile:'lib/client.js', write:false, bundle:true, platform:'browser', format:'cjs', external:['react'], loader:{'.js':'jsx','.css':'text','.uxml':'text','.uss':'text'}, target:'chrome130', minify:true, legalComments:'inline', banner:{js:`/* See LICENSE and THIRD-PARTY-NOTICES.md. */\nwindow.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)},factory:function(require){const module={exports:{}};let exports=module.exports;`}, footer:{js:'return module.exports;}});'}});
const output = result.outputFiles[0];
// DSH's CSP blocks fetching a separate .wasm file, so Yoga must stay inline; 'AGFzbQ' is base64 of the "\0asm" magic.
if (!output.text.includes('AGFzbQ')) throw new Error('Inline Yoga WASM not included');
await writeFile(output.path, output.contents);
await writeFile('lib/index.js','export function apply() {}\n');
console.log(JSON.stringify({file:'lib/client.js',bytes:output.contents.byteLength,gzipBytes:gzipSync(output.contents).byteLength,immediately:manifest.dsh.client.immediately}));
