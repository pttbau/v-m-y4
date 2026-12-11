// Package built static assets with standard ZIP / paths; never includes source/config files.
import fs from 'node:fs'
import path from 'node:path'
const [source, destination] = process.argv.slice(2)
if (!source || !destination) throw new Error('Provide build public directory and NEW zip destination')
const files = []
function walk(dir, prefix='') {
 for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
  const name=prefix+entry.name
  if(entry.isDirectory()) walk(path.join(dir,entry.name),name+'/')
  else if(entry.isFile() && !['_redirects','_headers','robots.txt'].includes(name)) files.push({name,data:fs.readFileSync(path.join(dir,entry.name))})
 }
}
walk(source)
const index=files.find(f=>f.name==='index.html')
if(!index) throw new Error('Missing SPA index.html; stop packaging')
index.data=Buffer.from(index.data.toString().replace('<head>','<head><meta name="robots" content="noindex,nofollow">'))
files.push({name:'_redirects',data:Buffer.from('/* /index.html 200\n')})
files.push({name:'_headers',data:Buffer.from('/*\n  X-Robots-Tag: noindex, nofollow\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n')})
files.push({name:'robots.txt',data:Buffer.from('User-agent: *\nDisallow: /\n')})
const table=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0})
const crc32=data=>{let c=0xffffffff;for(const b of data)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
let offset=0;const chunks=[],central=[]
for(const f of files){
 const n=Buffer.from(f.name),c=crc32(f.data),h=Buffer.alloc(30)
 h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt32LE(c,14);h.writeUInt32LE(f.data.length,18);h.writeUInt32LE(f.data.length,22);h.writeUInt16LE(n.length,26)
 chunks.push(h,n,f.data)
 const z=Buffer.alloc(46);z.writeUInt32LE(0x02014b50,0);z.writeUInt16LE(20,4);z.writeUInt16LE(20,6);z.writeUInt16LE(0x800,8);z.writeUInt32LE(c,16);z.writeUInt32LE(f.data.length,20);z.writeUInt32LE(f.data.length,24);z.writeUInt16LE(n.length,28);z.writeUInt32LE(offset,42)
 central.push(z,n);offset+=h.length+n.length+f.data.length
}
const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16)
fs.writeFileSync(destination,Buffer.concat([...chunks,cd,end]),{flag:'wx'})
console.log('Packaged',files.length,'static files; forward slash paths; noindex is not access control')
