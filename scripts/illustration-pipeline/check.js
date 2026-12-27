const fs=require('fs');
const files=process.argv.slice(2);
for(const f of files){
  const lines=fs.readFileSync(f,'utf8').split('\n').filter(l=>l.trim());
  lines.forEach((l,i)=>{
    let o;
    try{o=JSON.parse(l)}catch(e){console.log(`FAIL JSON ${f}:${i+1}`,e.message);return}
    const w=o.scene.trim().split(/\s+/).length;
    const c=[...o.chk].length;
    const t=[...o.title].length;
    const flags=[];
    if(w<60||w>70)flags.push(`words=${w}`);
    if(c<20||c>30)flags.push(`chk=${c}`);
    if(t>10)flags.push(`title=${t}`);
    if(flags.length)console.log(`${o.book} ${o.chapter} :: ${flags.join(' ')} :: ${o.chk}`);
  });
}
