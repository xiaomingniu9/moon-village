export const roles = {
  wolf: [
    "狼人",
    "狼人阵营",
    "睁眼后与已睁眼的同伴选一人袭击。有特殊狼时，睁眼只能确认自己属于狼队。白天发言阶段可自爆，直接入夜。",
  ],
  seer: [
    "预言家",
    "好人阵营 · 神职",
    "每晚查验一名其他玩家，得知对方真实阵营。未睁眼的狼人也会被验出。",
  ],
  witch: [
    "女巫",
    "好人阵营 · 神职",
    "解药和毒药各一瓶，每晚限用一瓶。不可自救，解药用完后不再得知刀口。",
  ],
  hunter: [
    "猎人",
    "好人阵营 · 神职",
    "夜里正确睁眼后获得开枪资格。被狼刀、放逐或枪击时可带走一人。被毒、自爆带走、殉情或猜错身份不能开枪。",
  ],
  guard: [
    "守卫",
    "好人阵营 · 神职",
    "每晚可守护一人免受狼刀，可以自守，不能连续两晚守同一人。同守同救时目标仍会出局。",
  ],
  villager: [
    "村民",
    "好人阵营",
    "夜间始终闭眼。白天利用下家的身份和其他人的发言找出狼人，投票将其放逐。",
  ],
  king: [
    "狼王",
    "狼人阵营 · 特殊狼",
    "随狼队睁眼时只知道自己是狼，在狼王环节单独睁眼确认后，被放逐、狼刀或枪击出局可开枪带走一人。可自刀，自爆、被毒、殉情或决斗出局不能开枪。",
  ],
  white: [
    "白狼王",
    "狼人阵营 · 特殊狼",
    "随狼队睁眼时只知道自己是狼，在白狼王环节单独睁眼确认后，白天发言期间可自爆带走一人，直接入夜。被带走者不能开枪。被动出局不能带人。",
  ],
  beauty: [
    "狼美人",
    "狼人阵营 · 特殊狼",
    "随狼队睁眼时只知道自己是狼。在狼美人环节单独睁眼确认后，每晚可魅惑一人，不能连选同一人。出局时被魅惑者殉情，无枪。确认后不能自爆或自刀，决斗落败或睁错眼则魅惑失效。",
  ],
  knight: [
    "骑士",
    "好人阵营 · 神职",
    "确认后，可在白天正常发言阶段决斗一次。选中狼人，对方出局且无法发动技能，直接入夜。选中好人，自己出局，发言继续。",
  ],
  fool: [
    "白痴",
    "好人阵营 · 神职",
    "夜间确认后，被放逐时自动翻牌留场，之后可以发言，但不能再投票或被投票。其他原因出局无法免死。",
  ],
  elder: [
    "禁言长老",
    "好人阵营 · 神职",
    "每晚可以禁言一名其他玩家，不可连续两晚选同一人。次日该玩家不能发言，仍可投票和使用技能。",
  ],
  machine: [
    "机械狼",
    "狼人阵营 · 普通模式专属",
    "与狼队互不相认，不能自爆。任选一晚学习一次，得知目标的具体身份。学通灵师或预言家可查验，学女巫得一毒，学守卫得一次强守，学猎人出局能开枪，学狼得一次双刀。其他狼全部出局后接刀。",
  ],
  medium: [
    "通灵师",
    "好人阵营 · 神职",
    "每晚查看一名其他玩家的具体身份。机械狼学习后，查验结果为其学习的身份。",
  ],
  cupid: [
    "丘比特",
    "神职 · 可变阵营",
    "首次正确睁眼时选择另外两人结为情侣。两人同阵营，丘比特仍属好人。一狼一好人时，三人组成第三方，淘汰其他所有人获胜。情侣一人出局，另一人殉情，不能开枪。",
  ],
};
export const gods = [
  "seer",
  "witch",
  "hunter",
  "guard",
  "knight",
  "fool",
  "elder",
  "medium",
  "cupid",
];
export const specials = ["king", "white", "beauty", "machine"];
export const isWolf = (role) => role === "wolf" || specials.includes(role);
// Confidence calls these roles only to confirm a card. Their skills happen outside the call.
export const passive = ["king", "white", "hunter", "knight", "fool"];
export const modes = { classic: "普通狼人杀", confidence: "自信狼人杀" };
export const isClassic = (c) => c?.mode === "classic";
export const modeName = (c) =>
  isClassic(c) ? modes.classic : modes.confidence;
export function preset(n = 9, mode = "confidence") {
  const w = Math.max(1, Math.floor(n / 3)),
    g = Math.min(4, Math.ceil(n / 3));
  return {
    mode,
    winRule: "edge",
    sheriff: true,
    n,
    w,
    specials: [],
    gods: gods.slice(0, g),
    speech: 0,
    night: 0,
  };
}
export const villagers = (c) => c.n - c.w - c.gods.length;

export const available = (key, c) => key !== "machine" || isClassic(c);
const classicSkills = {
  cupid: [
    "首夜选择另外两人结为情侣。",
    "任一人出局，另一人殉情，不能开枪。人狼情侣与丘比特组成第三方，其他玩家全部出局才赢。同阵营情侣维持原阵营，丘比特归好人。",
  ].join(""),
  wolf: "夜间与同伴一起选择袭击目标。白天发言时可以自爆，直接入夜。",
  villager: "夜间无需操作。白天根据发言和投票记录找出狼人，投票将其放逐。",
  seer: "每晚可查验一名其他玩家，得知对方所属阵营。",
  hunter: "被狼刀、放逐或枪击时可开枪带走一人。被毒、自爆带走或殉情不能开枪。",
  king: "被放逐、狼刀或枪击出局可开枪带走一人。可自刀，自爆、被毒、殉情或决斗出局不能开枪。",
  white:
    "白天发言期间可自爆带走一人，直接入夜。被带走者不能开枪。被动出局不能带人。",
  beauty:
    "与同伴选刀后可单独魅惑一人，不能连选同一人。出局时被魅惑者殉情，无枪。不能自爆或自刀，决斗落败则魅惑失效。",
  knight:
    "可在白天正常发言阶段决斗一次。选中狼人，对方出局且无法发动技能，直接入夜。选中好人，自己出局，发言继续。",
  fool: "被放逐时自动翻牌留场，之后可以发言，但不能再投票或被投票。其他原因出局无法免死。",
};
export const skillText = (key, config) =>
  (isClassic(config) && classicSkills[key]) || roles[key][2];
