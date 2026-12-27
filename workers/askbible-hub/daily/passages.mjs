// 官网手机首页「一段经文，五扇门」清单（D-519）。改完跑 node workers/askbible-hub/daily/build.mjs
// 字段：ref 书卷 章:节 | zh/en 经文摘句（必须是和合本 / KJV 原文片段）| td 听到短号 + 显示标题（null = 用课程原题）
//      cd 查经题（必须是该章讲义原文片段）| sg 中文诗歌 id | sgEn 英文诗歌 id | place 地点 [中, 英] | bg 底图
// 讲道都拿文字稿核对过确实讲到这一段；换课前先核对，光看课号会配错。
const P = (ref, zh, en, td, cd, sg, sgEn, place, bg) => ({ ref, zh, en, td, cd, sg, sgEn, place, bg });
export const PASSAGES = [
  P("MRK 4:39", "「住了吧！静了吧！」风就止住，大大的平静了。", "Peace, be still. And the wind ceased, and there was a great calm.", ["36/1", "耶稣是平静风浪的主"], "风浪中耶稣在做什么？门徒怎样叫醒他？", "42264", "35169", ["加利利海", "Sea of Galilee"], "dusk-lake"),
  P("LUK 15:20", "相离还远，他父亲看见，就动了慈心，跑去抱着他的颈项", "when he was yet a great way off, his father saw him, and had compassion", ["47/11"], "小儿子一路下滑，经文用了哪些词描写？", "19930", null, ["约旦河畔", "By the Jordan"], "morning-light"),
  P("JHN 4:14", "人若喝我所赐的水就永远不渴。", "whosoever drinketh of the water that I shall give him shall never thirst", ["32/51", "约翰福音第 4 章"], "妇人进城时留下了什么？", "5112", null, ["叙加，雅各井", "Jacob’s Well, Sychar"], "snow-lake"),
  P("GEN 12:1", "你要离开本地、本族、父家，往我所要指示你的地去。", "Get thee out of thy country, and from thy kindred, and from thy father’s house, unto a land that I will shew thee", ["42/25"], "神要亚伯兰离开的是哪三样？往哪里去？", "17560", "26385", ["哈兰往迦南的路", "From Haran to Canaan"], "layered-peaks"),
  P("LUK 19:10", "人子来，为要寻找、拯救失丧的人。", "the Son of man is come to seek and to save that which was lost.", ["45/29"], "撒该是个怎样的人？他为了看耶稣遇到什么阻碍？", "49189", "19770", ["耶利哥", "Jericho"], "morning-light"),
  P("JHN 11:25", "复活在我，生命也在我。信我的人虽然死了，也必复活", "I am the resurrection, and the life: he that believeth in me, though he were dead, yet shall he live", ["32/91", "复活在我，生命也在我"], "耶稣到的时候，拉撒路死了多久？", "3742", null, ["伯大尼", "Bethany"], "cloud-sea"),
  P("ACT 9:5", "「主啊！你是谁？」主说：「我就是你所逼迫的耶稣。", "Who art thou, Lord? And the Lord said, I am Jesus whom thou persecutest", ["198/410"], "光照下来时，主对扫罗说了什么？扫罗怎样回答？", "52421", null, ["犹太与撒玛利亚", "Judea and Samaria"], "morning-light"),
  P("JHN 13:14", "我是你们的主，你们的夫子，尚且洗你们的脚，你们也当彼此洗脚。", "If I then, your Lord and Master, have washed your feet; ye also ought to wash one another’s feet.", ["32/100", "基督谦卑的爱：耶稣为门徒洗脚"], "耶稣一连做了几个动作？请按顺序数出来。", "48726", null, ["耶路撒冷", "Jerusalem"], "dusk-lake"),
  P("GEN 28:15", "我也与你同在。你无论往那里去，我必保佑你", "I am with thee, and will keep thee in all places whither thou goest", ["16/21", "创世记第 28 章"], "雅各为什么在那个地方过夜？他拿什么当枕头？", "14778", null, ["伯特利", "Bethel"], "layered-peaks"),
  P("JHN 3:16", "神爱世人，甚至将他的独生子赐给他们，叫一切信他的，不至灭亡，反得永生。", "For God so loved the world, that he gave his only begotten Son", ["32/4", "约翰福音第 3 章"], "经文给尼哥底母加了哪些身份标签？", "5855", "42001", ["耶路撒冷", "Jerusalem"], "cloud-sea"),
  P("JON 2:9", "但我必用感谢的声音献祭与你。我所许的愿，我必偿还。救恩出于耶和华。", "I will sacrifice unto thee with the voice of thanksgiving", ["215/1"], "是谁把约拿投下深渊的？", "54223", null, ["地中海边", "Mediterranean coast"], "snow-lake"),
  P("MAT 3:17", "这是我的爱子，我所喜悦的。", "This is my beloved Son, in whom I am well pleased.", ["197/11", "君王的受命与受洗"], "耶稣来受洗时，约翰的反应是什么？耶稣怎样回答？", "37313", null, ["约旦河", "Jordan River"], "snow-lake"),
  P("RUT 1:16", "你往那里去，我也往那里去；你在那里住宿，我也在那里住宿", "whither thou goest, I will go; and where thou lodgest, I will lodge", ["198/221"], "俄珥巴和路得的反应有什么不同？", "54084", null, ["摩押，亚嫩谷", "Arnon Gorge, Moab"], "layered-peaks"),
  P("JHN 9:25", "有一件事我知道，从前我是眼瞎的，如今能看见了。", "one thing I know, that, whereas I was blind, now I see.", ["32/82", "约翰福音第 9 章"], "请把瞎子对耶稣的称呼按出现顺序列出来", "23024", "13197", ["耶路撒冷", "Jerusalem"], "morning-light"),
  P("ACT 2:38", "你们各人要悔改，奉耶稣基督的名受洗，叫你们的罪得赦，就必领受所赐的圣灵", "ye shall receive the gift of the Holy Ghost.", ["198/413"], "五旬节那天出现了哪些现象？门徒发生了什么？", "49555", "yt-kDYjn-YdnD4", ["耶路撒冷", "Jerusalem"], "cloud-sea"),
  P("MRK 14:36", "求你将这杯撤去。然而，不要从我的意思，只要从你的意思。", "take away this cup from me: nevertheless not what I will, but what thou wilt.", ["34/11", "警醒祷告，免入迷惑"], "客西马尼里，耶稣祷告的内容是什么？", "3472", null, ["橄榄山一带", "Mount of Olives"], "dusk-lake"),
  P("LUK 23:43", "我实在告诉你，今日你要同我在乐园里了。", "To day shalt thou be with me in paradise.", ["198/353"], "把本章所有宣告耶稣无罪或是义人的人找出来", "1435", null, ["耶路撒冷", "Jerusalem"], "dusk-lake"),
  P("MRK 16:6", "他已经复活了，不在这里。请看安放他的地方。", "he is risen; he is not here: behold the place where they laid him.", ["198/591"], "少年人对她们说的第一句话是什么？他怎样称呼耶稣？", "4501", "29181", ["耶路撒冷", "Jerusalem"], "morning-light"),
  P("JHN 20:16", "耶稣说：「马利亚。」马利亚就转过来，用希伯来话对他说：「拉波尼！」", "Jesus saith unto her, Mary. She turned herself, and saith unto him, Rabboni", ["32/144", "基督复活了（二）"], "马利亚看见耶稣站在那里，一开始以为他是谁？", "1475", "52973", ["耶路撒冷", "Jerusalem"], "morning-light"),
  P("JHN 21:17", "约翰的儿子西门，你爱我么？", "Simon, son of Jonas, lovest thou me?", ["32/149", "彼得，你爱我吗？"], "耶稣三次问彼得，问题的措辞有什么不同？", "41984", null, ["迦百农海边", "Capernaum"], "dusk-lake"),
  P("ACT 16:31", "当信主耶稣，你和你一家都必得救。", "Believe on the Lord Jesus Christ, and thou shalt be saved, and thy house.", ["24/18", "使徒行传第 16 章"], "吕底亚是怎样的人？", "25754", null, ["腓立比", "Philippi"], "snow-lake"),
  P("DAN 6:22", "我的神差遣使者，封住狮子的口，叫狮子不伤我", "My God hath sent his angel, and hath shut the lions’ mouths", ["90/6"], "但以理知道禁令后怎样做？请列出细节。", "3661", null, ["巴比伦", "Babylon"], "layered-peaks"),
  P("ACT 17:24", "创造宇宙和其中万物的神，既是天地的主，就不住人手所造的殿", "God that made the world and all things therein", ["24/38"], "保罗在雅典看见什么？他心里怎样？接着做了什么？", "20860", null, ["雅典", "Athens"], "cloud-sea"),
  P("GEN 22:8", "我儿，神必自己预备作燔祭的羊羔。", "My son, God will provide himself a lamb for a burnt offering", ["16/17", "创世记第 22 章"], "柴、火、刀分别在谁身上或手里？", "52803", null, ["往摩利亚的路", "The way to Moriah"], "layered-peaks"),
  P("REV 21:4", "神要擦去他们一切的眼泪；不再有死亡，也不再有悲哀、哭号、疼痛", "God shall wipe away all tears from their eyes; and there shall be no more death", ["198/109"], "约翰看见什么？", "3552", "yt-ZKry2TZL2_8", ["拔摩海岛", "Patmos"], "cloud-sea"),
  P("LUK 2:11", "因今天在大卫的城里，为你们生了救主，就是主基督。", "unto you is born this day in the city of David a Saviour, which is Christ the Lord.", ["34/1", "圣诞赐下的祝福"], "天使向牧羊人报的信息里，给这个婴孩用了哪些称号？", "22079", "4458", ["伯利恒", "Bethlehem"], "dusk-lake"),
];
/** 「看到」里有 3D 现场的经文：显示「3D 现场」，其余显示地图地点 */
export const SCENES = { "MRK 4:39": 5 };
