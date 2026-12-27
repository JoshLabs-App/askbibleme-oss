const fs = require('fs');
const p = 'scenes4.jsonl';
const L = fs.readFileSync(p, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const idx = {}; L.forEach(o => { idx[o.book + ':' + o.chapter] = o; });

const set = (key, scene) => {
  const o = idx[key];
  if (!o) { console.log('NO KEY ' + key); return; }
  const before = o.scene.trim().split(/\s+/).length;
  o.scene = scene;
  const after = o.scene.trim().split(/\s+/).length;
  console.log((after < 60 || after > 70 ? '!! ' : '   ') + key + ' ' + before + '->' + after);
};

set('1KI:7', "Before the temple porch two immense bronze pillars rise eighteen cubits high, their capitals crowned with latticework and rows of pomegranates; the bronze sea stands on twelve oxen to one side and ten bronze stands with their basins range along the colonnade, while the metal is cast in the open air in moulds and fires.");

set('EZK:20', "In the settlement of the exiles, the elders of Israel sit in a row before Ezekiel in his plain robe, waiting to ask him a question; behind them a vision shows their forefathers on the high places, burning incense and pouring libations to the idols at a shrine, while smoke rises among the mountain shrines.");

set('EZK:25', "On the dry ridges of Ammon the neighbours of Judah clap their hands and stamp their feet, shouting a laugh of triumph as they watch Israel's land lie wasted and the sanctuary defiled; below, armed riders from the east ride in and camp on the ground, camels are folded in the open plain and sheep lie on the slopes, while from Moab and Seir the watchwords go up that Judah is no different from the other nations.");

set('EZK:29', "On the wide brown river of Egypt an enormous fish lies half submerged among the reeds, the king's hook coming down to catch the creature by the gill while smaller fish cling to its scales; the whole catch is dragged out and thrown on desert sand, where vultures and wild beasts gather, and the river the pharaoh called his own lies empty and his pride broken.");

set('EZK:30', "In Egypt the pharaoh in a linen crown-pleated robe tries to lift his sword but his arm hangs powerless, bandaged and unbound, while the Babylonian king in a scale corselet and tall helmet advances with drawn blade; the pharaoh's own sword clatters from his fingers and he groans like one fatally wounded, and the Egyptians scatter among the ruins of their own cities.");

set('HOS:12', "In the dark, Jacob in a rough sheepskin wrap grapples with a figure in the wrestling, his cloak torn and his strength nearly spent, and he holds on, weeping and begging as he struggles, until he wins; later at Bethel he meets the Lord of hosts in the clearing, who speaks there to him and to all Israel, while flocks graze in the open country beyond the low stone wall.");

set('DAN:2', "In the king's dream a colossal human figure stands on a barren plain, its head shining gold, its chest and arms silver, belly and thighs bronze, legs iron and feet of iron mingled with clay; a small stone cut from a mountain by no human hand crashes down and smashes the feet, and gold, silver, bronze, iron and clay shatter and scatter like chaff before a wind until nothing is left.");

set('ACT:17', "On the rocky height of the Areopagus in Athens, Paul in a plain brown mantle stands at the centre of a circle of philosophers, robed Athenians and foreign listeners in the hard bright sun; behind him on the crest stands a bare altar, and below spread the marble temples, colonnades and the blue sea beyond the city, while some scoff and others ask to hear him again.");

set('ACT:27', "In the fourteenth night of a storm on the sea off Asia, the small ship pitches in black water under a wind-torn sky, the sea spray washing over two hundred and seventy-six men in sodden cloaks, and Paul in a soaked brown tunic stands amidships holding up bread and blessing God before breaking it; at daybreak the hull grounds in the surf between two currents and all reach the shore.");

fs.writeFileSync(p, L.map(o => JSON.stringify({ book: o.book, chapter: o.chapter, title: o.title, scene: o.scene, chk: o.chk, refs: o.refs })).join('\n') + '\n');
