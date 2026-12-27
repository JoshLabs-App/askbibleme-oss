const fs=require('fs');
const p=process.argv[2];
let s=fs.readFileSync(p,'utf8');
const reps=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
for(const [a,b] of reps){ if(!s.includes(a)){console.log('MISS:',a.slice(0,50)); continue;} s=s.split(a).join(b); }
fs.writeFileSync(p,s);
