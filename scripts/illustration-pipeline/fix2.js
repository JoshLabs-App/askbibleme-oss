const fs=require('fs');
const p=process.argv[2];
let L=fs.readFileSync(p,'utf8').trim().split('\n');
const map=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
L=L.map(l=>{const o=JSON.parse(l);const n=map[String(o.chapter)];if(n){o.scene=n.scene;if(n.chk)o.chk=n.chk;}return JSON.stringify(o);});
fs.writeFileSync(p,L.join('\n')+'\n');
