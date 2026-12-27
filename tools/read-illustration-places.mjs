/**
 * 读经地名规则（D-544 后续）：经文里的哪个写法 → 「看到」地点百科的哪一条。
 * 一条规则 = [地点 id, 经文写法（正则）, 范围]。范围：books 整卷；only 只在这些章；except 这些章不标。
 * 规矩：同名不同地、人名地名同字的，只在核对过的范围标；拿不准的不写进来（宁缺）。
 * 没写进来的和原因见文件末尾 PLACE_SKIPPED。
 */
const OT = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL".split(" ");
const GOSPELS = ["MAT", "MRK", "LUK", "JHN"];
const ACTS_ON = "ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const NT = [...GOSPELS, ...ACTS_ON];
const ALL = [...OT, ...NT];

export const PLACE_RULES = [
  ["gen_ararat", "亚拉腊", { books: OT }],
  ["gen_ur", "迦勒底的吾珥", { books: OT }],
  ["gen_babel", "巴别", { books: ["GEN"] }],
  ["gen_babel", "示拿", { only: ["GEN.10", "GEN.11"] }],
  ["gen_nineveh", "尼尼微", { books: ["GEN"] }],
  ["ke_nineveh", "尼尼微", { books: [...OT.filter((b) => b !== "GEN"), "MAT", "LUK"] }],
  /* 哈兰也是人名（罗得的父亲）：只标前面带「到、往、在、从、出、离开」的 */
  ["gen_haran", "(?<=[到往在从出开])哈兰|巴旦亚兰", { books: ["GEN"] }],
  ["gen_damascus", "大马色", { books: OT }],
  ["ap_damascus", "大马色", { books: ACTS_ON }],
  ["gen_galilee", "黑门", { books: OT }],
  ["penuel_jabbok", "雅博", { books: OT }],
  ["penuel_jabbok", "毗努伊勒", { books: ["GEN", "JDG", "1KI"] }],
  /* 示剑也是人名（哈抹的儿子）：创世记只标讲地方的三章 */
  ["penuel_jabbok", "示剑", { only: ["GEN.12", "GEN.35", "GEN.37"] }],
  ["ex_shechem_ebal", "示剑", { books: ["JOS", "JDG", "1KI", "2CH", "PSA", "JER", "HOS"], except: ["JOS.17"] }],
  ["ex_shechem_ebal", "以巴路|基利心", { books: OT }],
  ["gen_dothan", "多坍", { books: OT }],
  ["gen_bethel", "伯特利", { books: OT }],
  ["gen_moriah", "摩利亚|(?<!耶路)撒冷", { books: ["GEN", "2CH", "PSA", "HEB"] }],
  ["gen_hebron", "希伯仑|麦比拉", { books: OT }],
  /* 创 14 章的幔利是人名（亚摩利人幔利） */
  ["gen_hebron", "幔利", { books: ["GEN"], except: ["GEN.14"] }],
  ["gen_sodom", "所多玛|蛾摩拉", { books: ["GEN"] }],
  ["gen_gerar", "基拉耳", { books: OT }],
  ["gen_beersheba", "别是巴", { books: OT }],
  /* 何利人西珥是人名 */
  /* 书 15:10 的西珥山在犹大北界，是另一座 */
  ["gen_seir", "(?<!何利人)西珥(?!的儿|的子|子孙)", { books: OT, except: ["JOS.15"] }],
  ["gen_sinai_shur", "书珥", { books: ["GEN", "EXO", "1SA"] }],
  /* 约书亚记 10–11 章的歌珊在犹大南部，是另一个地方 */
  ["gen_goshen", "歌珊", { books: ["GEN", "EXO"] }],
  /* 「锡安城」「锁安城」里也有安城两个字 */
  ["gen_memphis_on", "(?<![锡锁琐])安城", { books: ["GEN"] }],
  ["gen_memphis_on", "挪弗", { books: OT }],
  ["ex_rameses", "兰塞|比东", { books: ["GEN", "EXO", "NUM"] }],
  /* 约旦河东还有一个疏割（创 33、士 8） */
  ["ex_succoth", "疏割|以倘", { books: ["EXO", "NUM"] }],
  /* 民数记、申命记里「红海的路」指亚喀巴湾方向，不标 */
  ["ex_red_sea", "红海", { books: ["EXO", "JOS", "NEH", "PSA", "ACT", "HEB"] }],
  /* 玛拉也是西罗非哈女儿的名字 */
  ["ex_elim", "玛拉", { only: ["EXO.15", "NUM.33"] }],
  ["ex_elim", "以琳", { books: ["EXO", "NUM"] }],
  ["ex_sinai", "西乃|(?<!以利)何烈", { books: ALL }],
  ["ex_midian", "米甸地", { books: ALL }],
  ["ex_kadesh", "加低斯", { books: OT }],
  ["ex_ezion_geber", "以旬迦别", { books: OT }],
  ["ex_arnon", "亚嫩", { books: OT }],
  ["ex_nebo", "尼波山|毗斯迦|摩押平原", { books: OT }],
  ["ex_paran", "巴兰的?旷野|巴兰山", { books: OT }],
  /* 吉甲不止一处：约书亚安营的吉甲只在这些卷标 */
  ["ex_gilgal", "吉甲", { books: ["JOS", "1SA", "2SA", "HOS", "AMO", "MIC"], except: ["JOS.12", "JOS.15"] }],
  ["ex_jericho", "耶利哥", { books: OT }],
  ["gp_jericho_nt", "耶利哥", { books: GOSPELS }],
  ["ex_gibeon", "基遍", { books: OT }],
  /* 示罗密、示罗尼、示罗摩是人名 */
  ["ex_shiloh", "示罗(?![密尼摩米])", { books: OT }],
  /* 夏琐同名的还有犹大南部和亚拉伯的夏琐 */
  ["ex_hazor", "(?<!隐)夏琐", { books: ["JOS", "JDG"], only: ["1SA.12", "1KI.9", "2KI.15"], except: ["JOS.15"] }],
  ["ex_ashdod", "亚实突|以革伦", { books: OT }],
  ["ex_kiriath_jearim", "基列耶琳", { books: OT }],
  /* 民 34 章的何珥山在北界，是另一座 */
  ["ex_mount_hor", "何珥山", { books: ["NUM", "DEU"], except: ["NUM.34"] }],
  ["ex_heshbon", "希实本", { books: OT }],
  ["ex_edrei", "以得来", { books: ["NUM", "DEU", "JOS"], except: ["JOS.19"] }],
  ["ex_ai", "艾城", { books: ["GEN", "JOS"] }],
  ["ex_megiddo", "米吉多", { books: OT }],
  /* 拉玛、米斯巴各有好几处：只标撒母耳的那一处 */
  ["ex_ramah", "拉玛", { books: ["1SA"], except: ["1SA.22"] }],
  ["ex_mizpah", "米斯巴", { only: ["1SA.7", "1SA.10", "JDG.20", "JDG.21", "1KI.15", "2KI.25", "JER.40", "JER.41"] }],
  ["ke_jerusalem_temple", "耶路撒冷", { books: OT }],
  ["gp_jerusalem", "耶路撒冷", { books: GOSPELS }],
  ["ap_jerusalem", "耶路撒冷", { books: ACTS_ON }],
  ["ke_gibeah", "基比亚", { books: ["JDG", "1SA", "2SA", "HOS"] }],
  ["ke_gibeah", "挪伯", { books: ["1SA", "ISA"] }],
  ["ke_adullam", "亚杜兰洞", { books: OT }],
  ["ke_engedi", "隐基底", { books: OT }],
  ["ke_ziklag", "洗革拉", { books: OT }],
  /* 新约的撒玛利亚多指地区，不标 */
  ["ke_samaria", "撒玛利亚", { books: OT }],
  ["ke_carmel", "迦密山", { books: OT }],
  /* 耶斯列还是犹大的一个城、何西阿儿子的名字 */
  ["ke_jezreel", "耶斯列(?!人)", { books: ["1KI", "2KI"], only: ["1SA.29", "2SA.4"] }],
  ["ke_sidon_zarephath", "撒勒法", { books: ["1KI", "OBA", "LUK"] }],
  ["ke_sidon_zarephath", "西顿", { books: OT }],
  ["ke_tyre", "推罗", { books: OT }],
  ["gp_tyre_sidon", "推罗|西顿", { books: GOSPELS }],
  ["ke_joppa", "约帕", { books: OT }],
  ["ap_joppa", "约帕", { books: ["ACT"] }],
  /* 示巴也是人名：只标「示巴女王」 */
  ["ke_sheba", "示巴(?=女王)", { books: ["1KI", "2CH"] }],
  ["ke_tema", "提玛", { books: ["ISA", "JER", "JOB"] }],
  ["ke_riblah", "利比拉", { books: ["2KI", "JER"] }],
  ["ke_gozan", "歌散|哈博", { books: ["2KI", "1CH", "ISA"] }],
  /* 启示录、彼得前书的巴比伦是象征说法，不标 */
  ["ke_babylon", "巴比伦|迦巴鲁河", { books: [...OT, "MAT"], only: ["ACT.7"] }],
  ["ke_susa", "书珊(?!迦)", { books: OT }],
  ["ke_ecbatana", "亚马他", { books: ["EZR"] }],
  ["ke_mahanaim", "玛哈念", { books: OT }],
  /* 诗篇题注的「迦特乐器」不标 */
  ["ke_gath", "迦特(?!希弗|临门)", { books: OT.filter((b) => b !== "PSA") }],
  ["ke_gilboa", "基利波", { books: OT }],
  ["ke_lachish", "拉吉", { books: OT }],
  ["ke_tekoa", "提哥亚", { books: ["2SA", "2CH", "NEH", "JER", "AMO"] }],
  ["ke_anathoth", "亚拿突", { books: ["JER"], only: ["ISA.10", "1KI.2"] }],
  ["sam_michmash", "密抹", { books: OT }],
  ["sam_keilah", "基伊拉", { books: ["1SA"] }],
  ["sam_endor", "隐多珥", { books: OT }],
  /* 拉巴两个字常嵌在「亚拉巴」里 */
  ["sam_rabbah", "(?<![亚基])拉巴", { books: ["2SA"], only: ["1CH.20", "DEU.3", "JER.49", "AMO.1"] }],
  ["sam_jabesh", "基列雅比", { books: OT }],
  ["sam_bethshemesh", "伯示麦", { books: ["1SA"], only: ["2KI.14", "2CH.25", "2CH.28"] }],
  ["sam_aphek", "亚弗", { only: ["1SA.4", "1SA.29"] }],
  ["sam_aphek", "以便以谢", { books: ["1SA"] }],
  ["sam_ziph", "西弗|玛云", { only: ["1SA.23", "1SA.25", "1SA.26"] }],
  ["sam_gaza", "迦萨", { books: ALL }],
  ["sam_ashkelon", "亚实基伦", { books: OT }],
  ["sam_zoan", "琐安", { books: OT }],
  ["gp_nazareth", "拿撒勒", { books: NT }],
  /* 西布伦也有一个伯利恒（书 19、士 12），不标 */
  ["gp_bethlehem", "伯利恒", { books: ["MAT", "LUK", "JHN", "RUT", "1SA", "2SA", "MIC"], only: ["GEN.35", "GEN.48", "JDG.17", "JDG.19", "1CH.11"] }],
  ["gp_bethany_jordan", "伯大尼", { only: ["JHN.1"] }],
  ["gp_bethany_olives", "伯大尼|伯法其", { books: GOSPELS, except: ["JHN.1"] }],
  ["gp_bethany_olives", "橄榄山", { books: [...GOSPELS, "ACT"] }],
  ["gp_judean_wilderness", "犹太的旷野", { only: ["MAT.3"] }],
  ["gp_cana", "迦拿", { books: ["JHN"] }],
  ["gp_capernaum", "迦百农", { books: GOSPELS }],
  ["gp_bethsaida", "伯赛大", { books: GOSPELS }],
  ["gp_gerasa", "格拉森|加大拉", { books: GOSPELS }],
  ["gp_nain", "拿因", { books: ["LUK"] }],
  ["gp_sychar", "叙加", { books: ["JHN"] }],
  ["gp_caesarea_philippi", "该撒利亚腓立比", { books: GOSPELS }],
  ["gp_emmaus", "以马忤斯", { books: ["LUK"] }],
  ["ap_caesarea", "该撒利亚", { books: ["ACT"] }],
  /* 两个安提阿：使徒行传 13、14 章两个都出现，按上下文分 */
  ["ap_antioch_syria", "安提阿", { only: ["ACT.6", "ACT.11", "ACT.15", "ACT.18", "GAL.2"] }],
  ["ap_antioch_syria", "(?<!彼西底的)安提阿", { only: ["ACT.13"] }],
  ["ap_antioch_syria", "(?<=坐船，往)安提阿", { only: ["ACT.14"] }],
  ["ap_antioch_pisidia", "彼西底的安提阿", { only: ["ACT.13"] }],
  ["ap_antioch_pisidia", "安提阿(?=和以哥念)|(?<=以哥念、)安提阿", { only: ["ACT.14"] }],
  ["ap_antioch_pisidia", "安提阿", { only: ["2TI.3"] }],
  ["ap_tarsus", "大数", { books: ["ACT"] }],
  ["ap_salamis", "撒拉米", { books: ["ACT"] }],
  ["ap_paphos", "帕弗", { books: ["ACT"] }],
  ["ap_perga", "别加", { books: ["ACT"] }],
  ["ap_iconium", "以哥念", { books: ["ACT", "2TI"] }],
  ["ap_lystra", "路司得", { books: ["ACT", "2TI"] }],
  ["ap_derbe", "特庇", { books: ["ACT"] }],
  ["ap_troas", "特罗亚", { books: ["ACT", "2CO", "2TI"] }],
  ["ap_neapolis", "尼亚波利", { books: ["ACT"] }],
  ["ap_philippi", "(?<!该撒利亚)腓立比", { books: ["ACT", "PHP", "1TH"] }],
  ["ap_thessalonica", "帖撒罗尼迦", { books: ACTS_ON }],
  ["ap_berea", "庇哩亚", { books: ["ACT"] }],
  ["ap_athens", "雅典", { books: ["ACT", "1TH"] }],
  ["ap_corinth", "哥林多", { books: ACTS_ON }],
  ["ap_ephesus", "以弗所", { books: ACTS_ON }],
  ["ap_miletus", "米利都", { books: ["ACT", "2TI"] }],
  ["ap_patmos", "拔摩", { books: ["REV"] }],
  ["ap_smyrna", "士每拿", { books: ["REV"] }],
  ["ap_pergamum", "别迦摩", { books: ["REV"] }],
  ["ap_thyatira", "推雅推喇", { books: ["ACT", "REV"] }],
  ["ap_sardis", "撒狄", { books: ["REV"] }],
  ["ap_philadelphia", "非拉铁非", { books: ["REV"] }],
  ["ap_laodicea", "老底嘉", { books: ["COL", "REV"] }],
  ["ap_myra", "每拉", { books: ["ACT"] }],
  ["ap_fair_havens", "佳澳", { books: ["ACT"] }],
  ["ap_malta", "米利大", { books: ["ACT"] }],
  ["ap_syracuse", "叙拉古", { books: ["ACT"] }],
  ["ap_rhegium", "利基翁", { books: ["ACT"] }],
  ["ap_puteoli", "部丢利", { books: ["ACT"] }],
  ["ap_rome", "罗马(?!人)", { books: ["ACT", "ROM", "2TI"] }],
];

/** 有地点资料、但经文里不标的，和原因 */
export const PLACE_SKIPPED = {
  ke_dan: "「但」是单字，和支派名、连词分不开",
  ke_persepolis: "经文里没有这个地名",
  gp_egypt_refuge: "「埃及」太泛，这一条只讲耶稣一家避难",
  gp_magdala: "经文里的抹大拉都是「抹大拉的马利亚」，标了像是在标人",
};
