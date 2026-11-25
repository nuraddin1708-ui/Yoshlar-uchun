// Convert the repository's meshopt-compressed GLB to a Blender-compatible GLB.
import {readFileSync, writeFileSync} from 'node:fs';
import {MeshoptDecoder} from '../../webapp/vendor/jsm/libs/meshopt_decoder.module.js';

const [input, output] = process.argv.slice(2);
const src=readFileSync(input), jsonLength=src.readUInt32LE(12);
const doc=JSON.parse(src.subarray(20,20+jsonLength));
const start=20+jsonLength+8;
const original=src.subarray(start,start+src.readUInt32LE(start-8));
await MeshoptDecoder.ready;
const parts=[original];let offset=original.length;
for(const v of doc.bufferViews){
  const ext=v.extensions?.EXT_meshopt_compression;
  if(!ext)continue;
  const decoded=Buffer.alloc(ext.count*ext.byteStride);
  MeshoptDecoder.decodeGltfBuffer(decoded,ext.count,ext.byteStride,original.subarray(ext.byteOffset||0,(ext.byteOffset||0)+ext.byteLength),ext.mode,ext.filter);
  const pad=(4-offset%4)%4;if(pad){parts.push(Buffer.alloc(pad));offset+=pad;}
  v.buffer=0;v.byteOffset=offset;v.byteLength=decoded.length;
  delete v.extensions.EXT_meshopt_compression;if(!Object.keys(v.extensions).length)delete v.extensions;
  parts.push(decoded);offset+=decoded.length;
}
doc.buffers=[{byteLength:offset}];
for(const key of ['extensionsRequired','extensionsUsed']) if(doc[key])doc[key]=doc[key].filter(x=>x!=='EXT_meshopt_compression');
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
let bin=Buffer.concat(parts);bin=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]);
const head=Buffer.alloc(20);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+bin.length,8);head.writeUInt32LE(json.length,12);head.writeUInt32LE(0x4e4f534a,16);
const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length,0);bh.writeUInt32LE(0x004e4942,4);
writeFileSync(output,Buffer.concat([head,json,bh,bin]));
