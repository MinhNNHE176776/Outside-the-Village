'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UI_ICON_KEYS = ['party', 'summon', 'expedition', 'building', 'map', 'overview', 'home', 'walkhome', 'rest', 'help', 'bag', 'fullscreen', 'gold', 'gems', 'food', 'wood', 'ore', 'pause', 'play', 'auto', 'manual', 'control', 'ai', 'settings', 'physical', 'fire', 'water', 'ice', 'nature', 'earth', 'wind', 'lightning', 'shadow', 'shield', 'heart', 'hammer'];
const UI_ICON_ALIASES = { sword: 'physical', leaf: 'nature', arrow: 'play', sun: 'rest', clock: 'rest' };
const icon = n => { const key = UI_ICON_ALIASES[n] || n, index = (UI_ICON_KEYS.includes(key) ? UI_ICON_KEYS.indexOf(key) : 9); return `<span class="game-icon" data-icon="${key}" style="background-position:${index % 6 * 20}% ${Math.floor(index / 6) * 20}%" aria-hidden="true"></span>`; };
function featureButton(key, label, action, attrs = '', extra = '') { return `<button class="feature-button ${extra}" data-action="${action}" ${attrs} aria-label="${label}" ${attrs.includes('title=') ? '' : `title="${label}"`}>${icon(key)}<span class="feature-caption">${label}</span></button>`; }

const EL = {
 physical: { name: 'Dũng khí', color: '#c4a668', tint: '#352b1f', symbol: '✦' },
 fire: { name: 'Lửa', color: '#d97e48', tint: '#3a241b', symbol: '♨' },
 water: { name: 'Nước', color: '#6ca4bd', tint: '#1f2e36', symbol: '◈' },
 ice: { name: 'Băng', color: '#83aebc', tint: '#223035', symbol: '❄' },
 nature: { name: 'Mộc', color: '#8ba866', tint: '#26301f', symbol: '❧' },
 earth: { name: 'Đất', color: '#b89f72', tint: '#312a1f', symbol: '⬡' },
 wind: { name: 'Gió', color: '#80b09e', tint: '#202f2b', symbol: '≋' },
 lightning: { name: 'Sét', color: '#cfb365', tint: '#342e1c', symbol: 'ϟ' },
 shadow: { name: 'Bóng tối', color: '#a88ec2', tint: '#2c2336', symbol: '☾' }
};
const ROLES = {
 dps: { name: 'Chủ công', badge: 'CHỦ CÔNG', color: '#e68352', bg: '#381e15', desc: 'Cả 3 chiêu thiên về sát thương, đột kích & bùng nổ.' },
 tank: { name: 'Đỡ đòn', badge: 'ĐỠ ĐÒN', color: '#8ab5c9', bg: '#1b2b33', desc: 'Máu/Thủ cao, khiêu khích hút quái, phản đòn & khống chế dày đặc.' },
 support: { name: 'Hỗ trợ', badge: 'HỖ TRỢ', color: '#8fd182', bg: '#1c2f1c', desc: 'Cả 3 chiêu chuyên buff công/tốc đánh, tạo giáp, hồi phục & thánh địa.' }
};
const PASSIVES = {
 physical: ['Người dẫn đường', 'Tăng 8% công cho cả đội.'],
 fire: ['Tàn lửa', 'Đòn đánh lên mục tiêu đang cháy gây thêm 20% sát thương.'],
 water: ['Dòng suối nhỏ', 'Cả đội hồi 1 máu mỗi giây khi chiến đấu.'],
 ice: ['Hơi lạnh', 'Đòn đánh thường làm chậm mục tiêu 1 giây.'],
 nature: ['Sức sống', 'Tăng 10% máu tối đa cho cả đội.'],
 earth: ['Vững như đá', 'Cả đội nhận thêm 3 phòng thủ.'],
 wind: ['Bước chân nhẹ', 'Tăng 8% tốc độ đánh cho cả đội.'],
 lightning: ['Tích điện', 'Đánh thường có 20% cơ hội gây sát thương gấp đôi.'],
 shadow: ['Khát sống', 'Đánh thường hồi máu bằng 12% sát thương gây ra.']
};
const SKILL_KEYS = ['J', 'K', 'L'];
function elementExtra(el) {
 if (el === 'fire') return { burn: 4, tag: 'thiêu đốt 4s' };
 if (el === 'ice') return { freeze: 1.6, slow: 3, tag: 'đóng băng 1.6s' };
 if (el === 'water' || el === 'wind') return { slow: 3.5, tag: 'làm chậm 3.5s' };
 if (el === 'earth') return { freeze: 1.5, tag: 'choáng 1.5s' };
 if (el === 'shadow') return { drainRatio: 0.35, tag: 'hút 35% máu' };
 if (el === 'nature') return { slow: 3, shred: 4.5, tag: 'phá giáp & trói chậm' };
 if (el === 'lightning') return { freeze: 1.2, tag: 'tê liệt 1.2s' };
 return { shred: 4.5, tag: 'phá giáp 4.5s' };
}
const _skillCache = new Map();
function getSkills(c) {
 const ch = typeof c === 'string' ? (byId[c] || HERO) : (c || HERO);
 const key = `${ch.kit || 'vanguard_dps'}:${ch.element || 'physical'}`;
 if (_skillCache.has(key)) return _skillCache.get(key);
 const el = ch.element || 'physical';
 const ex = elementExtra(el);
 const pas = PASSIVES[el] || PASSIVES.physical;
 let acts;
 if (ch.kit === 'vanguard_dps') {
  const j = el === 'lightning'
   ? { name: 'Sét liên hoàn', desc: 'Tia sét zigzag nảy qua tối đa 4 kẻ địch, gây 200% công & tê liệt nhẹ.', kind: 'chain', power: 2.0, cd: 5, chainCount: 4, freeze: 0.9 }
   : { name: 'Xung kích lướt kiếm', desc: `Lướt nhanh 145px xuyên qua địch, chém toàn bộ quái dọc đường gây 195% công & ${ex.tag}.`, kind: 'dash', power: 1.95, cd: 5, dist: 145, ...ex };
  const k = { name: 'Chiến ý cuồng nộ', desc: 'Nổ sóng kiếm khí quanh thân (145% công) và kích hoạt Cuồng Nộ (+35% Công, +35% Tốc đánh, +25% Chí mạng trong 6s).', kind: 'frenzy', power: 1.45, cd: 11, duration: 6, atkBonus: 0.35, critBonus: 0.25, radius: 155, knockback: 65 };
  const l = el === 'lightning'
   ? { name: 'Thiên lôi giáng thế', desc: 'Gọi 5 tia thiên lôi giáng liên hoàn (120% công/đòn) & choáng 1.5 giây.', kind: 'barrage', power: 1.2, cd: 15, strikes: 5, interval: 0.22, radius: 90, freeze: 1.5 }
   : { name: 'Búa trời phá trận', desc: 'Đánh dấu mục tiêu (0.7s) rồi giáng đại địa chấn gây 315% công diện rộng & choáng 2.0 giây.', kind: 'meteor', power: 3.15, cd: 15, radius: 190, delay: 0.7, freeze: 2.0, knockback: 85, ...(el === 'fire' ? { burn: 5 } : {}) };
  acts = [j, k, l];
 } else if (ch.kit === 'assassin_dps') {
  acts = [
   { name: 'Ảnh bộ đột kích', desc: `Lướt chớp nhoáng 155px xuyên địch gây 205% công, phá giáp (+25% sát thương nhận trong 5s) & ${ex.tag}.`, kind: 'dash', power: 2.05, cd: 5, dist: 155, shred: 5, ...ex },
   { name: 'Loạn trảm xoay vòng', desc: 'Xoay 360° bám theo nhân vật suốt 2.4 giây, chém 4 nhịp liên hoàn (95% công/nhịp) & phá giáp quanh thân.', kind: 'whirlwind', power: 0.95, cd: 10, radius: 138, duration: 2.4, interval: 0.6, shred: 4.5, ...(el === 'shadow' ? { drainRatio: 0.25 } : { slow: 2.5 }) },
   { name: el === 'shadow' ? 'Hố đen đoạt mệnh' : 'Lốc xoáy bão táp', desc: `Mở xoáy hút 3.5 giây liên tục cuốn gom quái vào tâm, gây 80% công mỗi nhịp${el === 'shadow' ? ' & hút 35% máu' : ' & làm chậm'}.`, kind: 'vortex', power: 0.8, cd: 14, radius: 185, duration: 3.5, interval: 0.58, ...(el === 'shadow' ? { drainRatio: 0.35 } : { slow: 4 }) }
  ];
 } else if (ch.kit === 'archer_dps') {
  acts = [
   { name: 'Mũi tên xuyên phá', desc: `Bắn mũi tên nguyên tố dài 340px xuyên hàng địch gây 205% công & ${ex.tag}.`, kind: 'pierce', power: 2.05, cd: 5, range: 340, ...ex },
   { name: 'Loạn xạ hình nón', desc: `Bắn quạt 5 mũi tên tỏa rộng phía trước (145% công/mũi), phá giáp 4.5s & ${ex.tag}.`, kind: 'volley', power: 1.45, cd: 9, range: 310, count: 5, spread: 0.9, shred: 4.5, ...ex },
   { name: 'Mưa tên cực hạn', desc: 'Gọi 5 loạt mưa tên nguyên tố giáng liên hoàn từ trên cao (112% công/đòn) lên toàn bộ quái trong tầm.', kind: 'barrage', power: 1.12, cd: 14, strikes: 5, interval: 0.22, radius: 92, ...(el === 'ice' ? { freeze: 1.5 } : { slow: 3 }) }
  ];
 } else if (ch.kit === 'mage_dps') {
  acts = [
   { name: 'Hỏa tiễn xuyên phá', desc: 'Phóng tia lửa dài 330px xuyên thẳng hàng địch, gây 215% công & thiêu đốt 4 giây.', kind: 'pierce', power: 2.15, cd: 5, range: 330, burn: 4 },
   { name: 'Biển lửa cháy sàn', desc: 'Trải thảm lửa bán kính 155px cháy liên tục 5 giây, thiêu đốt và phá giáp mọi quái đứng bên trong.', kind: 'zone', power: 0.72, cd: 10, radius: 155, duration: 5, interval: 0.72, burn: 4, shred: 4 },
   { name: 'Thiên thạch tro tàn', desc: 'Triệu hồi thiên thạch nổ sau 0.72s gây 325% công diện cực rộng & thiêu đốt 6 giây.', kind: 'meteor', power: 3.25, cd: 15, radius: 200, delay: 0.72, burn: 6 }
  ];
 } else if (ch.kit === 'guardian_tank') {
  acts = [
   { name: el === 'ice' ? 'Băng trói gom địch' : 'Địa chấn kéo sụp', desc: 'Kéo gom toàn bộ quái quanh mục tiêu vào giữa, gây 155% công & làm choáng/đóng băng 2.0 giây.', kind: 'snare', power: 1.55, cd: 6, radius: 175, freeze: 2.0, shred: 4 },
   { name: 'Khiêu khích Thiết Bích', desc: 'Khiêu khích toàn bộ quái trong 280px buộc đánh mình suốt 5s, tạo Giáp 34% HP + Phản 45% sát thương trong 6s!', kind: 'taunt', cd: 11, radius: 280, duration: 5.5, shieldRatio: 0.34, thorns: 0.45, slow: 3.5, knockback: 55 },
   { name: el === 'ice' ? 'Pháo đài cực hàn' : 'Đại địa chấn hộ vệ', desc: 'Giáng chấn động cực rộng (210px) gây 245% công, choáng/đóng băng 2.8 giây & ban Giáp 18% HP cho cả đội.', kind: 'meteor', power: 2.45, cd: 14, radius: 210, delay: 0.65, freeze: 2.8, partyShieldRatio: 0.18 }
  ];
 } else if (ch.kit === 'juggernaut_tank') {
  acts = [
   { name: 'Húc khiên phá trận', desc: 'Lao húc 125px xuyên vào bầy quái, gây 165% công, làm choáng 1.8 giây & đẩy lùi địch.', kind: 'dash', power: 1.65, cd: 6, dist: 125, freeze: 1.8, knockback: 75 },
   { name: 'Khiêu khích Bão Giáp', desc: 'Khiêu khích quái trong 270px buộc đánh mình 5s, bật Giáp 30% HP + Phản 45% sát thương & thiêu đốt/làm chậm xung quanh.', kind: 'taunt', cd: 11, radius: 270, duration: 5.5, shieldRatio: 0.30, thorns: 0.45, ...(el === 'fire' ? { burn: 4 } : { slow: 3.5 }) },
   { name: 'Búa xoay chấn động', desc: 'Xoay vũ khí hạng nặng 4 nhịp (2.4s) quanh thân (105% công/nhịp), liên tục gây choáng 0.7s & phá giáp 5s.', kind: 'whirlwind', power: 1.05, cd: 14, radius: 150, duration: 2.4, interval: 0.6, freeze: 0.7, shred: 5 }
  ];
 } else if (ch.kit === 'healer_support') {
  acts = [
   { name: 'Chúc phúc dòng chảy', desc: 'Buff cả đội +22% Công, +25% Tốc đánh trong 5 giây và ban Giáp chắn nhẹ 14% HP tối đa.', kind: 'bless', cd: 7, duration: 5, atkBonus: 0.22, haste: 5, shieldRatio: 0.14 },
   { name: 'Thánh địa hồi sinh', desc: 'Hồi ngay 24% HP cho toàn đội và dựng Vòng Thánh Địa 5 giây liên tục hồi máu cho đồng đội đứng bên trong.', kind: 'sanctuary', cd: 11, radius: 175, duration: 5, interval: 0.85, healInstant: 0.24, healTick: 0.055, defBonus: 0.2 },
   { name: 'Khúc ca bất tử', desc: 'Đại buff toàn đội: hồi 26% HP, tạo Giáp đại 36% HP, tăng +30% Tốc đánh 7s & đẩy lùi quái áp sát.', kind: 'aegis', cd: 15, duration: 7, healInstant: 0.26, shieldRatio: 0.36, haste: 7, knockback: 145 }
  ];
 } else if (ch.kit === 'war_support') {
  acts = [
   { name: 'Ngọn lửa khích lệ', desc: 'Buff cả đội +32% Công & +25% Chí mạng trong 6s, đồng thời phá giáp (+25% sát thương nhận) quái gần nhất.', kind: 'bless', cd: 7, duration: 6, atkBonus: 0.32, critBonus: 0.25, shredNear: 280 },
   { name: 'Vòng lửa cổ vũ', desc: 'Dựng Vòng Cổ Vũ 5 giây: đồng đội đứng trong nhận +25% Công và hồi 4.5% HP mỗi nhịp.', kind: 'sanctuary', cd: 11, radius: 180, duration: 5, interval: 0.85, healInstant: 0.1, healTick: 0.045, atkBonus: 0.25 },
   { name: 'Hào quang bất khuất', desc: 'Đại buff công kích toàn đội: +45% Công, +40% Tốc đánh trong 7s, tạo Giáp 28% HP & đẩy lùi địch.', kind: 'aegis', cd: 15, duration: 7, atkBonus: 0.45, haste: 7, shieldRatio: 0.28, knockback: 135 }
  ];
 } else {
  // frost_support (Yuki SSR)
  acts = [
   { name: 'Ấn ký băng giá', desc: 'Ban Giáp 18% HP & +25% Tốc đánh 5s cho cả đội, đồng thời đóng băng 1.6s quái gần nhất.', kind: 'bless', cd: 7, duration: 5, shieldRatio: 0.18, haste: 5, freezeNear: 270, freeze: 1.6 },
   { name: 'Màn sương hộ mệnh', desc: 'Dựng Vòng Tuyết 5 giây hồi máu & tăng +30% Thủ cho cả đội, đồng thời làm chậm quái áp sát.', kind: 'sanctuary', cd: 11, radius: 185, duration: 5, interval: 0.85, healInstant: 0.16, healTick: 0.05, defBonus: 0.3, slow: 3.5 },
   { name: 'Thánh ca cực hàn', desc: 'Đại buff toàn đội: Giáp 40% HP & +35% Công 7s, đồng thời đóng băng toàn bộ quái trong 240px suốt 2.5s!', kind: 'aegis', cd: 15, duration: 7, shieldRatio: 0.4, atkBonus: 0.35, freezeRadius: 240, freeze: 2.5 }
  ];
 }
 const res = [...acts, pas[0], pas[1]];
 _skillCache.set(key, res);
 return res;
}
const SKILL_KIND_ICONS = {
 dash: '<path d="M5 24C11 19 19 11 26 6l-2 8-12 10z" fill="#f0d59d"/><path d="M4 26l6-6m1-1l3 3" stroke="#d9a452" stroke-width="2.4"/><path d="M7 9c7-4 15-3 20 3" fill="none" stroke="#fff0c6" stroke-width="2.4"/>',
 frenzy: '<path d="M6 25L18 9l3 3L9 27zm20 0L14 9l-3 3 12 15z" fill="#ff9e4a"/><path d="M16 4l2.5 5 5-2-3 5 4 3-5.5 1-3 4-3-4-5.5-1 4-3-3-5 5 2z" fill="#ffe27a"/>',
 whirlwind: '<path d="M16 5a11 11 0 0 1 10 7l-4 1a7 7 0 0 0-6-4zm0 22a11 11 0 0 1-10-7l4-1a7 7 0 0 0 6 4z" fill="#a8e6cf"/><path d="M7 11l18 10M25 11L7 21" stroke="#fff3c6" stroke-width="2.4"/><circle cx="16" cy="16" r="3.4" fill="#f0c86e"/>',
 pierce: '<path d="M27 5L12 14l-7 13 13-7z" fill="#9bd8eb"/><path d="M25 7L14 15l3 3z" fill="#ffffff"/><path d="M6 10l6 6" stroke="#ffd27a" stroke-width="2"/>',
 volley: '<path d="M26 7L13 15m14 1L11 19m13 6L13 21" stroke="#e8cfa0" stroke-width="2.6"/><polygon points="27,6 21,6 24,11" fill="#ffe07d"/><polygon points="28,16 22,13 23,19" fill="#ffe07d"/><polygon points="25,26 20,21 19,27" fill="#ffe07d"/><path d="M6 11c3 3 3 8 0 12" fill="none" stroke="#b98a4a" stroke-width="2.8"/>',
 zone: '<circle cx="16" cy="16" r="10" fill="none" stroke="#e6723c" stroke-width="4" stroke-dasharray="6 3"/><path d="M16 4l2.5 5-2.5 2-2.5-2zm12 12l-5 2.5-2-2.5 2-2.5zM16 28l-2.5-5 2.5-2 2.5 2zM4 16l5-2.5 2 2.5-2 2.5z" fill="#ffd26e"/>',
 meteor: '<path d="M26 5L14 14l4 4L27 7z" fill="#ffcf6b"/><circle cx="12" cy="20" r="7" fill="#c94f2b"/><circle cx="10.5" cy="18.5" r="2.6" fill="#ffdd87"/>',
 barrage: '<path d="M9 5l-3 11 4-2-2 10 6-9-3 1 3-11zm14 1l-3 11 4-2-2 10 6-9-3 1 3-11z" fill="#ffe17a"/><ellipse cx="16" cy="26" rx="10" ry="3" fill="none" stroke="#f0c44d" stroke-width="2"/>',
 vortex: '<circle cx="16" cy="16" r="10" fill="none" stroke="#b791de" stroke-width="3" stroke-dasharray="14 6"/><circle cx="16" cy="16" r="5.5" fill="none" stroke="#f0d5ff" stroke-width="2.4" stroke-dasharray="8 5"/><circle cx="16" cy="16" r="2.6" fill="#180f21"/>',
 chain: '<polygon points="18,3 8,17 15,17 12,29 24,14 17,14" fill="#f7da6d"/>',
 snare: '<path d="M4 21h24v5H4z" fill="#8f7852"/><path d="M7 21l5-10 4 6 5-12 4 16z" fill="#c9ad78"/><path d="M16 5v7m-6 1l-3-5m15 5l3-5" stroke="#f0d9a3" stroke-width="2"/>',
 taunt: '<path d="M16 4l10 4v8c0 6-4.5 10-10 12C10.5 26 6 22 6 16V8z" fill="#8ab5c9"/><path d="M11 11l10 10M21 11L11 21" stroke="#ffe599" stroke-width="2.6"/><path d="M4 13l-2-3m28 3l2-3M4 19l-2 3m28-3l2 3" stroke="#ff965a" stroke-width="2.2"/>',
 bless: '<path d="M16 4l2.8 7.2L26 14l-7.2 2.8L16 24l-2.8-7.2L6 14l7.2-2.8z" fill="#ffe382"/><circle cx="16" cy="14" r="3" fill="#fffdf0"/><path d="M9 26h14" stroke="#9be396" stroke-width="3"/>',
 sanctuary: '<circle cx="16" cy="16" r="10.5" fill="#2c4a32" stroke="#92e39a" stroke-width="2.4"/><path d="M14 9h4v5h5v4h-5v5h-4v-5H9v-4h5z" fill="#fff2b8"/>',
 aegis: '<path d="M16 3l11 5v8c0 6.5-4.8 11-11 13C9.8 27 5 22.5 5 16V8z" fill="#e6b85c"/><path d="M10 14l3-4 3 3 3-3 3 4v4H10z" fill="#fff6d1"/>'
};
function skillIcon(elementOrSkill, slot) {
 const kind = typeof elementOrSkill === 'object' ? elementOrSkill?.kind : null;
 const body = (kind && SKILL_KIND_ICONS[kind]) || SKILL_KIND_ICONS.dash;
 return `<svg class="skill-svg" viewBox="0 0 32 32" stroke="#120c09" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
}
const JOBS = {
 cook: { name: 'Nấu nướng', desc: 'Khéo tay bên bếp than; hầm thêm khẩu phần sinh tồn.' },
 smith: { name: 'Sửa đồ', desc: 'Rèn giáo và lọc quặng đá; thu thêm quặng tại lò rèn.' },
 guard: { name: 'Canh sương', desc: 'Quan sát tinh tường trong sương tối; nhặt thêm tiền cổ.' },
 gatherer: { name: 'Hái lượm', desc: 'Tìm nấm rễ và thảo mộc; làm tốt công việc ở bếp lửa.' },
 lumber: { name: 'Đốn củi', desc: 'Kiếm củi và mảnh gỗ; làm tốt công việc ở lò rèn.' }
};
const STATIONS = {
 kitchen: { name: 'Bếp lửa trại', short: 'Bếp lửa trại', desc: 'Giữ nồi súp sôi ấm, giữ lấy sự tỉnh táo.', icon: 'food', duration: 14, roles: ['cook', 'gatherer'], buff: 'Khẩu phần nóng hổi', buffDesc: '+12% máu tối đa cho cả đội chiến đấu.', res: 'food', output: 2, x: 1740, y: 1895 },
 forge: { name: 'Lò rèn đá', short: 'Lò rèn đá', desc: 'Rèn lại thép cùn. Chuẩn bị trước khi vượt sương.', icon: 'hammer', duration: 18, roles: ['smith', 'lumber'], buff: 'Lưỡi giáo sắc bén', buffDesc: '+10% công cho cả đội chiến đấu.', res: 'ore', output: 2, x: 2260, y: 1895 },
 guard: { name: 'Chòi gác sương', short: 'Chòi gác', desc: 'Canh chừng bóng đen rình rập rìa trại.', icon: 'shield', duration: 20, roles: ['guard'], buff: 'Dò đường sương mù', buffDesc: '+12% phòng thủ cho cả đội chiến đấu.', res: 'gold', output: 30, x: 2185, y: 1765 }
};
const BUILD_TYPES = {
 kitchen: { id: 'kitchen', name: 'Bếp Dã Chiến', desc: 'Nấu nướng lương thực ngay tại vùng lãnh địa mới.', icon: 'food', duration: 14, roles: ['cook', 'gatherer'], res: 'food', output: 2, cost: { wood: 8, gold: 40 }, buff: 'kitchen', perk: 'Sản xuất 2 thức ăn / 14s (+1 nếu đúng nghề) & mở buff +12% HP.' },
 forge: { id: 'forge', name: 'Lò Rèn Tiền Đồn', desc: 'Lọc quặng và xẻ gỗ tại biên thùy.', icon: 'hammer', duration: 18, roles: ['smith', 'lumber'], res: 'ore', output: 2, cost: { wood: 10, ore: 3, gold: 60 }, buff: 'forge', perk: 'Sản xuất 2 quặng + 2 gỗ / 18s & mở buff +10% Công.' },
 guard: { id: 'guard', name: 'Chòi Canh Đèn Lồng', desc: 'Thắp sáng vùng rộng lớn và gom chiến lợi phẩm.', icon: 'shield', duration: 20, roles: ['guard'], res: 'gold', output: 35, cost: { wood: 8, ore: 2, gold: 50 }, buff: 'guard', perk: 'Sản xuất 35 vàng / 20s, chiếu sáng rộng về đêm & mở buff +12% Thủ.' },
 store: { id: 'store', name: 'Nhà Kho Biên Thùy', desc: 'Trạm tiếp tế dự trữ gỗ và lương thực tự động.', icon: 'wood', duration: 20, roles: ['lumber', 'gatherer'], res: 'wood', output: 3, cost: { wood: 12, ore: 4, gold: 80 }, buff: null, perk: 'Sản xuất 3 gỗ / 20s + tự động thưởng thêm 1 thức ăn & 15 vàng mỗi ngày.' }
};
const STAGES = [
 { id: 1, regionId: 'north', recLevel: 3, name: 'Rừng Tuyết Sương', sub: 'Bãi 1 · Phía Bắc · Đề xuất LV.3+', text: 'Bãi 1 phía Bắc dành cho đội mới khởi hành. Hãy farm yêu tinh rìa đường để lên cấp LV.3+ rồi mới phá Hang Yêu Tinh Tuyết.', difficulty: 'Bãi 1 · LV.3+', mult: 1.55, bg: '50% 10%', enemies: ['goblins-1', 'goblins-2', 'goblins-3'] },
 { id: 2, regionId: 'east', recLevel: 6, name: 'Đầm Bùn Tối', sub: 'Bãi 2 · Phía Đông · Đề xuất LV.6+', text: 'Bãi 2 phía Đông với xương khô và Hắc Pháp Sư rất mạnh. Farm quái rìa đầm để đạt LV.6+ và chiêu mộ tướng SR/SSR trước khi phá Tổ Xương.', difficulty: 'Bãi 2 · LV.6+', mult: 2.85, bg: '90% 50%', enemies: ['skeletons-1', 'wizards-3', 'skeletons-2'] },
 { id: 3, regionId: 'west', recLevel: 9, name: 'Rừng Đá Rêu', sub: 'Bãi 3 · Phía Tây · Đề xuất LV.9+', text: 'Bãi 3 phía Tây do quỷ đá cổ trấn giữ. Cần đạt LV.9+, bật đủ buff công trình và đội hình SR/SSR nâng cấp mới đủ sức phá Hang Quỷ Đá.', difficulty: 'Bãi 3 · LV.9+', mult: 4.55, bg: '10% 50%', enemies: ['ogres-1', 'skeletons-2', 'ogres-2'] },
 { id: 4, regionId: 'south', recLevel: 13, name: 'Phế Tích Hắc Ám', sub: 'Bãi 4 · Phía Nam · Đề xuất LV.13+', text: 'Bãi 4 mạnh nhất bản đồ do Thủ lĩnh Quỷ Hắc Ám trấn giữ. Đòi hỏi đội hình LV.13+ với tướng SSR nâng cấp và đủ buff sinh tồn.', difficulty: 'Bãi 4 · LV.13+', mult: 6.9, bg: '50% 90%', enemies: ['skeletons-3', 'wizards-3', 'ogres-3'] }
];
const HERO = { id: 'hero', name: 'An', element: 'physical', rarity: 4, role: 'dps', kit: 'vanguard_dps', job: 'guard', faction: 'human', asset: 'assets/hero.webp', group: 'human' };
const chars = window.CHARACTERS, byId = Object.fromEntries([...chars, HERO].map(x => [x.id, x]));
const humanChars = chars.filter(c => c.faction !== 'monster');
const monsterChars = chars.filter(c => c.faction === 'monster');
const isHuman = id => id === 'hero' || (byId[id] && byId[id].faction !== 'monster');
const SAVE = 'laphong-demo-v5';
const MAX_LEVEL = 20;
const RES_LABELS = { gold: 'vàng', gems: 'tinh thạch', food: 'thức ăn', wood: 'gỗ', ore: 'quặng' };

function xpNeeded(level) {
 return Math.round(70 * Math.pow(Math.max(1, level), 1.38));
}
function charProgress(id) {
 if (id === 'hero') {
  if (!state.hero || typeof state.hero !== 'object') state.hero = { level: 1, xp: 0, bond: 0 };
  return state.hero;
 }
 return state.owned[id] || null;
}
function upgradeCost(level) {
 return {
  gold: Math.round(75 * level * (1 + (level - 1) * 0.1)),
  wood: 2 + Math.floor(level / 2),
  ore: 1 + Math.floor(level / 3)
 };
}
function activeTeamIds() {
 const list = (state?.team || []).filter(id => id === 'hero' || (isHuman(id) && state?.owned?.[id]));
 return list.length ? [...new Set(list)].slice(0, 3) : ['hero'];
}
function deployScore(id) {
 const c = byId[id];
 const own = charProgress(id);
 if (!c || !own) return 0;
 const rarityPts = id === 'hero' ? 95 : c.rarity >= 4 ? 120 : c.rarity === 3 ? 75 : 40;
 const levelMult = 1 + (own.level - 1) * 0.28;
 const bondBonus = (own.bond || 0) * 10;
 return Math.round(rarityPts * levelMult + own.level * 12 + bondBonus);
}
function squadAverageLevel() {
 const ids = (typeof WorldMap !== 'undefined' && WorldMap.squad && WorldMap.squad().length)
  ? WorldMap.squad().map(a => a.id)
  : activeTeamIds();
 const levels = ids.map(id => charProgress(id)?.level || 1);
 return levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length);
}
function grantSquadXp(ids, xpAmount) {
 const leveled = [];
 for (const id of ids) {
  const prog = charProgress(id);
  if (!prog || prog.level >= MAX_LEVEL) continue;
  prog.xp = (prog.xp || 0) + xpAmount;
  let gained = 0;
  while (prog.level < MAX_LEVEL && prog.xp >= xpNeeded(prog.level)) {
   prog.xp -= xpNeeded(prog.level);
   prog.level++;
   gained++;
  }
  if (prog.level >= MAX_LEVEL) prog.xp = 0;
  if (gained > 0) leveled.push({ id, level: prog.level });
 }
 return leveled;
}

function fresh() {
 const owned = {};
 ['witchers-3', 'miners-2', 'warriors-1', 'witchers-1', 'archers-1'].forEach(id => owned[id] = { level: 1, xp: 0, bond: 0 });
 return {
  version: 5,
  teamV2: true,
  day: 1,
  res: { gold: 180, gems: 120, food: 12, wood: 24, ore: 6 },
  hero: { level: 1, xp: 0, bond: 0 },
  owned,
  team: ['hero', 'witchers-1', 'archers-1'],
  jobs: {
   kitchen: { worker: 'witchers-3', progress: 0, pending: 0, stash: 0 },
   forge: { worker: 'miners-2', progress: 0, pending: 0, stash: 0 },
   guard: { worker: 'warriors-1', progress: 0, pending: 0, stash: 0 }
  },
  builtPlots: {},
  exploredHex: '',
  buffs: { kitchen: false, forge: false, guard: false },
  cleared: [],
  pity: 0,
  draws: 0,
  history: [],
  survival: { fire: 85, hunger: 85, sanity: 90, clock: 0.12, rescued: [] },
  foraged: {},
  savedAt: Date.now()
 };
}

function normalizeState(s) {
 if (!s || s.version !== 5 || !s.res || !s.jobs) return fresh();
 if (!s.hero || typeof s.hero !== 'object') s.hero = { level: 1, xp: 0, bond: 0 };
 if (typeof s.hero.level !== 'number' || s.hero.level < 1) s.hero.level = 1;
 if (typeof s.hero.xp !== 'number' || s.hero.xp < 0) s.hero.xp = 0;
 if (typeof s.hero.bond !== 'number') s.hero.bond = 0;
 if (!s.survival || typeof s.survival !== 'object') s.survival = {};
 if (typeof s.survival.fire !== 'number' || Number.isNaN(s.survival.fire)) s.survival.fire = 85;
 if (typeof s.survival.hunger !== 'number' || Number.isNaN(s.survival.hunger)) s.survival.hunger = 85;
 if (typeof s.survival.sanity !== 'number' || Number.isNaN(s.survival.sanity)) s.survival.sanity = 90;
 if (typeof s.survival.clock !== 'number' || Number.isNaN(s.survival.clock)) s.survival.clock = 0.12;
 if (!Array.isArray(s.survival.rescued)) s.survival.rescued = [];
 if (!s.foraged || typeof s.foraged !== 'object') s.foraged = {};
 if (!s.builtPlots || typeof s.builtPlots !== 'object') s.builtPlots = {};
 if (typeof s.exploredHex !== 'string') s.exploredHex = '';
 if (!Array.isArray(s.cleared)) s.cleared = [];
 // Ensure monster-faction assets never leak into player's human roster or jobs
 for (const id of Object.keys(s.owned || {})) {
  if (!isHuman(id)) { delete s.owned[id]; continue; }
  if (typeof s.owned[id].xp !== 'number' || s.owned[id].xp < 0) s.owned[id].xp = 0;
 }
 if (!s.teamV2) {
  s.team = ['hero', ...(s.team || []).filter(id => id !== 'hero')].slice(0, 3);
  s.teamV2 = true;
 }
 s.team = [...new Set((s.team || []).filter(id => id === 'hero' || (isHuman(id) && s.owned[id])))].slice(0, 3);
 if (!s.team.length) s.team = ['hero'];
 for (const j of Object.values(s.jobs)) if (j.worker && !isHuman(j.worker)) j.worker = '';
 for (const b of Object.values(s.builtPlots)) if (b.worker && !isHuman(b.worker)) b.worker = '';
 return s;
}

let state;
try { state = normalizeState(JSON.parse(localStorage.getItem(SAVE))); } catch { state = fresh(); }
let page = ['home', 'roster', 'summon', 'expedition'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
let stationOpen = false, pausedBySceneMenu = false;
let selectedStation = 'kitchen', selectedChar = 'witchers-3', selectedStage = 1, rosterFilter = 'owned', search = '', mobileDetail = false, battle = null, canvas = null, ctx = null, canvasW = 0, canvasH = 0, toastTimer, modalLocked = false, pendingForageTarget = null, activePlotId = null;
const images = {}, keys = new Set();
let lastFrame = 0, lastHud = 0, homeTime = 0;
const fmt = n => Math.floor(n).toLocaleString('vi-VN');
const rarity = n => ({ 2: 'R', 3: 'SR', 4: 'SSR' })[n];
const theme = c => `--element:${EL[c.element].color};--tint:${EL[c.element].tint}`;
const sprite = (id, cls = 'sprite') => `<span class="${cls}" style="background-image:url('${byId[id].asset}')" role="img" aria-label="${byId[id].name}"></span>`;
function save() { state.savedAt = Date.now(); try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch {} }
function plotOutputAmount(b) { const cfg = BUILD_TYPES[b.type]; if (!cfg) return 0; const match = b.worker && cfg.roles.includes(byId[b.worker]?.job); return cfg.output + (match ? (b.type === 'guard' ? 15 : 1) : 0); }
function accrue(seconds) {
 for (const [id, j] of Object.entries(state.jobs)) {
  if (!j.worker) continue;
  j.progress += seconds;
  const d = STATIONS[id].duration, cycles = Math.floor(j.progress / d);
  if (cycles) { j.stash = (j.stash ?? j.pending * stationAmount(id)) + cycles * stationAmount(id); j.pending += cycles; j.progress %= d; }
 }
 for (const b of Object.values(state.builtPlots || {})) {
  const cfg = BUILD_TYPES[b.type];
  if (!cfg) continue;
  if (!b.worker && b.type !== 'store') continue;
  b.progress = (b.progress || 0) + seconds;
  const cycles = Math.floor(b.progress / cfg.duration);
  if (cycles) { b.stash = (b.stash || 0) + cycles * plotOutputAmount(b); b.pending = (b.pending || 0) + cycles; b.progress %= cfg.duration; }
 }
}
accrue(Math.min(300, Math.max(0, (Date.now() - (state.savedAt || Date.now())) / 1000)));
save();
function toast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
function resources() { return Object.entries({ gold: 'Vàng', gems: 'Tinh thạch', food: 'Thức ăn', wood: 'Gỗ', ore: 'Quặng' }).map(([id, label]) => `<span class="resource ${id}" title="${label}" aria-label="${label}: ${state.res[id]}">${icon(id)}<span data-resource="${id}">${fmt(state.res[id])}</span></span>`).join(''); }
function updateTop() { $('#resources').innerHTML = resources(); if ($('#battleResources')) $('#battleResources').innerHTML = resources(); if ($('#homeResources')) $('#homeResources').innerHTML = resources(); $('#dayLabel').textContent = 'Ngày ' + state.day; $('#dayIcon').innerHTML = icon('sun'); const qd = $('#quickDeployButton'); if (qd) qd.disabled = !!battle; const lv = $('.level-badge'); if (lv) lv.textContent = 'NGÀY ' + state.day; }
function nav() { $('#helpButton').disabled = !!battle; if (battle || page === 'home') { $('#navigation').innerHTML = ''; return; } const items = [['home', 'home', 'Trại Tàn Tro'], ['roster', 'party', 'Nhân sự'], ['summon', 'summon', 'Chiêu mộ'], ['expedition', 'expedition', 'Mở rộng đất']]; $('#navigation').innerHTML = items.map(([id, ic, label]) => `<button class="nav-button ${page === id ? 'active' : ''}" data-action="nav" data-page="${id}" ${battle ? 'disabled' : ''} title="${label}">${icon(ic)}<span>${label}</span>${id === 'roster' ? `<span class="nav-count">${Object.keys(state.owned).filter(isHuman).length}</span>` : id === 'summon' ? '<span class="nav-new"></span>' : ''}</button>`).join(''); }
function heading(eyebrow, title, desc, action = '') { return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${desc}</p></div>${action}</div>`; }
function modal(title, body, actions = '', wide = false, locked = false) { dismissSceneMenu(false); keys.clear(); CampAI.cancelMove(); modalLocked = locked; $('#modalRoot').innerHTML = `<div class="modal-backdrop"><section class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><h2>${title}</h2>${locked ? '' : `<button class="modal-close" data-action="close-modal" aria-label="Đóng">×</button>`}</div>${body}${actions ? `<div class="modal-actions">${actions}</div>` : ''}</section></div>`; setTimeout(() => $('#modalRoot button')?.focus(), 30); }
function closeModal() { stationOpen = false; if (!modalLocked) $('#modalRoot').innerHTML = ''; }
function navigate(next) { stationOpen = false; keys.clear(); CampAI.cancelMove(); if (battle) { toast('Hãy hoàn tất chuyến khai phá hoặc rút về trại trước.'); return; } page = next; mobileDetail = false; try { history.replaceState(null, '', '#' + next); } catch {} render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function render() { if (pausedBySceneMenu && battle) { battle.paused = false; pausedBySceneMenu = false; } document.body.classList.toggle('home-mode', !battle && page === 'home'); document.body.classList.toggle('battle-mode', !!battle); updateTop(); nav(); const main = $('#main'); if (battle) main.innerHTML = battlePage(); else main.innerHTML = ({ home: homePage, roster: rosterPage, summon: summonPage, expedition: expeditionPage }[page] || homePage)(); attachCanvas(); if (battle) updateBattleHud(); else if (page === 'home') { updateSurvivalHud(); if (stationOpen) showStation(); } }
function stationAmount(id) { const j = state.jobs[id], s = STATIONS[id]; const match = j.worker && s.roles.includes(byId[j.worker].job); return s.output + (match ? (id === 'guard' ? 15 : 1) : 0); }
function workerStation(id) { return buildingsEnabled() ? (Object.keys(state.jobs).find(s => state.jobs[s].worker === id) || '') : ''; }
function stationDetail() { const s = STATIONS[selectedStation], j = state.jobs[selectedStation], c = byId[j.worker]; const options = Object.keys(state.owned).filter(isHuman).sort((a, b) => Number(s.roles.includes(byId[b].job)) - Number(s.roles.includes(byId[a].job))); return `<div class="detail-card"><div class="detail-cover"><span class="cover-corner">CÔNG VIỆC SINH TỒN</span>${c ? sprite(c.id) : `<span style="font-size:64px;color:#8c7c63">⌂</span>`}</div><div class="detail-body"><h2>${s.name}</h2><div class="sub">${s.desc}</div><div class="detail-divider"></div><label class="field-label" for="workerSelect">NGƯỜI PHỤ TRÁCH <span>${c ? `${c.name} · LV.${state.owned[c.id].level}` : 'Chưa có'}</span></label><select id="workerSelect" class="select-worker" data-change="worker"><option value="">Để trống công trình</option>${options.map(id => `<option value="${id}" ${j.worker === id ? 'selected' : ''}>${byId[id].name} · ${JOBS[byId[id].job].name}${s.roles.includes(byId[id].job) ? ' ★' : ''}${state.team.includes(id) ? ' · đang trong đội' : ''}</option>`).join('')}</select><p class="worker-note">★ Đúng sở trường: thêm sản lượng. Nhận việc ở trại sẽ rời đội khai phá.</p><div class="benefit"><span class="benefit-icon">${icon(s.icon)}</span><div><strong>${s.buff}</strong><small>${s.buffDesc}</small></div></div><button class="btn primary wide" data-action="collect" data-station="${selectedStation}" ${j.pending ? '' : 'disabled'}>${icon(s.icon)}<span data-collect-label="${selectedStation}">${j.pending ? `Thu hoạch ${j.pending} lượt` : 'Đang chuẩn bị…'}</span></button><p class="small-print" style="text-align:center;margin-bottom:0">Mỗi ${s.duration} giây · ${stationAmount(selectedStation)} ${s.res === 'food' ? 'thức ăn' : s.res === 'ore' ? 'quặng + 2 gỗ' : 'vàng'}</p></div></div>`; }
function partyPreview() { const ids = activeTeamIds(); return `${ids.map(id => `<button class="party-avatar-btn ${selectedChar === id ? 'active' : ''}" data-action="character" data-id="${id}" title="${byId[id].name} · LV.${charProgress(id)?.level || 1} · ${deployScore(id)} điểm">${sprite(id, 'avatar')}<span class="party-lv">LV.${charProgress(id)?.level || 1}</span></button>`).join('')}${Array.from({ length: Math.max(0, 3 - ids.length) }, () => '<button class="plus-slot" data-action="nav" data-page="roster" aria-label="Thêm chiến binh">+</button>').join('')}`; }
function homeControlBar() { const team = activeTeamIds(); const current = CampAI.controlled(); if (current && current !== 'hero' && (!state.owned[current] || !isHuman(current))) CampAI.select(team[0] || 'hero'); const id = CampAI.controlled(); return `<div class="home-controlbar" id="homeControlPanel"><span id="controlPortrait">${id ? sprite(id, 'avatar') : icon('ai')}</span><span id="homeControlName" hidden>${id ? byId[id].name : '—'}</span><small id="homeControlHint" hidden></small><select id="homeCharacterSelect" aria-label="Chọn nhân vật điều khiển ở trại" data-change="home-character"><option value="" ${id ? '' : 'selected'}>AI tự sinh hoạt</option>${['hero', ...Object.keys(state.owned).filter(isHuman)].map(key => `<option value="${key}" ${id === key ? 'selected' : ''}>${byId[key].name} · LV.${charProgress(key)?.level || 1}${key === 'hero' ? ' (An)' : ''}</option>`).join('')}</select><button id="homeRelease" class="feature-button release-control" data-action="home-release" aria-label="Để AI tự đi" title="Để nhân vật tự sinh hoạt" ${id ? '' : 'disabled'}>${icon('ai')}<span class="feature-caption">Tự đi</span></button></div>`; }

function survivalPhase() {
 const C = window.AMBIENCE_CONFIG.survival || { duskAt: 0.55, nightAt: 0.78 };
 const t = state.survival?.clock || 0;
 return t >= C.nightAt ? 'Ban đêm' : t >= C.duskAt ? 'Hoàng hôn' : 'Ban ngày';
}

function drawDayClock() {
 const c = $('#dayClock');
 if (!c) return;
 const g = c.getContext('2d'), r = 19, cx = 22, cy = 22;
 const C = window.AMBIENCE_CONFIG.survival || { duskAt: 0.55, nightAt: 0.78 };
 const t = state.survival?.clock || 0;
 g.clearRect(0, 0, 44, 44);
 const start = -Math.PI / 2;
 const segs = [
  [0, C.duskAt, '#c4964c'],
  [C.duskAt, C.nightAt, '#8f4742'],
  [C.nightAt, 1, '#292238']
 ];
 for (const [a, b, col] of segs) {
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(cx, cy);
  g.arc(cx, cy, r, start + a * Math.PI * 2, start + b * Math.PI * 2);
  g.closePath();
  g.fill();
 }
 g.strokeStyle = '#140f0b';
 g.lineWidth = 2.5;
 g.beginPath();
 g.arc(cx, cy, r, 0, Math.PI * 2);
 g.stroke();
 // Hand
 const ang = start + t * Math.PI * 2;
 g.strokeStyle = '#f8e6bd';
 g.lineWidth = 2.4;
 g.lineCap = 'round';
 g.beginPath();
 g.moveTo(cx, cy);
 g.lineTo(cx + Math.cos(ang) * (r - 4), cy + Math.sin(ang) * (r - 4));
 g.stroke();
 g.fillStyle = '#e5b363';
 g.strokeStyle = '#140f0b';
 g.lineWidth = 1.5;
 g.beginPath();
 g.arc(cx, cy, 3.5, 0, Math.PI * 2);
 g.fill();
 g.stroke();
}

function survivalHudMarkup() {
 const s = state.survival;
 const clearedCount = 1 + state.cleared.length;
 return `<div class="survival-hud" id="survivalHud" aria-label="Trạng thái sinh tồn">
  <button class="survival-clock-btn" data-action="campfire-modal" title="Xem trạng thái lửa trại & sinh tồn">
   <canvas id="dayClock" width="44" height="44" aria-hidden="true"></canvas>
   <span class="clock-meta"><strong id="survivalDayLabel">Ngày ${state.day}</strong><small id="survivalPhase">${survivalPhase()}</small></span>
  </button>
  <button class="survival-gauge fire" data-action="stoke-fire" title="Nhấn để tiếp 2 gỗ vào đống lửa trại">
   ${icon('fire')}
   <span class="gauge-info"><small>Lửa trại <b id="fireVal">${Math.round(s.fire)}%</b></small><i class="gauge-bar"><u id="fireBar" style="width:${Math.round(s.fire)}%"></u></i></span>
  </button>
  <button class="survival-gauge hunger" data-action="feed-camp" title="Nhấn để chia 2 thức ăn cho cả nhóm">
   ${icon('food')}
   <span class="gauge-info"><small>No bụng <b id="hungerVal">${Math.round(s.hunger)}%</b></small><i class="gauge-bar"><u id="hungerBar" style="width:${Math.round(s.hunger)}%"></u></i></span>
  </button>
  <button class="survival-gauge sanity" data-action="campfire-modal" title="Tinh thần trước bóng tối dị giới">
   ${icon('shadow')}
   <span class="gauge-info"><small>Tinh thần <b id="sanityVal">${Math.round(s.sanity)}%</b></small><i class="gauge-bar"><u id="sanityBar" style="width:${Math.round(s.sanity)}%"></u></i></span>
  </button>
  <button class="survival-gauge territory" data-action="nav" data-page="expedition" title="Xem 4 hướng bóng tối, hang ổ quái và ô đất xây công trình">
   ${icon('map')}
   <span class="gauge-info"><small>Lãnh địa <b id="territoryVal">${clearedCount}/5</b></small><em>4 hướng ↗</em></span>
  </button>
 </div>`;
}

function updateSurvivalHud() {
 if (battle || page !== 'home') return;
 const s = state.survival;
 if ($('#survivalDayLabel')) $('#survivalDayLabel').textContent = 'Ngày ' + state.day;
 if ($('#survivalPhase')) $('#survivalPhase').textContent = survivalPhase();
 const fire = Math.round(s.fire), hunger = Math.round(s.hunger), sanity = Math.round(s.sanity);
 if ($('#fireVal')) $('#fireVal').textContent = fire + '%';
 if ($('#hungerVal')) $('#hungerVal').textContent = hunger + '%';
 if ($('#sanityVal')) $('#sanityVal').textContent = sanity + '%';
 if ($('#fireBar')) $('#fireBar').style.width = fire + '%';
 if ($('#hungerBar')) $('#hungerBar').style.width = hunger + '%';
 if ($('#sanityBar')) $('#sanityBar').style.width = sanity + '%';
 if ($('#territoryVal')) $('#territoryVal').textContent = (1 + state.cleared.length) + '/5';
 $('.survival-gauge.fire')?.classList.toggle('low', fire < 30);
 $('.survival-gauge.hunger')?.classList.toggle('low', hunger < 30);
 $('.survival-gauge.sanity')?.classList.toggle('low', sanity < 35);
 drawDayClock();
 updateWildHud();
}

function formatBundle(bundle) {
 return Object.entries(bundle || {}).map(([k, v]) => `+${v} ${RES_LABELS[k] || k}`).join(', ');
}
function formatCost(cost) {
 return Object.entries(cost || {}).map(([k, v]) => `${v} ${RES_LABELS[k] || k}`).join(' · ');
}
function canAfford(cost) {
 return Object.entries(cost || {}).every(([k, v]) => (state.res[k] || 0) >= v);
}

function collectForage(node) {
 if (!node || state.foraged[node.id] === state.day) return false;
 state.foraged[node.id] = state.day;
 for (const [k, v] of Object.entries(node.bundle || {})) {
  state.res[k] = (state.res[k] || 0) + v;
 }
 pendingForageTarget = null;
 save();
 updateTop();
 updateSurvivalHud();
 toast(`Nhặt ${node.label}: ${formatBundle(node.bundle)}.`);
 return true;
}

function stokeFire() {
 const C = window.AMBIENCE_CONFIG.survival;
 if (state.res.wood < C.stokeWood) { toast(`Cần ${C.stokeWood} gỗ để tiếp vào đống lửa trại.`); return false; }
 state.res.wood -= C.stokeWood;
 state.survival.fire = Math.min(100, state.survival.fire + C.stokeFire);
 state.survival.sanity = Math.min(100, state.survival.sanity + C.stokeSanity);
 save(); updateTop(); updateSurvivalHud();
 toast(`Đã thêm ${C.stokeWood} gỗ. Ngọn lửa trại bùng sáng ấm áp!`);
 return true;
}

function feedCamp() {
 const C = window.AMBIENCE_CONFIG.survival;
 if (state.res.food < C.feedFood) { toast(`Cần ${C.feedFood} thức ăn để chia khẩu phần.`); return false; }
 state.res.food -= C.feedFood;
 state.survival.hunger = Math.min(100, state.survival.hunger + C.feedHunger);
 state.survival.sanity = Math.min(100, state.survival.sanity + C.feedSanity);
 save(); updateTop(); updateSurvivalHud();
 toast(`Cả nhóm đã chia nhau khẩu phần (${C.feedFood} thức ăn).`);
 return true;
}

function buildingsEnabled() {
 return window.AMBIENCE_CONFIG.village.buildingsEnabled !== false;
}

function showCampfire() {
 const C = window.AMBIENCE_CONFIG.survival, s = state.survival;
 const unlockedRegs = window.AMBIENCE_CONFIG.world.regions.filter(r => r.stageId > 0 && state.cleared.includes(r.stageId));
 const tributes = unlockedRegs.length
  ? unlockedRegs.map(r => `<span class="reward-chip"><b>${r.name}:</b> ${formatBundle(r.tribute)} / ngày</span>`).join('')
  : '<span class="reward-chip">Chưa phá hang ổ nào · Hãy đi ra 4 hướng tối quanh làng!</span>';
 const builtCount = Object.keys(state.builtPlots || {}).length;
 const landMeta = buildingsEnabled() ? `LÃNH ĐỊA ĐÃ MỞ (${1 + state.cleared.length}/5 · ${builtCount} CÔNG TRÌNH MỚI)` : `LÃNH ĐỊA ĐÃ MỞ (${1 + state.cleared.length}/5)`;
 modal('Đống lửa trại trung tâm · Ngày ' + state.day, `<p>Ngọn lửa trại là trái tim an toàn ở giữa <b>Trại Tàn Tro</b>. Đứng quanh đây giúp cả đội hồi máu nhanh chóng trước khi tiến ra 4 hướng bóng tối.</p><div class="stats-row"><div class="stat"><b>${Math.round(s.fire)}%</b><span>LỬA TRẠI</span></div><div class="stat"><b>${Math.round(s.hunger)}%</b><span>NO BỤNG</span></div><div class="stat"><b>${Math.round(s.sanity)}%</b><span>TINH THẦN</span></div></div><div class="field-label"><span>${landMeta}</span><span>${survivalPhase().toUpperCase()}</span></div><div class="reward-chips">${tributes}</div>`, `<button class="btn secondary" data-action="stoke-fire" ${state.res.wood < C.stokeWood ? 'disabled' : ''}>${icon('wood')} Tiếp củi (${C.stokeWood} gỗ)</button><button class="btn gold" data-action="feed-camp" ${state.res.food < C.feedFood ? 'disabled' : ''}>${icon('food')} Ăn khẩu phần (${C.feedFood} thức ăn)</button><button class="btn primary" data-action="home-rest" ${state.res.gold < 20 ? 'disabled' : ''}>${icon('rest')} Qua đêm (20 vàng)</button>`, true);
}

function onLairDestroyed(region, lair) {
 if (!region || state.cleared.includes(region.stageId)) return;
 state.cleared.push(region.stageId);
 for (const [k, v] of Object.entries(region.reward || {})) {
  state.res[k] = (state.res[k] || 0) + v;
 }
 const lairXp = Math.round(140 * region.stageId * (1 + (region.stageId - 1) * 0.25));
 const sqIds = (WorldMap.squad ? WorldMap.squad().map(a => a.id) : ['hero', ...state.team]);
 const leveled = grantSquadXp(sqIds, lairXp);
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 let rescueId = null;
 if (region.rescueId && isHuman(region.rescueId) && !state.owned[region.rescueId]) rescueId = region.rescueId;
 else rescueId = humanChars.find(c => !state.owned[c.id])?.id || null;
 const rLevel = Math.max(1, region.rescueLevel || 1);
 if (rescueId) {
  state.owned[rescueId] = { level: rLevel, xp: 0, bond: 0 };
  if (!state.survival.rescued.includes(rescueId)) state.survival.rescued.push(rescueId);
 }
 state.survival.sanity = Math.min(100, state.survival.sanity + 25);
 save();
 updateTop();
 updateSurvivalHud();
 const firstPlot = buildingsEnabled() ? region.plots?.[0] : null;
 const rescueHtml = rescueId ? `<div class="benefit rescue-callout"><span class="benefit-icon">${sprite(rescueId, 'avatar')}</span><div><strong>Giải cứu người sống sót: ${byId[rescueId].name} (LV.${rLevel})</strong><small>${rarity(byId[rescueId].rarity)} · ${EL[byId[rescueId].element].name} · ${JOBS[byId[rescueId].job].name} đã gia nhập Trại Tàn Tro!</small></div></div>` : '';
 const lvHtml = leveled.length ? `<span class="reward-chip">★ Lên cấp: ${leveled.map(x => `${byId[x.id].name} LV.${x.level}`).join(', ')}</span>` : '';
 const landBanner = buildingsEnabled()
  ? `<div class="benefit"><span class="benefit-icon">${icon('building')}</span><div><strong>Lãnh địa đã mở rộng · Mở khóa ${(region.plots || []).length} ô đất xây công trình!</strong><small>Nhấn vào các ô đất <b>⚒ Xây công trình</b> trong vùng ${region.name}, nâng cấp tướng và tiến sang bãi tiếp theo!</small></div></div>`
  : `<div class="benefit"><span class="benefit-icon">${icon('expedition')}</span><div><strong>Lãnh địa đã được giải phóng · Tiền đồn sáng đèn!</strong><small>Màn sương đen tại ${region.name} đã tan. Hãy nâng cấp tướng, chiêu mộ chiến binh mạnh hơn và chinh phục bãi tiếp theo!</small></div></div>`;
 modal(`Đã phá hủy ${lair.name}!`, `<p>Hang ổ quái vật tại <b>${region.name} (${region.dir})</b> đã bị tiêu diệt tận gốc! Màn sương đen vĩnh viễn tan biến và Tiền đồn Đèn lồng đã sáng đèn.</p>${landBanner}${rescueHtml}<div class="field-label"><span>CHIẾN LỢI PHẨM PHÁ HANG Ổ</span><span>CỐNG NẠP: ${formatBundle(region.tribute)}/NGÀY</span></div><div class="reward-chips"><span class="reward-chip">+${lairXp} XP cả đội</span>${lvHtml}${Object.entries(region.reward || {}).map(([k, v]) => `<span class="reward-chip">+${v} ${RES_LABELS[k] || k}</span>`).join('')}</div>`, `<button class="btn secondary" data-action="close-modal">Tiếp tục khám phá</button>${firstPlot ? `<button class="btn primary" data-action="open-plot" data-id="${firstPlot.id}">${icon('hammer')} Xây công trình ngay</button>` : ''}`, true);
}

function workerPlot(charId) {
 return buildingsEnabled() ? (Object.keys(state.builtPlots || {}).find(pid => state.builtPlots[pid].worker === charId) || '') : '';
}

function openPlotModal(plot) {
 if (typeof plot === 'string') plot = WorldMap.allPlots().find(p => p.id === plot);
 if (!plot) return;
 activePlotId = plot.id;
 const built = state.builtPlots?.[plot.id];
 if (!built) {
  const cards = Object.values(BUILD_TYPES).map(t => {
   const ok = canAfford(t.cost);
   return `<div class="plot-build-card">
    <div class="plot-build-head">
     <span class="benefit-icon">${icon(t.icon)}</span>
     <div><strong>${t.name}</strong><small>${t.desc}</small></div>
    </div>
    <p class="worker-note" style="margin:6px 0">${t.perk}</p>
    <div class="plot-build-foot">
     <span class="tag ${ok ? 'warm' : ''}">${formatCost(t.cost)}</span>
     <button class="btn primary small" data-action="build-plot" data-plot="${plot.id}" data-type="${t.id}" ${ok ? '' : 'disabled'}>Xây dựng</button>
    </div>
   </div>`;
  }).join('');
  modal(`Xây công trình · ${plot.name}`, `<p>Vùng <b>${plot.regionName}</b> đã thuộc về lãnh địa của bạn. Chọn công trình để dựng tại ô đất này:</p><div class="plot-build-grid">${cards}</div>`, '<button class="btn secondary" data-action="close-modal">Đóng</button>', true);
  return;
 }
 const cfg = BUILD_TYPES[built.type];
 const worker = built.worker ? byId[built.worker] : null;
 const options = Object.keys(state.owned).sort((a, b) => Number(cfg.roles.includes(byId[b].job)) - Number(cfg.roles.includes(byId[a].job)));
 modal(`${cfg.name} · ${plot.regionName}`, `<div class="detail-card"><div class="detail-body"><div class="sub">${cfg.desc}</div><p class="worker-note">${cfg.perk}</p><div class="detail-divider"></div><label class="field-label" for="plotWorkerSelect">NGƯỜI PHỤ TRÁCH <span>${worker ? `${worker.name} · LV.${state.owned[worker.id].level}` : built.type === 'store' ? 'Tự vận hành (gán người để tăng thêm)' : 'Chưa có'}</span></label><select id="plotWorkerSelect" class="select-worker" data-change="plot-worker" data-plot="${plot.id}"><option value="">Để trống</option>${options.map(id => `<option value="${id}" ${built.worker === id ? 'selected' : ''}>${byId[id].name} · ${JOBS[byId[id].job].name}${cfg.roles.includes(byId[id].job) ? ' ★' : ''}${state.team.includes(id) ? ' · đang trong đội' : ''}</option>`).join('')}</select><div style="display:flex;gap:10px;margin-top:14px"><button class="btn primary wide" data-action="collect-plot" data-plot="${plot.id}" ${built.pending ? '' : 'disabled'}>${icon(cfg.icon)} ${built.pending ? `Thu hoạch ${built.pending} lượt` : 'Đang sản xuất…'}</button><button class="btn ghost small" data-action="demolish-plot" data-plot="${plot.id}">Phá dỡ (hoàn 50%)</button></div></div></div>`, '<button class="btn secondary" data-action="close-modal">Đóng</button>');
}

function buildOnPlot(plotId, type) {
 const pl = WorldMap.allPlots().find(p => p.id === plotId);
 const cfg = BUILD_TYPES[type];
 if (!pl || !cfg) return false;
 const reg = window.AMBIENCE_CONFIG.world.regions.find(r => r.id === pl.regionId);
 if (!reg || !WorldMap.isRegionUnlocked(reg)) { toast('Cần tiêu diệt hang ổ vùng này trước khi xây công trình.'); return false; }
 if (state.builtPlots[plotId]) { toast('Ô đất này đã có công trình.'); return false; }
 if (!canAfford(cfg.cost)) { toast('Chưa đủ tài nguyên để xây ' + cfg.name + '.'); return false; }
 for (const [k, v] of Object.entries(cfg.cost)) state.res[k] -= v;
 state.builtPlots[plotId] = { type, worker: '', progress: 0, pending: 1, stash: cfg.output };
 save();
 updateTop();
 updateSurvivalHud();
 closeModal();
 toast(`Đã xây ${cfg.name} tại ${pl.regionName}! Chạm vào công trình để phân công người làm hoặc thu hoạch.`);
 return true;
}

function setPlotWorker(plotId, charId) {
 const b = state.builtPlots?.[plotId];
 if (!b) return;
 if (charId && !state.owned[charId]) return;
 if (charId) {
  for (const j of Object.values(state.jobs)) if (j.worker === charId) { j.worker = ''; j.progress = 0; }
  for (const ob of Object.values(state.builtPlots)) if (ob.worker === charId) { ob.worker = ''; ob.progress = 0; }
  state.team = state.team.filter(x => x !== charId);
 }
 b.worker = charId;
 b.progress = 0;
 save();
 openPlotModal(plotId);
 toast(charId ? `${byId[charId].name} đã nhận việc tại ${BUILD_TYPES[b.type].name}.` : 'Đã rút người khỏi công trình.');
}

function collectPlot(plotId) {
 const b = state.builtPlots?.[plotId];
 if (!b || !b.pending) return false;
 const cfg = BUILD_TYPES[b.type];
 const amount = b.stash || b.pending * plotOutputAmount(b);
 state.res[cfg.res] = (state.res[cfg.res] || 0) + amount;
 if (b.type === 'forge') state.res.wood += b.pending * 2;
 if (cfg.buff) state.buffs[cfg.buff] = true;
 b.pending = 0;
 b.stash = 0;
 save();
 updateTop();
 openPlotModal(plotId);
 toast(`Đã thu hoạch ${cfg.name} (+${amount} ${RES_LABELS[cfg.res]}${b.type === 'forge' ? ' & gỗ' : ''})!`);
 return true;
}

function demolishPlot(plotId) {
 const b = state.builtPlots?.[plotId];
 if (!b) return false;
 const cfg = BUILD_TYPES[b.type];
 for (const [k, v] of Object.entries(cfg.cost || {})) state.res[k] = (state.res[k] || 0) + Math.floor(v * 0.5);
 delete state.builtPlots[plotId];
 save();
 updateTop();
 closeModal();
 toast(`Đã phá dỡ ${cfg.name} và hoàn lại 50% tài nguyên.`);
 return true;
}

function marchToRegion(regionId) {
 const reg = window.AMBIENCE_CONFIG.world.regions.find(r => r.id === regionId);
 if (!reg) return;
 closeModal();
 page = 'home';
 try { history.replaceState(null, '', '#home'); } catch {}
 render();
 CampAI.select('hero');
 refreshHomeController();
 WorldMap.follow();
 const target = WorldMap.isRegionUnlocked(reg) ? reg.center : (reg.entry || reg.center);
 CampAI.clickMove({ x: target[0], y: target[1] });
 canvas?.focus();
 toast(`Đội chiến binh đang tiến về ${reg.name} (${reg.dir})! Dùng WASD hoặc click tiếp để truy lùng hang ổ.`);
}

function updateSurvival(dt) {
 if (battle || page !== 'home' || $('#modalRoot')?.firstElementChild) return;
 const C = window.AMBIENCE_CONFIG.survival || { daySeconds: 120, duskAt: 0.55, nightAt: 0.78, fireDecayDay: 0.35, fireDecayDusk: 0.65, fireDecayNight: 1.1, hungerDecay: 0.25, sanityRegenSafe: 0.4, sanityDecayNight: 0.25, sanityDecayHazard: 0.9, sanityDecayDark: 1.8 };
 const s = state.survival;
 s.clock += dt / C.daySeconds;
 if (s.clock >= 1) {
  s.clock -= 1;
  state.day++;
  save();
  updateTop();
  toast(`Bình minh ngày ${state.day} — tài nguyên hoang dã quanh vùng đã mọc lại!`);
 }
 const isNight = s.clock >= C.nightAt, isDusk = s.clock >= C.duskAt && !isNight;
 const fireDecay = isNight ? C.fireDecayNight : isDusk ? C.fireDecayDusk : C.fireDecayDay;
 s.fire = Math.max(0, Math.min(100, s.fire - fireDecay * dt));
 s.hunger = Math.max(0, Math.min(100, s.hunger - C.hungerDecay * dt));
 const player = CampAI.playerPosition();
 const inWildDark = player && !WorldMap.isInSafeCamp(player.x, player.y) && !WorldMap.isRegionUnlocked(WorldMap.regionAt(player.x, player.y));
 const sanityDelta = s.fire <= 5 ? -C.sanityDecayDark : (s.fire < 25 || s.hunger < 25) ? -C.sanityDecayHazard : (isNight || inWildDark) ? -C.sanityDecayNight : C.sanityRegenSafe;
 s.sanity = Math.max(0, Math.min(100, s.sanity + sanityDelta * dt));

 if (player) {
  const near = WorldMap.activeForageNodes().find(n => Math.hypot(n.x - player.x, n.y - player.y) < 44);
  if (near) collectForage(near);
 }
}

function rolePill(c) {
 const key = c?.role || 'dps';
 const r = ROLES[key] || ROLES.dps;
 return `<span class="role-pill role-${key}" title="${r.desc}">${r.badge}</span>`;
}

function wildCombatBarMarkup() {
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 const sq = WorldMap.squad ? WorldMap.squad() : [];
 if (!sq.length) return '';
 const squadKey = sq.map(x => x.id).join(',');
 return `<div class="wild-combat-bar" id="wildCombatBar" data-squad="${squadKey}" aria-label="Điều khiển nhân vật chính WASD + J/K/L và kỹ năng đồng đội tự động">
  <div class="wild-combat-head">
   <span class="wild-combat-title">WASD DI CHUYỂN · J / K / L KỸ NĂNG CHÍNH</span>
   <span class="wild-auto-pill">Đồng đội: Tự dùng 3 skill theo vai trò</span>
  </div>
  <div class="wild-squad-row">${sq.map((a, i) => {
   const acts = getSkills(a.c).slice(0, 3);
   const prog = charProgress(a.id) || { level: 1, xp: 0 };
   const xpPct = prog.level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((prog.xp || 0) / xpNeeded(prog.level) * 100));
   if (i === 0) {
    return `<div class="wild-member hero-member">
     <div class="wild-member-top">${sprite(a.id, 'avatar')}<div class="wild-member-info"><b>${a.c.name} ${rolePill(a.c)} <span class="lv-pill" data-wlv="${i}">LV.${prog.level}</span></b><div class="hp-bar"><span data-whpbar="${i}" style="width:${Math.round(a.hp / a.maxHp * 100)}%"></span></div><div class="xp-bar"><span data-wxpbar="${i}" style="width:${xpPct}%"></span></div></div></div>
     <div class="wild-skills">${acts.map((sk, j) => `<button class="wild-skill-btn hero-skill-btn" style="${theme(a.c)}" data-action="wild-skill" data-member="0" data-skill="${j}" title="[${SKILL_KEYS[j]}] ${sk.name} (${sk.cd}s): ${sk.desc}">${skillIcon(sk)}<span class="cooldown-sweep" data-wsweep="0-${j}"></span><span class="cooldown-cover" data-wcd="0-${j}"></span><kbd>${SKILL_KEYS[j]}</kbd></button>`).join('')}</div>
    </div>`;
   }
   return `<div class="wild-member follower-member">
    <div class="wild-member-top">${sprite(a.id, 'avatar')}<div class="wild-member-info"><b>${a.c.name} ${rolePill(a.c)} <span class="lv-pill" data-wlv="${i}">LV.${prog.level}</span></b><div class="hp-bar"><span data-whpbar="${i}" style="width:${Math.round(a.hp / a.maxHp * 100)}%"></span></div><div class="xp-bar"><span data-wxpbar="${i}" style="width:${xpPct}%"></span></div></div></div>
    <div class="wild-skills">${acts.map((sk, j) => `<span class="wild-skill-btn follower-skill-badge" style="${theme(a.c)}" title="[Tự động] ${sk.name} (${sk.cd}s): ${sk.desc}">${skillIcon(sk)}<span class="cooldown-sweep" data-wsweep="${i}-${j}"></span><span class="cooldown-cover" data-wcd="${i}-${j}"></span></span>`).join('')}</div>
   </div>`;
  }).join('')}</div>
 </div>`;
}

function refreshWildBar() {
 const oldBar = $('#wildCombatBar');
 if (!oldBar) return;
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 const wrap = document.createElement('div');
 wrap.innerHTML = wildCombatBarMarkup();
 if (wrap.firstElementChild) oldBar.replaceWith(wrap.firstElementChild);
 updateWildHud();
}

function updateWildHud() {
 const bar = $('#wildCombatBar');
 if (!bar || !WorldMap.squad) return;
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 const sq = WorldMap.squad();
 const squadKey = sq.map(x => x.id).join(',');
 if (bar.dataset.squad !== squadKey) { refreshWildBar(); return; }
 const engaged = WorldMap.isEngaged();
 bar.classList.toggle('engaged', engaged);
 sq.forEach((a, i) => {
  const hpBar = $(`[data-whpbar="${i}"]`);
  if (hpBar) hpBar.style.width = `${Math.max(0, a.hp / a.maxHp * 100)}%`;
  const prog = charProgress(a.id) || { level: 1, xp: 0 };
  const lvEl = $(`[data-wlv="${i}"]`);
  if (lvEl) lvEl.textContent = `LV.${prog.level}`;
  const xpBar = $(`[data-wxpbar="${i}"]`);
  if (xpBar) xpBar.style.width = `${prog.level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((prog.xp || 0) / xpNeeded(prog.level) * 100))}%`;
  const acts = getSkills(a.c) || [];
  a.cd.forEach((cd, j) => {
   const cEl = $(`[data-wcd="${i}-${j}"]`);
   const sEl = $(`[data-wsweep="${i}-${j}"]`);
   if (!cEl) return;
   const maxCd = (acts[j] && acts[j].cd) || 1;
   const cooling = cd > 0.06;
   const ratio = cooling ? Math.max(0, Math.min(1, cd / maxCd)) : 0;
   cEl.textContent = cooling ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : '';
   if (sEl) {
    sEl.style.setProperty('--cd-deg', `${(ratio * 360).toFixed(1)}deg`);
    sEl.style.setProperty('--cd-ratio', ratio.toFixed(3));
   }
   cEl.parentElement.classList.toggle('cooling', cooling);
   if (cEl.parentElement.tagName === 'BUTTON') cEl.parentElement.disabled = cooling || a.hp <= 0;
  });
 });
}

function refreshHomeController() {
 const id = CampAI.controlled();
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 if ($('#homeControlPanel')) {
  $('#homeCharacterSelect').value = id || '';
  $('#homeControlName').textContent = id ? byId[id].name : '—';
  $('#homeControlHint').textContent = id ? 'WASD di chuyển · J / K / L dùng kỹ năng' : 'Chọn một người bạn để điều khiển';
  $('#homeRelease').disabled = !id;
  if ($('#controlPortrait')) $('#controlPortrait').innerHTML = id ? sprite(id, 'avatar') : icon('ai');
 }
 refreshWildBar();
}
function dismissSceneMenu() { pausedBySceneMenu = false; }
function toggleSceneMenu() {}
function sceneMenu() {
 if (battle) return `<nav class="feature-dock battle-feature-dock" aria-label="Tính năng trên màn chơi">${featureButton('home', 'Về trại', 'battle-feature', 'data-page="home"')}${featureButton('party', 'Chiến binh', 'battle-feature', 'data-page="roster"')}${featureButton('summon', 'Tìm người', 'battle-feature', 'data-page="summon"')}${featureButton('bag', 'Túi đồ', 'battle-feature', 'data-page="bag"')}${featureButton('help', 'Sinh tồn', 'battle-feature', 'data-page="help"')}</nav>`;
 const pending = Object.values(state.jobs).reduce((a, j) => a + j.pending, 0) + Object.values(state.builtPlots || {}).reduce((a, b) => a + (b.pending || 0), 0);
 const buildingBtn = buildingsEnabled() ? `<button class="feature-button" data-action="station" data-station="${selectedStation}" aria-label="Công trình" title="Phân công và thu hoạch">${icon('building')}<span class="feature-badge" data-station-badge ${pending ? '' : 'hidden'}>${pending}</span><span class="feature-caption">Công trình</span></button>` : '';
 return `<nav class="feature-dock home-feature-dock" aria-label="Tính năng trong làng"><button class="feature-button" data-action="nav" data-page="roster" aria-label="Nhân sự" title="Nhân sự">${icon('party')}<span class="feature-badge" id="residentCount">${Object.keys(state.owned).length + 1}</span><span class="feature-caption">Nhân sự</span></button>${featureButton('summon', 'Chiêu mộ', 'nav', 'data-page="summon"')}${buildingBtn}${featureButton('walkhome', 'Về nhà', 'world-home')}</nav>`;
}
function showStation() { const tabs = Object.entries(STATIONS).map(([id, a]) => `<button class="btn ${id === selectedStation ? 'primary' : 'secondary'} small" data-action="station" data-station="${id}">${a.name}</button>`).join(''); modal('Công trình làng trung tâm', `<div class="station-tabs">${tabs}</div><div class="station-dialog">${stationDetail()}</div>`, '<button class="btn secondary" data-action="close-modal">Đóng</button>'); }
function showHomeMap() { modal('Bản đồ địa bàn dị giới', `<div class="map-dialog">${WorldMap.markup().replace('width="144" height="144"', 'width="480" height="480"')}</div>`, '<button class="btn secondary" data-action="close-modal">Đóng</button>'); WorldMap.bind(); }
function homePage() { WorldMap.initWild(false); return `<div class="home-world"><div class="scene-card home-scene"><canvas id="scene" tabindex="0" aria-label="Trại Tàn Tro: làng ở trung tâm, dùng WASD di chuyển và J/K/L dùng kỹ năng để săn quái, phá hang ổ và xây công trình mở rộng lãnh địa"></canvas><div class="home-resources resources" id="homeResources">${resources()}</div>${survivalHudMarkup()}${sceneMenu()}${wildCombatBarMarkup()}${homeControlBar()}</div></div>`; }

function characterStats(c) {
 const prog = charProgress(c.id) || { level: 1, xp: 0, bond: 0 };
 const level = prog.level || 1, bond = prog.bond || 0;
 const tier = c.id === 'hero'
  ? { hp: 245, atk: 21, def: 7, hpG: 0.19, atkG: 0.18, defG: 1.6 }
  : c.rarity >= 4
   ? { hp: 295, atk: 29, def: 9, hpG: 0.20, atkG: 0.19, defG: 1.9 }
   : c.rarity === 3
    ? { hp: 215, atk: 21, def: 6, hpG: 0.18, atkG: 0.17, defG: 1.5 }
    : { hp: 155, atk: 15, def: 4, hpG: 0.16, atkG: 0.15, defG: 1.2 };
 const roleMod = c.role === 'tank'
  ? { hp: 1.24, atk: 0.92, def: 1.28 }
  : c.role === 'support'
   ? { hp: 1.08, atk: 0.92, def: 1.1 }
   : { hp: 1.0, atk: 1.12, def: 0.96 };
 const bondMult = 1 + bond * 0.06;
 return {
  hp: Math.round(tier.hp * roleMod.hp * (1 + (level - 1) * tier.hpG) * bondMult),
  atk: Math.round(tier.atk * roleMod.atk * (1 + (level - 1) * tier.atkG) * bondMult),
  def: Math.round((tier.def + (level - 1) * tier.defG) * roleMod.def)
 };
}
function skillsHTML(c) { const a = getSkills(c); return a.slice(0, 3).map((s, i) => `<div class="skill-detail"><span class="skill-symbol" style="${theme(c)}">${skillIcon(s)}</span><div><h4>${s.name}<span>CHỦ ĐỘNG ${i + 1} · ${SKILL_KEYS[i]} · ${s.cd}s</span></h4><p>${s.desc}</p></div></div>`).join('') + `<div class="skill-detail"><span class="skill-symbol" style="${theme(c)}">${icon('shield')}</span><div><h4>${a[3]}<span>BỊ ĐỘNG</span></h4><p>${a[4]}</p></div></div>`; }
function characterDetail() {
 const c = byId[selectedChar] || HERO;
 const isHero = c.id === 'hero';
 const own = charProgress(c.id);
 const stats = characterStats(c);
 const role = ROLES[c.role || 'dps'] || ROLES.dps;
 const team = activeTeamIds();
 const inTeam = team.includes(c.id);
 const work = isHero ? '' : workerStation(c.id);
 const pwork = isHero ? '' : workerPlot(c.id);
 const cost = own ? upgradeCost(own.level) : null;
 const nextXp = own ? xpNeeded(own.level) : 0;
 const xpPct = own ? (own.level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((own.xp || 0) / nextXp * 100))) : 0;
 const score = own ? deployScore(c.id) : 0;
 return `<aside class="detail-card character-detail ${mobileDetail ? 'mobile-visible' : ''}"><div class="detail-cover" style="background:${EL[c.element].tint}"><span class="cover-corner">${isHero ? 'THỦ LĨNH' : rarity(c.rarity)} · ${role.badge} · ${EL[c.element].name.toUpperCase()}</span><button class="modal-close mobile-detail-close" style="display:none;position:absolute;right:10px;top:10px;z-index:3" data-action="close-detail" aria-label="Đóng chi tiết">×</button>${sprite(c.id)}</div><div class="detail-body"><h2>${c.name} ${rolePill(c)} <span class="tag" style="vertical-align:middle">${own ? 'LV.' + own.level : 'Chưa gặp'}</span></h2><div class="sub">${role.name} (${role.desc}) · ${own ? `<b>${score} điểm ra trận</b> · ` : ''}${isHero ? 'Thủ lĩnh Trại Tàn Tro' : JOBS[c.job].name + ' ở trại'}</div><div class="stats-row"><div class="stat"><b>${stats.hp}</b><span>SINH LỰC</span></div><div class="stat"><b>${stats.atk}</b><span>CÔNG</span></div><div class="stat"><b>${stats.def}</b><span>THỦ</span></div></div>${own ? `<div class="detail-xp-row"><div class="field-label" style="margin:6px 0 4px"><span>KINH NGHIỆM CHIẾN ĐẤU</span><span>${own.level >= MAX_LEVEL ? 'TỐI ĐA' : `${own.xp || 0} / ${nextXp} XP`}</span></div><div class="xp-bar detail-xp"><span style="width:${xpPct}%"></span></div></div>` : ''}${skillsHTML(c)}<div class="detail-divider"></div><div class="benefit"><span class="benefit-icon">${icon(c.job === 'cook' ? 'food' : c.job === 'smith' ? 'hammer' : 'leaf')}</span><div><strong>Sở trường: ${JOBS[c.job].name}</strong><small>${JOBS[c.job].desc}</small></div></div><div class="action-stack">${own ? `<button class="btn ${inTeam ? 'secondary' : 'primary'} wide" data-action="team" data-id="${c.id}">${icon('party')} ${inTeam ? 'Về nghỉ cạnh lửa trại' : 'Đưa vào đội chiến đấu'}</button><button class="btn ghost wide" data-action="upgrade" data-id="${c.id}" ${own.level >= MAX_LEVEL ? 'disabled' : ''}>${own.level >= MAX_LEVEL ? `Đã đạt cấp tối đa (LV.${MAX_LEVEL})` : `Nâng cấp LV.${own.level + 1} · ${cost.gold} vàng, ${cost.wood} gỗ, ${cost.ore} quặng`}</button><p class="small-print" style="margin:2px 0">${inTeam ? 'Đang trong đội hình chính (tối đa 3 người, không bắt buộc An)' : work ? 'Đang làm tại ' + STATIONS[work].name : pwork ? 'Đang làm tại công trình biên thùy' : 'Đang nghỉ ngơi tại trại'} · Gắn kết ${own.bond}/5 (+${own.bond * 6}%)</p>` : `<button class="btn gold wide" data-action="nav" data-page="summon">Thắp đèn hiệu tìm ${c.name}</button>`}</div></div></aside>`;
}
function rosterPage() { const allHumans = [HERO, ...humanChars]; const team = activeTeamIds(); const list = allHumans.filter(c => (rosterFilter === 'all' || (rosterFilter === 'owned' ? (c.id === 'hero' || !!state.owned[c.id]) : (ROLES[rosterFilter] ? c.role === rosterFilter : c.element === rosterFilter))) && c.name.toLowerCase().includes(search.toLowerCase())); return heading('NHÂN SỰ · NGƯỜI SỐNG SÓT', 'Mỗi vai trò một bộ kỹ năng riêng: Chủ công, Đỡ đòn & Hỗ trợ.', `${Object.keys(state.owned).filter(isHuman).length + 1}/${allHumans.length} người sống sót đã hội tụ. Bạn có thể tự do xếp bất kỳ 3 chiến binh nào vào đội hình chính (không bắt buộc An) hoặc bấm Ra trận nhanh để chọn đội mạnh nhất theo cấp độ & độ hiếm!`) + `<div class="party-banner"><span class="tiny-title">ĐỘI HÌNH CHÍNH (TỐI ĐA 3)</span>${partyPreview()}<small style="margin-left:auto">LV trung bình: <b>${squadAverageLevel().toFixed(1)}</b> · ${team.length}/3 chiến binh</small><button class="btn primary small quick-deploy-btn" data-action="quick-deploy" title="Tự động chọn 3 chiến binh điểm cao nhất theo cấp độ & độ hiếm rồi ra trận ngay">Ra trận nhanh ⚔</button></div><div class="toolbar">${[['owned', 'Đã hội tụ'], ['all', 'Tất cả'], ['dps', 'Chủ công'], ['tank', 'Đỡ đòn'], ['support', 'Hỗ trợ'], ['fire', 'Lửa'], ['water', 'Nước'], ['ice', 'Băng'], ['nature', 'Mộc'], ['earth', 'Đất'], ['shadow', 'Bóng tối'], ['wind', 'Gió'], ['lightning', 'Sét']].map(([id, name]) => `<button class="filter ${rosterFilter === id ? 'active' : ''}" data-action="filter" data-filter="${id}">${name}</button>`).join('')}<input class="search" id="rosterSearch" placeholder="Tìm người sống sót…" aria-label="Tìm nhân vật" value="${esc(search)}"></div><div class="roster-layout"><div class="roster-grid">${list.map(c => { const isHero = c.id === 'hero', own = charProgress(c.id), work = isHero ? '' : workerStation(c.id), pwork = isHero ? '' : workerPlot(c.id); return `<button class="character-card ${selectedChar === c.id ? 'selected' : ''} ${own ? '' : 'card-locked'}" data-action="character" data-id="${c.id}" style="${theme(c)}"><div class="card-art"><span class="rarity">${isHero ? 'AN' : rarity(c.rarity)}</span><span class="card-job">${team.includes(c.id) ? 'ĐỘI CHÍNH' : work ? STATIONS[work].short : pwork ? 'BIÊN THÙY' : own ? 'Ở TRẠI' : 'THẤT LẠC'}</span>${sprite(c.id)}</div><div class="card-body"><div class="card-title"><strong>${c.name}</strong><small>${own ? 'LV.' + own.level : '—'}</small></div><div class="card-meta">${rolePill(c)}<span><i class="element-dot"></i>${EL[c.element].name}</span></div></div></button>`; }).join('') || '<div class="empty-state">Chưa tìm thấy người sống sót nào.</div>'}</div>${characterDetail()}</div>`; }
function summonPage() { return heading('CHIÊU MỘ · THẮP ĐÈN HIỆU', 'Tìm thêm những người bị lạc nơi dị giới.', 'Chiến binh SR (+38%) và SSR (+90%) vượt trội rõ rệt về máu, công, thủ và tăng trưởng cấp độ — cực kỳ quan trọng để chinh phục Bãi 2, Bãi 3 và Bãi 4.') + `<div class="summon-layout"><div class="summon-stage"><div class="summon-heroes">${sprite('ninjas-3')}${sprite('wizards-2')}${sprite('fighters-1')}</div><h2>Tín hiệu từ đống lửa trại</h2><p>${humanChars.length} người sống sót đang ẩn náu ngoài màn sương.<br>Dùng tinh thạch kiếm từ săn quái để thắp đèn chiêu mộ tướng mạnh.</p><div class="summon-actions"><button class="btn primary" data-action="summon" data-count="1" ${state.res.gems < 100 ? 'disabled' : ''}>${icon('summon')} Chiêu mộ 1 lần <span class="cost">100 ◈</span></button><button class="btn gold" data-action="summon" data-count="5" ${state.res.gems < 450 ? 'disabled' : ''}>Chiêu mộ 5 lần <span class="cost">450 ◈</span></button></div><span class="small-print">Tinh thạch kiếm từ săn quái & phá hang ổ · Không dùng tiền thật</span></div><aside class="summon-side"><div class="detail-card"><div class="detail-body"><div class="eyebrow">LỜI HỨA TRONG ĐÊM</div><h2>Ngọn đèn không tắt</h2><p class="sub">Chắc chắn tìm được một chiến binh SSR trong tối đa 8 lần chiêu mộ.</p><div class="progress" style="height:6px;margin:18px 0 10px"><span style="width:${state.pity / 8 * 100}%"></span></div><div class="field-label"><span>${state.pity}/8 TÍN HIỆU</span><span>${8 - state.pity} LẦN NỮA LÀ TỐI ĐA</span></div><div class="detail-divider"></div><div class="rate-row"><span style="color:#d4ab5c">SSR · Siêu mạnh</span><b>10%</b></div><div class="rate-row"><span style="color:#b192d1">SR · Tinh nhuệ</span><b>30%</b></div><div class="rate-row"><span>R · Cơ bản</span><b>60%</b></div><p class="small-print">Hội ngộ người cũ: +1 gắn kết (tối đa 5) và hoàn 20 tinh thạch. Mỗi gắn kết tăng 6% công và máu.</p></div></div><div class="detail-card"><div class="detail-body"><div class="eyebrow">NHẬT KÝ HỘI NGỘ</div><div class="summon-history">${state.history.slice(0, 5).map(h => `<div>${h.new ? '✧' : '↻'} <b>${byId[h.id].name}</b> · ${rarity(byId[h.id].rarity)} · ${h.new ? 'Người mới' : 'Gắn kết thêm'}</div>`).join('') || 'Ánh đèn đầu tiên đang chờ được thắp lên.'}</div></div></div></aside></div>`; }
function unlocked(id) { return true; }
function expeditionPage() {
 WorldMap.initWild(false);
 const stage = STAGES[selectedStage - 1] || STAGES[0];
 const terList = WorldMap.territories().filter(t => t.stageId > 0);
 const ter = terList.find(t => t.stageId === stage.id) || terList[0];
 const reg = window.AMBIENCE_CONFIG.world.regions.find(r => r.stageId === stage.id);
 const rescue = reg?.rescueId && !state.owned[reg.rescueId] ? byId[reg.rescueId] : null;
 const builtCount = (ter?.plots || []).filter(p => p.built).length;
 return heading('BỐN HƯỚNG BÓNG TỐI', 'Farm quái tăng cấp. Phá hang ổ mở đất. Chinh phục bãi tiếp theo.', 'Quái vật chia cấp độ rõ rệt từ Bãi 1 (LV.3+) đến Bãi 4 (LV.13+). Hãy farm quái vòng ngoài để tăng cấp, nâng cấp tướng và chiêu mộ chiến binh SR/SSR trước khi phá hang ổ!') + `<div class="party-banner"><span class="tiny-title">ĐỘI HÌNH CHÍNH TRÊN BẢN ĐỒ</span>${partyPreview()}<small style="margin-left:auto">LV trung bình: <b>${squadAverageLevel().toFixed(1)}</b> · ${Object.entries(state.buffs).filter(([, v]) => v).length} buff bật</small><button class="btn primary small quick-deploy-btn" data-action="quick-deploy">Ra trận nhanh ⚔</button><button class="text-link" data-action="nav" data-page="roster">Đổi đội ↗</button></div><div class="mission-layout"><div class="mission-list">${STAGES.map(s => { const t = terList.find(x => x.stageId === s.id); const cleared = state.cleared.includes(s.id); return `<button class="mission-card ${s.id === selectedStage ? 'active' : ''}" data-action="stage" data-stage="${s.id}"><div class="mission-thumb" style="background-position:${s.bg}"><b>${t?.dir || s.id}</b></div><div class="mission-content"><span class="eyebrow" style="font-size:7px">${s.difficulty}${cleared ? ' · ĐÃ MỞ RỘNG' : ' · CÒN HANG Ổ'}</span><h3>${s.name}</h3><p>${s.sub}<br>${cleared ? `Đã xây ${(t?.plots || []).filter(p => p.built).length}/${(t?.plots || []).length} công trình · Tiền đồn sáng đèn` : `Hang ổ: ${t?.lair ? `${Math.ceil(t.lair.hp)}/${t.lair.maxHp} HP` : 'Hoạt động'} · ${t?.aliveMonsters || 0} quái dọc đường`}</p></div><span class="mission-status">${cleared ? '⚑' : '☠'}</span></button>`; }).join('')}<div class="camp-note"><b>Vòng lặp sinh tồn:</b><br>Farm quái rìa bãi để lên cấp + kiếm vàng & tinh thạch → nâng cấp đội / chiêu mộ SR–SSR → phá hang ổ mở đất → tiến sang bãi tiếp theo!</div></div><aside class="detail-card"><div class="detail-body"><div class="eyebrow">HƯỚNG ${ter?.dir?.toUpperCase() || ''} · ${state.cleared.includes(stage.id) ? 'LÃNH ĐỊA CỦA BẠN' : 'VÙNG TỐI CHƯA KHAI PHÁ'}</div><h2>${stage.name}</h2><p class="sub">${stage.text}</p><div class="mission-enemies">${stage.enemies.map(id => sprite(id)).join('')}</div><div class="detail-divider"></div><div class="field-label">${state.cleared.includes(stage.id) ? `Ô ĐẤT XÂY CÔNG TRÌNH (${builtCount}/${(ter?.plots || []).length})` : 'PHẦN THƯỞNG TIÊU DIỆT HANG Ổ'}</div><div class="reward-chips">${state.cleared.includes(stage.id) ? (ter?.plots || []).map(p => `<span class="reward-chip">${p.built ? `✓ ${BUILD_TYPES[p.built.type]?.name}` : `⚒ ${p.name} (trống)`}</span>`).join('') : `<span class="reward-chip">${formatBundle(reg?.reward)}</span><span class="reward-chip">Cống nạp: ${formatBundle(reg?.tribute)}/ngày</span>${rescue ? `<span class="reward-chip">Cứu ${rescue.name} (${rarity(rescue.rarity)} · LV.${reg?.rescueLevel || 1})</span>` : ''}<span class="reward-chip">Mở 3 ô đất xây công trình</span>`}</div><div class="field-label" style="margin-top:22px">BUFF SINH TỒN TỪ LÀNG</div><div style="display:flex;gap:4px;flex-wrap:wrap">${Object.entries(STATIONS).map(([id, s]) => `<span class="tag ${state.buffs[id] ? 'warm' : ''}">${state.buffs[id] ? '✓' : '○'} ${s.short}</span>`).join('')}</div><p class="worker-note">Bạn có thể tự đi bộ bằng WASD / click trực tiếp trên bản đồ về hướng ${ter?.dir} bất cứ lúc nào.</p><button class="btn primary wide" data-action="march-region" data-region="${stage.regionId}">${icon('expedition')} ${state.cleared.includes(stage.id) ? `Đi tới ${stage.name} để xây dựng` : `Dẫn đội tiến về hướng ${ter?.dir}`} ↗</button></div></aside></div>`;
}

function setWorker(station, id) { if (id && !state.owned[id]) return; for (const j of Object.values(state.jobs)) if (j.worker === id && id) { j.worker = ''; j.progress = 0; } for (const b of Object.values(state.builtPlots || {})) if (b.worker === id && id) { b.worker = ''; b.progress = 0; } const wasTeam = state.team.includes(id); if (wasTeam && state.team.length > 1) state.team = state.team.filter(x => x !== id); state.jobs[station].worker = id; state.jobs[station].progress = 0; save(); render(); toast(id ? `${byId[id].name} nhận việc ở ${STATIONS[station].name}${wasTeam ? ' và tạm rời đội hình chính' : ''}.` : 'Công trình đang để trống.'); }
function collect(id, silent = false) { const j = state.jobs[id]; if (!j.pending) return false; const amount = j.stash ?? j.pending * stationAmount(id); state.res[STATIONS[id].res] += amount; if (id === 'forge') state.res.wood += j.pending * 2; state.buffs[id] = true; j.pending = 0; j.stash = 0; if (!silent) toast(`Đã thu hoạch ${STATIONS[id].name}. Buff chiến đấu đã kích hoạt!`); save(); return true; }
function toggleTeam(id) {
 if (id !== 'hero' && !state.owned[id]) return;
 state.team = activeTeamIds();
 if (state.team.includes(id)) {
  if (state.team.length <= 1) { toast('Đội chiến đấu cần ít nhất 1 chiến binh.'); return; }
  state.team = state.team.filter(x => x !== id);
  if (CampAI.controlled && CampAI.controlled() === id) CampAI.select(state.team[0]);
  toast(`${byId[id].name} về nghỉ cạnh đống lửa.`);
 } else {
  if (state.team.length >= 3) { toast('Đội đã đủ 3 chiến binh. Cho một người nghỉ trước nhé.'); return; }
  const s = workerStation(id); if (s) { state.jobs[s].worker = ''; state.jobs[s].progress = 0; }
  const pw = workerPlot(id); if (pw) { state.builtPlots[pw].worker = ''; state.builtPlots[pw].progress = 0; }
  state.team.push(id);
  toast(`${byId[id].name} đã gia nhập đội hình chính!`);
 }
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 save();
 render();
}
function quickDeploy() {
 if (battle) return;
 const pool = [...new Set(['hero', ...Object.keys(state.owned).filter(isHuman)])];
 const ranked = pool.sort((a, b) => {
  const diff = deployScore(b) - deployScore(a);
  if (diff) return diff;
  const ca = byId[a], cb = byId[b];
  const pa = charProgress(a), pb = charProgress(b);
  if ((cb?.rarity || 0) !== (ca?.rarity || 0)) return (cb?.rarity || 0) - (ca?.rarity || 0);
  if ((pb?.level || 1) !== (pa?.level || 1)) return (pb?.level || 1) - (pa?.level || 1);
  return (pb?.bond || 0) - (pa?.bond || 0);
 });
 const best = ranked.slice(0, 3);
 if (!best.length) return;
 for (const id of best) {
  const s = workerStation(id); if (s) { state.jobs[s].worker = ''; state.jobs[s].progress = 0; }
  const pw = workerPlot(id); if (pw) { state.builtPlots[pw].worker = ''; state.builtPlots[pw].progress = 0; }
 }
 state.team = best;
 if (CampAI.select) CampAI.select(best[0]);
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 save();
 closeModal();
 if (page !== 'home') navigate('home');
 else { refreshHomeController(); render(); }
 toast(`⚔ Ra trận nhanh! Đội mạnh nhất: ${best.map(id => `${byId[id].name} (${deployScore(id)}đ)`).join(' · ')}.`);
}
function upgrade(id) {
 const own = charProgress(id);
 if (!own || own.level >= MAX_LEVEL) return;
 const cost = upgradeCost(own.level);
 if (state.res.gold < cost.gold || state.res.wood < cost.wood || state.res.ore < cost.ore) {
  toast(`Cần ${cost.gold} vàng, ${cost.wood} gỗ và ${cost.ore} quặng. Hãy farm quái hoặc thu hoạch công trình.`);
  return;
 }
 state.res.gold -= cost.gold;
 state.res.wood -= cost.wood;
 state.res.ore -= cost.ore;
 own.level++;
 own.xp = 0;
 if (WorldMap.syncSquad) WorldMap.syncSquad();
 save();
 render();
 toast(`${byId[id].name} lên cấp LV.${own.level}! Sinh lực, công và thủ tăng mạnh.`);
}
function summon(count) { const cost = count === 5 ? 450 : 100; if (state.res.gems < cost) { toast('Chưa đủ tinh thạch. Săn quái và phá hang ổ để kiếm thêm nhé.'); return; } state.res.gems -= cost; const results = []; for (let i = 0; i < count; i++) { const roll = Math.random(), tier = state.pity >= 7 ? 4 : roll < .1 ? 4 : roll < .4 ? 3 : 2; const pool = humanChars.filter(c => c.rarity === tier), c = pool[Math.floor(Math.random() * pool.length)], isNew = !state.owned[c.id]; if (isNew) state.owned[c.id] = { level: 1, xp: 0, bond: 0 }; else { state.owned[c.id].bond = Math.min(5, state.owned[c.id].bond + 1); state.res.gems += 20; } state.pity = tier === 4 ? 0 : state.pity + 1; state.draws++; const result = { id: c.id, new: isNew }; results.push(result); state.history.unshift(result); } state.history = state.history.slice(0, 20); save(); render(); modal(count === 1 ? 'Một người lạc đường đã tới.' : 'Những ánh đèn đã được đáp lời.', `<p>${results.some(x => x.new) ? 'Trại Tàn Tro vừa có thêm người đồng hành sống sót.' : 'Người quen trở về bên đống lửa, gắn kết thêm bền chặt.'}</p><div class="summon-reveal ${count === 1 ? 'single' : ''}">${results.map((r, i) => { const c = byId[r.id]; return `<div class="reveal-item" style="${theme(c)};animation-delay:${i * .09}s">${sprite(c.id)}<strong>${c.name}</strong><small>${rolePill(c)} ${rarity(c.rarity)} · ${EL[c.element].name}</small><span class="tag ${r.new ? 'warm' : ''}">${r.new ? 'NGƯỜI MỚI' : '+1 gắn kết · +20 ◈'}</span></div>`; }).join('')}</div>`, `<button class="btn secondary" data-action="close-modal">Ở lại thắp đèn</button><button class="btn primary" data-action="view-new" data-id="${results[0].id}">Gặp chiến binh ${icon('arrow')}</button>`, count === 5); }

// Canvas scene and combat simulation.
function attachCanvas() {
 canvas = $('#scene');
 ctx = canvas?.getContext('2d') || null;
 if (!canvas) return;
 resizeCanvas();
 if (!battle) WorldMap.bind();
 canvas.addEventListener('pointerdown', e => {
  dismissSceneMenu();
  const r = canvas.getBoundingClientRect(), p = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  if (battle && !battle.done && !battle.paused) {
   Dungeon.request(p);
  } else if (!battle) {
   // 1. Clicking a visible monster or monster lair targets & marches squad to attack it
   const hostile = WorldMap.pickHostile ? WorldMap.pickHostile(p) : null;
   if (hostile) {
    if (!CampAI.controlled()) { CampAI.select(activeTeamIds()[0]); refreshHomeController(); }
    WorldMap.setFocusTarget(hostile);
    CampAI.clickMove({ x: hostile.x, y: hostile.y + (hostile.isLair ? 55 : 0) });
    canvas.focus();
    toast(hostile.isLair ? `Đang tấn công hang ổ: ${hostile.name}!` : `Đang tấn công ${hostile.c?.name || 'quái vật'}!`);
    return;
   }
   // 2. Clicking an unlocked territory plot opens build / management modal
   const plot = WorldMap.pickPlot ? WorldMap.pickPlot(p) : null;
   if (plot) {
    openPlotModal(plot);
    return;
   }
   // 3. Clicking a camp resident selects them
   const id = CampAI.pick(p);
   if (id) { CampAI.select(id); refreshHomeController(); canvas.focus(); toast('Đang điều khiển ' + byId[id].name + '.'); return; }
   // 4. Clicking a forageable node walks to collect it
   const forage = WorldMap.pickForage(p);
   if (forage) {
    const player = CampAI.playerPosition();
    if (!player || Math.hypot(forage.x - player.x, forage.y - player.y) < 65) {
     collectForage(forage);
    } else {
     pendingForageTarget = forage;
     CampAI.clickMove({ x: forage.x, y: forage.y });
     canvas.focus();
     toast(`Đang đi tới nhặt ${forage.label}...`);
    }
    return;
   }
   // 5. Clicking central campfire
   const cf = window.AMBIENCE_CONFIG.village.campfire;
   if (cf && Math.hypot(p.x - cf.x, p.y - (cf.y - 8)) < 54) {
    showCampfire();
    return;
   }
   // 6. Clicking central village buildings (only when buildings are enabled)
   if (buildingsEnabled()) {
    const s = window.AMBIENCE_CONFIG.village.buildings.slice().sort((a, b) => b.y - a.y).find(v => {
     const im = images['building-' + v.id], h = im?.naturalWidth ? v.width * im.naturalHeight / im.naturalWidth : 180;
     return p.x >= v.x - v.width * .47 && p.x <= v.x + v.width * .47 && p.y >= v.y + 32 - h && p.y <= v.y + 52;
    });
    if (s) {
     if (STATIONS[s.id]) { selectedStation = s.id; stationOpen = true; render(); }
     else toast(s.name + ' · ' + s.note);
     return;
    }
   }
   // 7. Click anywhere on the map (including dark forest roads) to march there!
   if (!CampAI.controlled()) { CampAI.select(activeTeamIds()[0]); refreshHomeController(); }
   WorldMap.setFocusTarget(null);
   CampAI.clickMove(p);
   canvas.focus();
  }
 });
}
function resizeCanvas() { if (!canvas) return; const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2); canvasW = r.width; canvasH = r.height; canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
function view() { if (battle) { const scale = Math.max(.88, canvasW / 1500, canvasH / 850), hw = canvasW / (2 * scale), hh = canvasH / (2 * scale); return { x: Math.max(hw, Math.min(Dungeon.width - hw, battle.camX)), y: Math.max(hh, Math.min(Dungeon.height - hh, battle.camY)), scale }; } return WorldMap.view(canvasW, canvasH); }
function screenToWorld(x, y) { const v = view(); return { x: (x - canvasW / 2) / v.scale + v.x, y: (y - canvasH / 2) / v.scale + v.y }; }
function drawSprite(id, frame, x, y, size = 100, flip = false, alpha = 1, pose = null) {
 const im = images[id]; if (!im?.complete || !im.naturalWidth) return;
 const fw = im.naturalWidth / 6;
 ctx.save();
 ctx.globalAlpha = alpha;
 const ox = pose?.ox || 0, oy = pose?.oy || 0, z = pose?.z || 0;
 const sx = pose?.sx ?? 1, sy = pose?.sy ?? 1, rot = pose?.rot || 0;
 ctx.translate(x + ox, y + oy - z);
 if (rot) {
  if (pose?.centerRot) {
   ctx.translate(0, -size * 0.44);
   ctx.rotate(rot);
   ctx.translate(0, size * 0.44);
  } else {
   ctx.rotate(rot);
  }
 }
 ctx.scale((flip ? -1 : 1) * sx, sy);
 ctx.drawImage(im, frame * fw, 0, fw, im.naturalHeight, -size / 2, -size * .89, size, size);
 ctx.restore();
}
function rounded(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function labelAt(text, x, y, color = '#f2deb1', bg = '#201812eb') { ctx.font = '600 13px Segoe UI, sans-serif'; const w = ctx.measureText(text).width + 22; ctx.fillStyle = bg; ctx.strokeStyle = '#8b683b66'; ctx.lineWidth = 1.5; rounded(x - w / 2, y - 12, w, 25, 5); ctx.fill(); ctx.stroke(); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, x, y + 5); }
function drawBuildingArt(type, x, y, selected) { const im = images['building-' + type], building = window.AMBIENCE_CONFIG.village.buildings.find(b => b.id === type); if (!im?.complete || !im.naturalWidth) return false; ctx.save(); const w = building?.width || 200, h = w * im.naturalHeight / im.naturalWidth; if (selected) { ctx.fillStyle = '#e8a94838'; ctx.strokeStyle = '#f2cf84'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.ellipse(x, y + 12, w * .48, w * .17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); } ctx.drawImage(im, x - w / 2, y + 32 - h, w, h); ctx.restore(); labelAt(building?.name || type, x, y + (type === 'store' || type === 'lodge' ? 20 : 45), selected ? '#f7d996' : '#e8d7b2', selected ? '#4d3118f0' : '#1f1712eb'); return true; }
function drawBuilding(type, x, y, selected) { drawBuildingArt(type, x, y, selected); }
document.addEventListener('click', e => { if (e.target.closest('[data-action="village-view"]')) WorldMap.showVillage(); });
function homeScene() { CampAI.render(); }

function drawScene() {
 if (!ctx || !canvas) return;
 ctx.clearRect(0, 0, canvasW, canvasH);
 const v = view();
 ctx.save();
 const shake = CombatVFX.offset();
 ctx.translate(canvasW / 2 + shake.x, canvasH / 2 + shake.y);
 ctx.scale(v.scale, v.scale);
 ctx.translate(-v.x, -v.y);
 if (battle) {
  Dungeon.background();
  drawBattle();
 } else {
  WorldMap.drawTerrain(v, homeTime);
  WorldMap.drawPreEntityOverlay(homeTime);
  homeScene();
  WorldMap.drawPostEntityOverlay(homeTime);
  WorldMap.labels();
 }
 ctx.restore();
 if (!battle) CampAI.atmosphere(v);
 const g = ctx.createLinearGradient(0, 0, 0, canvasH);
 g.addColorStop(0, '#0f0c0e38');
 g.addColorStop(.35, '#0f0c0e00');
 g.addColorStop(1, '#0f0c0e44');
 ctx.fillStyle = g;
 ctx.fillRect(0, 0, canvasW, canvasH);
 if (!battle) WorldMap.drawMinimap();
}

function battlePage() { return `<div class="battle-layout"><div class="battle-top"><div class="battle-title"><div class="eyebrow">TRẠI TÀN TRO · KHAI PHÁ ĐỊA BÀN</div><h1>${battle.stage.name}</h1></div><div class="battle-controls painted-battle-controls">${featureButton('fullscreen', 'Toàn màn', 'fullscreen')}${featureButton('pause', 'Tạm dừng', 'pause')}</div></div><div class="scene-card battle-scene"><canvas id="scene" tabindex="0" aria-label="Chiến đấu: WASD di chuyển; J, K, L dùng 3 kỹ năng chính; đồng đội tự dùng kỹ năng"></canvas>${sceneMenu()}${Dungeon.markup()}</div><div class="skillbar">${battle.party.map((a, i) => { const sks = getSkills(a.c); return `<div class="skill-pair"><div class="skill-owner">${sprite(a.id, 'avatar')}<div class="skill-member-status"><div class="skill-member-name"><b>${a.c.name}${i ? ' · Auto' : ' · Chính'}</b>${rolePill(a.c)}<span>${EL[a.c.element].name}</span><small data-hp="${i}"></small></div><div class="hp-bar"><span data-hpbar="${i}" style="width:100%"></span></div></div></div><div class="skill-buttons">${sks.slice(0, 3).map((s, j) => `<button class="skill-btn" style="${theme(a.c)}" data-action="skill" data-member="${i}" data-skill="${j}" title="${s.desc}"><span class="skill-ico">${skillIcon(s)}</span><span><strong>${s.name}</strong><small>${s.cd}s${i ? ' · Auto' : ''}</small></span>${i === 0 ? `<kbd>${SKILL_KEYS[j]}</kbd>` : ''}<span class="cooldown-sweep" data-bsweep="${i}-${j}"></span><span class="cooldown-cover" data-cd="${i}-${j}"></span></button>`).join('')}</div><small class="skill-passive" title="${sks[4]}">◇ ${sks[3]}</small></div>`; }).join('')}</div></div>`; }
function battleFeature(kind) { if (!battle || battle.done) return; battle.paused = true; keys.clear(); const close = '<button class="btn primary" data-action="close-modal">Tiếp tục chiến đấu</button>'; if (kind === 'home' || kind === 'summon') { battle.returnPage = kind === 'summon' ? 'summon' : 'home'; modal(kind === 'home' ? 'Rút về lửa trại?' : 'Về trại thắp đèn tìm người?', '<p>Kết thúc chuyến khai phá và giữ toàn bộ chiến lợi phẩm đã nhặt. Chưa chiếm được vùng đất nếu Thủ lĩnh chưa gục.</p>', '<button class="btn secondary" data-action="close-modal">Ở lại chiến đấu</button><button class="btn primary" data-action="retreat-confirm">Về trại · Giữ chiến lợi phẩm</button>'); return; } if (kind === 'roster') { modal('Đội chiến binh đang khai phá', `<div class="battle-team-inspect">${battle.party.map(a => { const sks = getSkills(a.c); return `<section>${sprite(a.id, 'avatar')}<h3>${a.c.name} ${rolePill(a.c)} · ${Math.round(a.hp)}/${a.maxHp} HP</h3>${sks.slice(0, 3).map((k, idx) => `<p><b>[${SKILL_KEYS[idx]}] ${k.name}</b> · ${k.cd}s<br>${k.desc}</p>`).join('')}<p><b>◇ ${sks[3]}</b><br>${sks[4]}</p></section>`; }).join('')}</div>`, close, true); return; } if (kind === 'bag') { modal('Túi chiến lợi phẩm', '<p>Đã nhặt và lưu vào kho. Giữ nguyên ngay cả khi rút lui hoặc thất bại.</p><div class="reward-chips">' + Object.entries(battle.loot).map(([k, n]) => `<span class="reward-chip">${Math.round(n)} ${Dungeon.labels[k]}</span>`).join('') + '</div>', close); return; } modal('Điều khiển sinh tồn & chiến đấu', '<p><b>W / A / S / D:</b> di chuyển nhân vật chính.<br><b>J / K / L:</b> dùng 3 kỹ năng chủ động của nhân vật chính.<br><b>Đồng đội đi theo:</b> tự động tung toàn bộ 3 kỹ năng ngay khi hồi cooldown.</p>', close); }

function makeActor(c, i) { const stats = characterStats(c); return { id: c.id, c, x: 650 + (i ? i === 1 ? -60 : 45 : 0), y: 510 + (i ? 55 : 0), maxHp: stats.hp, hp: stats.hp, atk: stats.atk, def: stats.def, shield: 0, shieldTime: 0, cd: [0, 0, 0], attackCD: 0, anim: 0, moving: false, flip: false, haste: 0, atkBuff: 0, atkBuffTime: 0, taunt: 0, basicRange: ['archers', 'wizards', 'witchers'].includes(c.group) ? 255 : 112, speed: i ? 155 : 180 }; }
function startBattle() { if (battle) return; if (state.res.food < 2) { toast('Cần 2 thức ăn. Về bếp lửa trại thu hoạch nhé.'); return; } const stage = STAGES[selectedStage - 1]; if (!unlocked(stage.id)) return; const party = activeTeamIds().map(id => byId[id]).filter(Boolean).map(makeActor); const elements = new Set(party.map(a => a.c.element)), buffs = { ...state.buffs }; for (const a of party) { a.maxHp = Math.round(a.maxHp * (elements.has('nature') ? 1.1 : 1) * (buffs.kitchen ? 1.12 : 1)); a.hp = a.maxHp; a.atk *= 1.08 * (buffs.forge ? 1.1 : 1); a.def = (a.def + (elements.has('earth') ? 3 : 0)) * (buffs.guard ? 1.12 : 1); } state.res.food -= 2; state.buffs = { kitchen: false, forge: false, guard: false }; save(); battle = { stage, party, enemies: [], effects: [], floats: [], projectiles: [], t: 0, wave: 0, nextWave: .8, camX: 735, camY: 510, moveTarget: null, auto: false, paused: false, done: false, rewardClaimed: false, wind: elements.has('wind'), water: elements.has('water'), buffs, kills: 0 }; Dungeon.init(battle); CombatVFX.update(0); keys.clear(); page = 'expedition'; render(); canvas?.focus(); }
function valid(x, y) { return battle ? Dungeon.valid(x, y) : WorldMap.walkable(x, y, false); }

function move(a, dx, dy) { const nx = a.x + dx, ny = a.y + dy; if (valid(nx, a.y)) a.x = nx; if (valid(a.x, ny)) a.y = ny; a.moving = Math.abs(dx) + Math.abs(dy) > .05; if (Math.abs(dx) > .3) a.flip = dx < 0; }
function nearest(a) { return battle.enemies.filter(e => e.hp > 0).sort((b, c) => Math.hypot(b.x - a.x, b.y - a.y) - Math.hypot(c.x - a.x, c.y - a.y))[0]; }
function spawnWave() { Dungeon.spawn(); }
function float(text, x, y, color = '#f2dfb0') { battle.floats.push({ text: typeof text === 'number' ? String(Math.round(text)) : String(text), x, y, life: .85, max: .85, color }); }
const COUNTER = { fire: 'nature', nature: 'earth', earth: 'lightning', lightning: 'water', water: 'fire', ice: 'wind', wind: 'shadow', shadow: 'ice' };
function damageEnemy(e, amount, element, a) { if (e.hp <= 0) return 0; let hit = amount * (COUNTER[element] === e.c.element ? 1.3 : 1) * (element === 'fire' && e.burn > 0 ? 1.2 : 1) * (e.shred > 0 ? 1.25 : 1); hit = Math.max(1, Math.round(hit * 100 / (100 + e.def * 5))); e.hp = Math.max(0, Math.round(e.hp) - hit); CombatVFX.hit(e, element, hit, a); float(hit, e.x, e.y - 78, EL[element].color); if (e.hp <= 0) { e.deadAt = battle.t; battle.kills++; Dungeon.drop(e); } return hit; }
function hurt(a, amount) { if (a.hp <= 0) return; let value = Math.max(1, Math.round(amount * 100 / (100 + a.def * 5))); if (a.shield > 0) { const absorbed = Math.min(a.shield, value); a.shield -= absorbed; value -= absorbed; } a.hp = Math.max(0, Math.round(a.hp) - value); if (value) CombatVFX.hurt(a); if (value) float('−' + value, a.x, a.y - 82, '#d46c59'); }
function heal(a, n) { if (a.hp <= 0) return; const value = Math.max(0, Math.min(a.maxHp - Math.round(a.hp), Math.round(n))); a.hp = Math.min(a.maxHp, Math.round(a.hp) + value); if (value > 1) float('+' + value, a.x, a.y - 80, '#7ab876'); }
function applyStatus(e, s, a) { if (s.burn) { e.burn = s.burn; e.burnPower = a.atk * .4; } if (s.freeze) { e.freeze = Math.max(e.freeze, s.freeze); e.vfxStatusElement = a.c.element; } if (s.slow) e.slow = Math.max(e.slow, s.slow); if (s.shred) e.shred = Math.max(e.shred || 0, s.shred); }
function cast(member, slot, quiet = false) {
 if (!battle || battle.paused || battle.done) return false;
 const a = battle.party[member];
 if (!a || a.hp <= 0 || slot < 0 || slot >= 3 || a.cd[slot] > .05) return false;
 const s = getSkills(a.c)?.[slot], target = nearest(a);
 if (!s || typeof s !== 'object') return false;
 if (!['heal', 'self', 'barrier', 'haste', 'dash', 'frenzy', 'whirlwind', 'taunt', 'bless', 'sanctuary', 'aegis'].includes(s.kind) && !target) { if (!quiet) toast('Chờ quái xuất hiện trong phòng để dùng kỹ năng.'); return false; }
 a.cd[slot] = s.cd; a.anim = .45; if (target) a.flip = target.x < a.x; const element = a.c.element, color = EL[element].color; let hitTotal = 0;
 const effAtk = a.atk * (1 + (a.atkBuffTime > 0 ? (a.atkBuff || 0) : 0));
 const pushEnemies = (cx, cy, force, rad = 165) => {
  if (!force) return;
  for (const e of battle.enemies) {
   if (e.hp <= 0) continue;
   const dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy) || 1;
   if (d < rad) move(e, dx / d * force, dy / d * force);
  }
 };
 if (s.kind === 'heal' || s.kind === 'sanctuary' || s.kind === 'aegis' || s.kind === 'bless') {
  battle.party.filter(p => p.hp > 0).forEach(p => {
   if (s.healInstant) heal(p, p.maxHp * s.healInstant);
   if (s.kind === 'sanctuary' && s.healTick) heal(p, p.maxHp * s.healTick * 3);
   if (s.kind === 'heal' && s.power) heal(p, p.maxHp * s.power);
   if (s.shieldRatio) { p.shield = Math.round(p.shield + p.maxHp * s.shieldRatio); p.shieldTime = Math.max(p.shieldTime, s.duration || 8); }
   if (s.atkBonus) { p.atkBuff = Math.max(p.atkBuff || 0, s.atkBonus); p.atkBuffTime = Math.max(p.atkBuffTime || 0, s.duration || 6); }
   if (s.haste) p.haste = Math.max(p.haste, s.haste);
  });
  if (s.freezeRadius) battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < s.freezeRadius).forEach(e => { e.freeze = Math.max(e.freeze, s.freeze || 2.2); e.vfxStatusElement = element; });
  if (s.freezeNear && target) { target.freeze = Math.max(target.freeze, s.freeze || 1.6); target.vfxStatusElement = element; }
  if (s.shredNear && target) target.shred = Math.max(target.shred || 0, 5);
  if (s.knockback) pushEnemies(a.x, a.y, s.knockback, 190);
  battle.effects.push({ kind: 'ring', x: a.x, y: a.y, color, life: .8, max: .8, radius: s.radius || 195 });
 } else if (s.kind === 'taunt') {
  a.taunt = s.duration || 5.5;
  a.shield = Math.round(a.shield + a.maxHp * (s.shieldRatio || 0.3));
  a.shieldTime = 9;
  battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < (s.radius || 260)).forEach(e => applyStatus(e, s, a));
  if (s.knockback) pushEnemies(a.x, a.y, s.knockback, 180);
  battle.effects.push({ kind: 'ring', x: a.x, y: a.y, color, life: .8, max: .8, radius: s.radius || 220 });
 } else if (s.kind === 'frenzy') {
  a.atkBuff = Math.max(a.atkBuff || 0, s.atkBonus || 0.35);
  a.atkBuffTime = Math.max(a.atkBuffTime || 0, s.duration || 6);
  a.haste = Math.max(a.haste, s.duration || 6);
  const rad = s.radius || 155;
  battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < rad).forEach(e => { hitTotal += damageEnemy(e, effAtk * s.power, element, a); applyStatus(e, s, a); });
  if (s.knockback) pushEnemies(a.x, a.y, s.knockback, rad);
  battle.effects.push({ kind: 'ring', x: a.x, y: a.y, color, life: .7, max: .7, radius: rad });
 } else if (s.kind === 'whirlwind') {
  const rad = s.radius || 145;
  battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < rad).forEach(e => { hitTotal += damageEnemy(e, effAtk * s.power * 3.2, element, a); applyStatus(e, s, a); });
  if (s.drainRatio && hitTotal > 0) heal(a, hitTotal * s.drainRatio);
  battle.effects.push({ kind: 'ring', x: a.x, y: a.y, color, life: .65, max: .65, radius: rad });
 } else if (s.kind === 'dash') {
  const ang = target ? Math.atan2(target.y - a.y, target.x - a.x) : (a.flip ? Math.PI : 0);
  const sx = a.x, sy = a.y, dist = s.dist || 135;
  for (let step = 0; step < 6; step++) move(a, Math.cos(ang) * dist / 6, Math.sin(ang) * dist / 6);
  const targets = battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - (sx + a.x) / 2, e.y - (sy + a.y) / 2) < dist * 0.72);
  for (const e of targets) { hitTotal += damageEnemy(e, effAtk * s.power, element, a); applyStatus(e, s, a); }
  if (s.drainRatio) heal(a, hitTotal * s.drainRatio);
  battle.effects.push({ kind: 'slash', x: a.x, y: a.y, color, life: .45, max: .45, radius: 85 });
 } else {
  const rad = s.radius || 160;
  const mult = (s.kind === 'zone' || s.kind === 'vortex') ? s.power * 3.2 : s.kind === 'barrage' ? s.power * 2.4 : s.kind === 'volley' ? s.power * 1.45 : s.power;
  let targets = ['aoe', 'meteor', 'snare', 'zone', 'vortex', 'barrage'].includes(s.kind)
   ? battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) < rad)
   : (s.kind === 'pierce' || s.kind === 'volley')
    ? battle.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < (s.range || 320))
    : s.kind === 'chain'
     ? battle.enemies.filter(e => e.hp > 0).sort((b, c) => Math.hypot(b.x - a.x, b.y - a.y) - Math.hypot(c.x - a.x, c.y - a.y)).slice(0, s.chainCount || 4)
     : [target];
  for (const e of targets) {
   hitTotal += damageEnemy(e, effAtk * mult, element, a);
   applyStatus(e, s, a);
   if (s.kind === 'snare' || s.kind === 'vortex') move(e, (target.x - e.x) * 0.55, (target.y - e.y) * 0.55);
   if (s.kind === 'meteor') CombatVFX.launch(e, 1.25, e.x >= target.x ? 1 : -1);
   else if (s.kind === 'snare' || s.freeze) CombatVFX.launch(e, 0.95, e.x >= target.x ? 1 : -1);
  }
  if (s.partyShieldRatio) battle.party.filter(p => p.hp > 0).forEach(p => { p.shield = Math.round(p.shield + p.maxHp * s.partyShieldRatio); p.shieldTime = 9; });
  if (s.knockback) pushEnemies(target.x, target.y, s.knockback, rad);
  if (s.kind === 'drain' || s.drainRatio) heal(a, hitTotal * (s.drainRatio || .5));
  if (s.healParty) battle.party.forEach(p => heal(p, p.maxHp * (s.kind === 'barrage' ? s.healParty * 3 : s.healParty)));
  battle.effects.push({ kind: 'ring', x: target.x, y: target.y, color, life: .6, max: .6, radius: s.radius || 85 });
 }
 CombatVFX.cast(a, target, s); return true;
}
function basic(a, e) { if (a.attackCD > 0 || e.hp <= 0 || a.hp <= 0) return; a.attackCD = .88 / (battle.wind ? 1.08 : 1) / (a.haste > 0 ? 1.35 : 1); a.anim = .35; a.flip = e.x < a.x; CombatVFX.attack(a, e); const effAtk = a.atk * (1 + (a.atkBuffTime > 0 ? (a.atkBuff || 0) : 0)); const crit = a.c.element === 'lightning' && Math.random() < .2, hit = damageEnemy(e, effAtk * (crit ? 2 : 1), a.c.element, a); if (a.c.element === 'shadow') heal(a, hit * .12); if (a.c.element === 'ice') e.slow = Math.max(e.slow, 1); }
function updateBattle(dt) {
 if (!battle || battle.done || battle.paused) return;
 const b = battle; b.t += dt;
 for (const a of b.party) { a.cd = a.cd.map(v => Math.max(0, v - dt)); a.attackCD = Math.max(0, a.attackCD - dt); a.anim = Math.max(0, a.anim - dt); a.haste = Math.max(0, a.haste - dt); a.atkBuffTime = Math.max(0, (a.atkBuffTime || 0) - dt); if (a.atkBuffTime <= 0) a.atkBuff = 0; a.taunt = Math.max(0, (a.taunt || 0) - dt); a.shieldTime -= dt; if (a.shieldTime <= 0) a.shield = 0; a.moving = false; if (b.water && a.hp > 0) { a.regenCarry = (a.regenCarry || 0) + dt; const units = Math.floor(a.regenCarry); if (units) { heal(a, units); a.regenCarry -= units; } } }
 const hero = b.party[0]; let dx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), dy = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
 if (dx || dy) { b.moveTarget = null; b.movePath = []; const l = Math.hypot(dx, dy); move(hero, dx / l * hero.speed * dt, dy / l * hero.speed * dt); }
 else if (b.moveTarget) { const tx = b.moveTarget.x - hero.x, ty = b.moveTarget.y - hero.y, d = Math.hypot(tx, ty); if (d > 8) { const oldX = hero.x, oldY = hero.y; move(hero, tx / d * hero.speed * dt, ty / d * hero.speed * dt); if (Math.hypot(hero.x - oldX, hero.y - oldY) < .01) b.moveTarget = null; } else { b.movePath.shift(); b.moveTarget = b.movePath[0] || null; } }
 for (let i = 0; i < b.party.length; i++) { const a = b.party[i]; if (a.hp <= 0) continue; const e = nearest(a); if (i > 0) { let tx = hero.x + (i === 1 ? -62 : 56), ty = hero.y + 55; if (e && Math.hypot(e.x - hero.x, e.y - hero.y) < 390) { const dist = Math.hypot(e.x - a.x, e.y - a.y); if (dist > a.basicRange * .82) { tx = e.x; ty = e.y; } else { tx = a.x; ty = a.y; } } const dist = Math.hypot(tx - a.x, ty - a.y); if (dist > 14) Dungeon.follow(a, tx, ty, dt); } if (e && Math.hypot(e.x - a.x, e.y - a.y) <= a.basicRange) basic(a, e); if (i > 0 || b.auto) { for (let k = 0; k < 3; k++) { const skill = getSkills(a.c)?.[k]; if (!skill || typeof skill !== 'object') continue; if (skill.kind === 'sanctuary' && !b.party.some(p => p.hp > 0 && p.hp < p.maxHp * .88) && !e) continue; if (e || ['sanctuary', 'bless', 'aegis'].includes(skill.kind)) cast(i, k, true); } } }
 for (const e of b.enemies) { if (e.hp <= 0) continue; e.anim = Math.max(0, e.anim - dt); e.attackCD -= dt; e.slow = Math.max(0, e.slow - dt); e.freeze = Math.max(0, e.freeze - dt); e.shred = Math.max(0, (e.shred || 0) - dt); e.moving = false; if (e.burn > 0) { e.burn -= dt; e.burnTick -= dt; if (e.burnTick <= 0) { damageEnemy(e, e.burnPower, 'fire'); e.burnTick = .85; } } if (e.hp <= 0 || e.freeze > 0) continue; const aliveP = b.party.filter(p => p.hp > 0); const taunter = aliveP.find(p => p.taunt > 0); const target = taunter || aliveP.sort((a, c) => Math.hypot(e.x - a.x, e.y - a.y) - Math.hypot(e.x - c.x, e.y - c.y))[0]; if (!target) break; const d = Math.hypot(target.x - e.x, target.y - e.y); e.flip = target.x < e.x; if (e.warning > 0) { e.warning -= dt; if (e.warning <= 0) { CombatVFX.groundSlam(e.x, e.y, e.c?.element || 'earth', 160, { heavy: true }); b.effects.push({ kind: 'ring', x: e.x, y: e.y, color: '#c16a4b', life: .6, max: .6, radius: 160 }); b.party.filter(a => Math.hypot(a.x - e.x, a.y - e.y) < 160).forEach(a => { hurt(a, e.atk * 1.8); CombatVFX.launch(a, 1.0, a.x >= e.x ? 1 : -1); }); } continue; } if (e.boss) { e.bossCD -= dt; if (e.bossCD <= 0) { e.warning = 1.2; e.bossCD = 7; CombatVFX.leapSlam(e, 1.2, 62, { dir: target.x >= e.x ? 1 : -1, element: e.c?.element || 'earth' }); continue; } } if (d > 67) { const speed = e.speed * (e.slow > 0 ? .5 : 1); move(e, (target.x - e.x) / d * speed * dt, (target.y - e.y) / d * speed * dt); } else if (e.attackCD <= 0) { CombatVFX.swing(e, 'melee', target.x >= e.x ? 1 : -1); hurt(target, e.atk); e.attackCD = e.boss ? 1.65 : 1.4; e.anim = .4; } }
 b.effects = b.effects.filter(e => (e.life -= dt) > 0); b.floats = b.floats.filter(e => { e.y -= 24 * dt; return (e.life -= dt) > 0; }); b.projectiles = b.projectiles.filter(e => (e.life -= dt) > 0); b.camX += (hero.x + 55 - b.camX) * Math.min(1, dt * 2.8); b.camY += (hero.y - 20 - b.camY) * Math.min(1, dt * 2.8); b.camX = Math.max(100, Math.min(Dungeon.width - 100, b.camX)); b.camY = Math.max(100, Math.min(Dungeon.height - 100, b.camY)); if (hero.hp <= 0) { finishBattle(false); return; } Dungeon.update(dt);
}
function drawEntity(a, enemy = false) { const pose = CombatVFX.pose ? CombatVFX.pose(a) : null; const zAlt = pose?.z || 0; if (enemy && a.hp <= 0) { const opacity = Math.max(0, 1 - (battle.t - a.deadAt) / .7); if (!opacity) return; drawSprite(a.id, 1, a.x, a.y, enemy && a.boss ? 125 : 96, a.flip, opacity, pose); return; } if (!enemy && a.hp <= 0) { drawSprite(a.id, 0, a.x, a.y, 90, a.flip, .25); return; } const size = enemy ? (a.boss ? 150 : a.elite ? 120 : 100) : 108; const shadowScale = Math.max(0.4, 1 - zAlt / 155); ctx.fillStyle = `rgba(18, 13, 10, ${(0.30 * shadowScale).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(a.x + (pose?.ox || 0) * 0.4, a.y + 3, size * .23 * shadowScale, size * .08 * shadowScale, 0, 0, Math.PI * 2); ctx.fill(); if (a.warning > 0) { ctx.fillStyle = '#9e382e38'; ctx.strokeStyle = '#df8057'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.x, a.y, 160, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#f6cc8d'; ctx.beginPath(); ctx.arc(a.x, a.y, 160 * (1 - a.warning / 1.2), 0, Math.PI * 2); ctx.stroke(); } if (a.shield > 0) { ctx.strokeStyle = '#87c6c299'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(a.x + (pose?.ox || 0), a.y - 35 - zAlt, 41, 52, 0, 0, Math.PI * 2); ctx.stroke(); } if (a.freeze > 0) { ctx.fillStyle = (EL[a.vfxStatusElement || 'ice']?.color || '#b6e6ff') + '55'; ctx.beginPath(); ctx.ellipse(a.x + (pose?.ox || 0), a.y - 20 - zAlt, 40, 34, 0, 0, Math.PI * 2); ctx.fill(); } const frame = pose?.frame != null ? pose.frame : a.anim > 0 ? (a.anim > .22 ? 4 : 5) : a.moving ? 2 + Math.floor(battle.t * 9) % 2 : Math.floor(battle.t * 2) % 2; const walkBob = (a.moving && zAlt <= 0.5) ? Math.abs(Math.sin(battle.t * 23)) * 2 : 0; drawSprite(a.id, frame, a.x, a.y - walkBob, size, a.flip, 1, pose); CombatVFX.entity(a, size, pose); if (enemy) { const y = a.y - size * .83 - zAlt; ctx.fillStyle = '#18120ec8'; rounded(a.x - 29, y, 58, 5, 2); ctx.fill(); ctx.fillStyle = a.boss ? '#d48d44' : '#be694c'; rounded(a.x - 29, y, 58 * Math.max(0, a.hp / a.maxHp), 5, 2); ctx.fill(); if (a.boss || a.elite) { ctx.font = '600 11px Segoe UI'; ctx.textAlign = 'center'; ctx.fillStyle = '#f5dfb2'; ctx.strokeStyle = '#1b140f'; ctx.lineWidth = 3; ctx.strokeText(a.boss ? 'THỦ LĨNH' : 'TIÊN PHONG', a.x, y - 10); ctx.fillText(a.boss ? 'THỦ LĨNH' : 'TIÊN PHONG', a.x, y - 10); } } }
function drawBattle() { const b = battle; CombatVFX.ground(); if (b.moveTarget) { ctx.strokeStyle = '#f2cf84'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(b.moveTarget.x, b.moveTarget.y, 12, 6, 0, 0, Math.PI * 2); ctx.stroke(); } const actors = [...b.party.map(a => ({ a, enemy: false })), ...b.enemies.map(a => ({ a, enemy: true }))].sort((a, c) => a.a.y - c.a.y); actors.forEach(({ a, enemy }) => drawEntity(a, enemy)); for (const p of b.projectiles) { const u = 1 - p.life / p.max, x = p.x + (p.tx - p.x) * u, y = p.y + (p.ty - p.y) * u; ctx.strokeStyle = p.color; ctx.lineWidth = p.big ? 4 : 2; ctx.beginPath(); ctx.moveTo(x - (p.tx - p.x) * .1, y - (p.ty - p.y) * .1); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = p.big ? '#f4dfb1' : p.color; ctx.beginPath(); ctx.arc(x, y, p.big ? 7 : 4, 0, Math.PI * 2); ctx.fill(); } for (const e of b.effects) { const u = 1 - e.life / e.max; if (e.kind === 'banner') continue; ctx.globalAlpha = (1 - u) * .8; ctx.strokeStyle = e.color; ctx.fillStyle = e.color + '22'; ctx.lineWidth = 4 * (1 - u) + 1; ctx.beginPath(); if (e.kind === 'slash') { ctx.arc(e.x, e.y - 40, e.radius, -1.7, .7); } else { ctx.ellipse(e.x, e.y - 10, e.radius * (.2 + u * .8), e.radius * (.12 + u * .48), 0, 0, Math.PI * 2); ctx.fill(); } ctx.stroke(); ctx.globalAlpha = 1; } CombatVFX.overlay(); for (const f of b.floats) { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.font = 'bold 20px Segoe UI'; ctx.textAlign = 'center'; ctx.strokeStyle = '#18110c'; ctx.lineWidth = 3.5; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); ctx.globalAlpha = 1; } const banner = b.effects.find(e => e.kind === 'banner'); if (banner) { const v = view(), x = v.x, y = v.y - 130; ctx.globalAlpha = Math.min(1, banner.life); ctx.fillStyle = '#1d1613ea'; ctx.strokeStyle = '#9c7442'; ctx.lineWidth = 2; rounded(x - 230, y - 28, 460, 54, 9); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f4dfb1'; ctx.font = '600 17px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText(banner.text, x, y + 5); ctx.globalAlpha = 1; } }
function updateBattleHud() { if (!battle) return; Dungeon.hud(); battle.party.forEach((a, i) => { const hp = $(`[data-hp="${i}"]`), bar = $(`[data-hpbar="${i}"]`); if (hp) hp.textContent = `${Math.round(a.hp)}/${a.maxHp}${a.shield > 0 ? ' +' + Math.round(a.shield) : ''}`; if (bar) bar.style.width = `${Math.max(0, a.hp / a.maxHp * 100)}%`; const acts = getSkills(a.c) || []; a.cd.forEach((cd, j) => { const e = $(`[data-cd="${i}-${j}"]`), sw = $(`[data-bsweep="${i}-${j}"]`); if (!e) return; const maxCd = (acts[j] && acts[j].cd) || 1, cooling = cd > .06, ratio = cooling ? Math.max(0, Math.min(1, cd / maxCd)) : 0; e.textContent = cooling ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : ''; if (sw) { sw.style.setProperty('--cd-deg', `${(ratio * 360).toFixed(1)}deg`); sw.style.setProperty('--cd-ratio', ratio.toFixed(3)); } e.parentElement.classList.toggle('cooling', cooling); e.parentElement.disabled = cooling || a.hp <= 0 || battle.paused || battle.done; }); }); if ($('#waveLabel')) $('#waveLabel').innerHTML = `<strong>PHÒNG ${battle.room + 1} / 6 · ${battle.rooms[battle.room].name.toUpperCase()}</strong> &nbsp; ${battle.enemies.filter(e => e.hp > 0).length} quái còn lại`; if ($('#battleTime')) $('#battleTime').textContent = `${String(Math.floor(battle.t / 60)).padStart(2, '0')}:${String(Math.floor(battle.t % 60)).padStart(2, '0')}`; }

function finishBattle(win, reason = 'defeat') {
 if (!battle || battle.done) return;
 if (win && !battle.rooms.every(r => r.cleared)) return;
 battle.done = true; battle.win = win; battle.reason = win ? 'victory' : reason; keys.clear();
 const first = !state.cleared.includes(battle.stage.id);
 battle.reward = win ? { gold: first ? 160 : 100, gems: first ? 90 : 35, food: 3, ore: 4, wood: 6 } : { gold: 0, gems: 0, food: 0, ore: 0, wood: 0 };
 const reg = first && win ? window.AMBIENCE_CONFIG.world.regions.find(r => r.stageId === battle.stage.id) : null;
 let rescueId = null;
 if (first && win && reg) {
  if (reg.rescueId && !state.owned[reg.rescueId]) rescueId = reg.rescueId;
  else rescueId = chars.find(c => !state.owned[c.id])?.id || null;
 }
 battle.rescuedId = rescueId;
 battle.liberatedRegion = reg;
 const loot = Object.entries(battle.loot).filter(([, n]) => n), bonus = Object.entries(battle.reward).filter(([, n]) => n);
 const rescueHtml = rescueId ? `<div class="benefit rescue-callout"><span class="benefit-icon">${sprite(rescueId, 'avatar')}</span><div><strong>Giải cứu người lạc đường: ${byId[rescueId].name}</strong><small>${rarity(byId[rescueId].rarity)} · ${EL[byId[rescueId].element].name} · ${JOBS[byId[rescueId].job].name} đã gia nhập Trại Tàn Tro!</small></div></div>` : '';
 const expandHtml = reg ? `<div class="benefit"><span class="benefit-icon">${icon('map')}</span><div><strong>Đã giải phóng ${reg.name}!</strong><small>Màn sương đã tan, Tiền đồn đã sáng đèn. Cống nạp mỗi ngày: ${formatBundle(reg.tribute)}.</small></div></div>` : '';
 modal(win ? 'Đã khai phá vùng đất mới.' : reason === 'retreat' ? 'Mang chiến lợi phẩm về lửa trại.' : 'Chuyến khai phá chưa trọn vẹn.', `<div class="result">${sprite('hero')}<div class="result-copy">${win ? 'Thủ lĩnh đã gục. Vùng đất mới đã mở ra.' : reason === 'retreat' ? 'Rút lui an toàn, giữ những gì đã nhặt.' : 'Nghỉ bên lửa trại rồi thử lại nhé.'}<small>${battle.stage.name} · ${battle.rooms.filter(r => r.cleared).length}/6 phòng · ${battle.kills} quái · ${Math.round(battle.t)} giây</small></div></div>${expandHtml}${rescueHtml}<p>Chiến lợi phẩm đã nhặt và lưu vào kho:</p><div class="reward-chips">${loot.length ? loot.map(([id, n]) => `<span class="reward-chip">+${Math.round(n)} ${Dungeon.labels[id]}</span>`).join('') : '<span class="reward-chip">Chưa nhặt được chiến lợi phẩm</span>'}</div>${win ? `<p>${first ? 'Thưởng giải phóng vùng lần đầu:' : 'Thưởng tuần tra lại:'}</p><div class="reward-chips">${bonus.map(([id, n]) => `<span class="reward-chip">+${n} ${Dungeon.labels[id]}</span>`).join('')}</div>` : '<p>Phần đã nhặt được giữ nguyên dù thất bại. Chưa hạ thủ lĩnh nên chưa thể xua tan sương mù vùng đất này.</p>'}`, `<button class="btn primary" data-action="claim">${win ? 'Nhận thưởng & dựng tiền đồn' : 'Về trại · Giữ chiến lợi phẩm'} ${icon('home')}</button>`, false, true);
}

function claim() {
 if (!battle || !battle.done || battle.rewardClaimed) return;
 battle.rewardClaimed = true;
 let rescuedName = '';
 let liberatedName = '';
 if (battle.win) {
  for (const [id, n] of Object.entries(battle.reward)) state.res[id] += Math.round(n);
  if (!state.cleared.includes(battle.stage.id)) {
   state.cleared.push(battle.stage.id);
   liberatedName = battle.liberatedRegion?.name || battle.stage.name;
   if (battle.rescuedId && !state.owned[battle.rescuedId]) {
    state.owned[battle.rescuedId] = { level: 1, bond: 0 };
    if (!state.survival.rescued.includes(battle.rescuedId)) state.survival.rescued.push(battle.rescuedId);
    rescuedName = byId[battle.rescuedId].name;
   }
   state.survival.sanity = Math.min(100, state.survival.sanity + 25);
  }
 }
 const returnPage = battle.returnPage || 'home';
 battle = null; keys.clear(); modalLocked = false; closeModal(); page = returnPage;
 try { history.replaceState(null, '', '#' + returnPage); } catch {}
 save(); render();
 if (liberatedName) toast(`Đã mở rộng tới ${liberatedName}${rescuedName ? ' và giải cứu ' + rescuedName : ''}!`);
 else toast('Đã về lửa trại. Chiến lợi phẩm được giữ trong kho.');
}

function help() { modal('Sinh tồn & Mở rộng lãnh địa.', `<p>Bạn là An. Làng <b>Trại Tàn Tro</b> nằm ở trung tâm bản đồ, bao quanh bởi 4 hướng bóng tối chưa được khai phá (Bắc, Đông, Tây, Nam).</p><div class="guide-steps"><div class="guide-step"><b>01</b><strong>Giữ lửa trại trung tâm</strong><p>Khi hoàng hôn và màn đêm tới, lửa yếu dần. Chạm vào đống lửa hoặc thanh HUD để tiếp 2 gỗ / chia 2 thức ăn. Đứng quanh lửa trại giúp đội chiến binh hồi máu nhanh chóng.</p></div><div class="guide-step"><b>02</b><strong>Điều khiển WASD + J / K / L</strong><p>Dùng <b>W A S D</b> di chuyển nhân vật chính ra 4 hướng Bắc/Đông/Tây/Nam, bấm <b>J / K / L</b> để tung 3 kỹ năng chủ động của nhân vật chính!</p></div><div class="guide-step"><b>03</b><strong>Đồng đội tự dùng skill & Phá hang ổ</strong><p>2 chiến binh hộ tống đi theo An sẽ tự động tung toàn bộ 3 kỹ năng mỗi khi hồi cooldown. Tiêu diệt tận gốc Hang Ổ để xua tan sương vĩnh viễn và giải cứu người lạc.</p></div><div class="guide-step"><b>04</b><strong>Xây công trình mở rộng đất</strong><p>Vùng đất sau khi diệt hang ổ sẽ mở 2 ô đất trống <b>⚒ Xây công trình</b>. Nhấn vào ô đất để dựng Bếp Dã Chiến, Lò Rèn, Chòi Canh Đèn Lồng hoặc Nhà Kho!</p></div></div>`, `<button class="btn ghost small" data-action="reset-confirm">Chơi lại từ đầu</button><button class="btn primary" data-action="close-modal">Tiếp tục sinh tồn ${icon('arrow')}</button>`, true); }

document.addEventListener('click', e => {
 const b = e.target.closest('[data-action]');
 if (!b || b.disabled) return;
 const a = b.dataset.action, id = b.dataset.id;
 if (a === 'scene-menu') { toggleSceneMenu(); }
 else if (a === 'home-map') { showHomeMap(); }
 else if (a === 'home-rest') { if ($('#modalRoot')?.firstElementChild) closeModal(); restDay(); }
 else if (a === 'home-help') { help(); }
 else if (a === 'campfire-modal') { showCampfire(); }
 else if (a === 'stoke-fire') { stokeFire(); if ($('#modalRoot')?.querySelector('.stats-row')) showCampfire(); }
 else if (a === 'feed-camp') { feedCamp(); if ($('#modalRoot')?.querySelector('.stats-row')) showCampfire(); }
 else if (a === 'open-plot') { closeModal(); openPlotModal(id); }
 else if (a === 'build-plot') { buildOnPlot(b.dataset.plot, b.dataset.type); }
 else if (a === 'collect-plot') { collectPlot(b.dataset.plot); }
 else if (a === 'demolish-plot') { demolishPlot(b.dataset.plot); }
 else if (a === 'march-region') { marchToRegion(b.dataset.region); }
 else if (a === 'wild-skill') { WorldMap.castWild(Number(b.dataset.member), Number(b.dataset.skill)); updateWildHud(); }
 else if (a === 'expedition-stage') { closeModal(); selectedStage = Number(b.dataset.stage) || 1; navigate('expedition'); }
 else if (a === 'battle-feature') { battleFeature(b.dataset.page); }
 else if (a === 'fullscreen') { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => toast('Bạn có thể dùng F11 để mở toàn màn hình.')); }
 else if (a === 'world-overview') { WorldMap.toggle(); }
 else if (a === 'world-home') { WorldMap.backHome(); }
 else if (a === 'home-release') { CampAI.select(null); refreshHomeController(); toast('Các người sống sót tiếp tục tự sinh hoạt.'); }
 else if (a === 'nav') { closeModal(); navigate(b.dataset.page); }
 else if (a === 'station') { selectedStation = b.dataset.station; stationOpen = true; render(); }
 else if (a === 'collect') { collect(b.dataset.station); render(); }
 else if (a === 'filter') { rosterFilter = b.dataset.filter; render(); }
 else if (a === 'character') { selectedChar = id; mobileDetail = true; render(); }
 else if (a === 'close-detail') { mobileDetail = false; render(); }
 else if (a === 'team') toggleTeam(id);
 else if (a === 'quick-deploy') quickDeploy();
 else if (a === 'upgrade') upgrade(id);
 else if (a === 'summon') summon(Number(b.dataset.count));
 else if (a === 'close-modal') { if (battle?.paused) { battle.returnPage = null; battle.paused = false; keys.clear(); } closeModal(); }
 else if (a === 'view-new') { closeModal(); selectedChar = id; rosterFilter = 'owned'; mobileDetail = true; navigate('roster'); mobileDetail = true; render(); }
 else if (a === 'stage') { selectedStage = Number(b.dataset.stage); render(); }
 else if (a === 'start-battle') startBattle();
 else if (a === 'skill') cast(Number(b.dataset.member), Number(b.dataset.skill));
 else if (a === 'auto') { battle.auto = !battle.auto; render(); }
 else if (a === 'pause') { if (battle.done) return; battle.paused = true; keys.clear(); modal('Nghỉ giữa sương tối.', '<p>Trận chiến đang tạm dừng. Những người ở trại vẫn giữ lửa.</p>', '<button class="btn primary" data-action="close-modal">Tiếp tục khai phá</button>'); }
 else if (a === 'retreat') { if (battle.done) return; battle.returnPage = 'home'; battle.paused = true; keys.clear(); modal('Rút về lửa trại?', '<p>Rút lui sẽ kết thúc chuyến đi. Giữ toàn bộ chiến lợi phẩm đã nhặt; chưa nhận thưởng hạ thủ lĩnh và không hoàn lại 2 thức ăn.</p>', '<button class="btn secondary" data-action="close-modal">Ở lại chiến đấu</button><button class="btn danger" data-action="retreat-confirm">Rút về trại</button>'); }
 else if (a === 'retreat-confirm') { closeModal(); finishBattle(false, 'retreat'); }
 else if (a === 'claim') claim();
 else if (a === 'reset-confirm') { modal('Bắt đầu lại cuộc sinh tồn?', '<p>Tiến trình trong bản này sẽ được thay bằng một trại mới từ Ngày 1.</p>', '<button class="btn secondary" data-action="close-modal">Giữ lại trại này</button><button class="btn danger" data-action="reset">Tạo trại mới</button>'); }
 else if (a === 'reset') { state = fresh(); battle = null; save(); WorldMap.initWild(true); closeModal(); navigate('home'); toast('Một đêm sinh tồn mới bắt đầu.'); }
});
document.addEventListener('change', e => {
 if (e.target.dataset.change === 'home-character') { CampAI.select(e.target.value || null); refreshHomeController(); e.target.blur(); canvas?.focus(); return; }
 if (e.target.dataset.change === 'worker') { setWorker(selectedStation, e.target.value); return; }
 if (e.target.dataset.change === 'plot-worker') { setPlotWorker(e.target.dataset.plot, e.target.value); return; }
});
document.addEventListener('input', e => { if (e.target.id === 'rosterSearch') { search = e.target.value; const pos = e.target.selectionStart; render(); const input = $('#rosterSearch'); input.focus(); input.setSelectionRange(pos, pos); } });
$('.brand').onclick = e => { e.preventDefault(); navigate('home'); };
$('#helpButton').onclick = help;

function restDay() {
 if (battle) return;
 if (state.res.gold < 20) { toast('Cần 20 vàng để qua đêm.'); return; }
 state.res.gold -= 20;
 state.day++;
 state.survival.clock = 0.08;
 if (state.survival.fire > 20 && state.survival.hunger > 20) state.survival.sanity = Math.min(100, state.survival.sanity + 15);
 for (const [id, j] of Object.entries(state.jobs)) if (j.worker) { j.stash = (j.stash ?? j.pending * stationAmount(id)) + stationAmount(id); j.pending++; }
 const tributeTotals = {};
 for (const b of Object.values(state.builtPlots || {})) {
  if (b.worker || b.type === 'store') { b.stash = (b.stash || 0) + plotOutputAmount(b); b.pending = (b.pending || 0) + 1; }
  if (b.type === 'store') {
   state.res.food += 1; state.res.gold += 15;
   tributeTotals.food = (tributeTotals.food || 0) + 1;
   tributeTotals.gold = (tributeTotals.gold || 0) + 15;
  }
 }
 for (const r of window.AMBIENCE_CONFIG.world.regions) {
  if (r.stageId > 0 && state.cleared.includes(r.stageId) && r.tribute) {
   for (const [k, v] of Object.entries(r.tribute)) {
    state.res[k] = (state.res[k] || 0) + v;
    tributeTotals[k] = (tributeTotals[k] || 0) + v;
   }
  }
 }
 save();
 render();
 const trib = formatBundle(tributeTotals);
 toast(trib ? `Bình minh ngày ${state.day}! Công trình hoàn tất 1 lượt và nhận cống nạp: ${trib}.` : `Bình minh ngày ${state.day}! Các công trình đã hoàn thành thêm một lượt — nhớ thu hoạch!`);
}

document.addEventListener('keydown', e => {
 if (e.ctrlKey || e.metaKey || e.altKey) return;
 if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
 const k = e.key.toLowerCase();
 if (!battle && $('#modalRoot').firstElementChild) {
  if (k === 'escape' && !modalLocked) closeModal();
  return;
 }
 if (!battle && page === 'home' && k === 'm' && !e.repeat) { WorldMap.toggle(); return; }
 if (['w', 'a', 's', 'd', ' '].includes(k) && (battle || page === 'home' && CampAI.controlled())) { e.preventDefault(); keys.add(k); }
 if (!e.repeat && ['j', 'k', 'l'].includes(k)) {
  const slot = { j: 0, k: 1, l: 2 }[k];
  e.preventDefault();
  if (battle) { cast(0, slot); updateBattleHud(); }
  else if (page === 'home') { WorldMap.castWild(0, slot); updateWildHud(); }
 }
 if (k === 'escape') { if ($('#sceneMenu') && !$('#sceneMenu').hidden) { dismissSceneMenu(); return; } if (battle?.paused) { battle.returnPage = null; battle.paused = false; keys.clear(); closeModal(); } else if (!modalLocked) closeModal(); }
});
document.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-move]'); if (b) { e.preventDefault(); keys.add(b.dataset.move); b.setPointerCapture(e.pointerId); } });
document.addEventListener('pointerup', e => { const b = e.target.closest('[data-move]'); if (b) keys.delete(b.dataset.move); });
document.addEventListener('pointercancel', () => keys.clear());
window.addEventListener('resize', resizeCanvas);
window.addEventListener('beforeunload', save);
setInterval(() => {
 accrue(1); save(); updateTop();
 const badge = $('[data-station-badge]');
 if (badge) { const n = Object.values(state.jobs).reduce((v, j) => v + j.pending, 0) + Object.values(state.builtPlots || {}).reduce((v, b) => v + (b.pending || 0), 0); badge.textContent = n; badge.hidden = !n; }
 if (!battle && page === 'home') {
  for (const [id, j] of Object.entries(state.jobs)) {
   const s = STATIONS[id], progress = $(`[data-progress="${id}"]`), time = $(`[data-time="${id}"]`), pending = $(`[data-pending="${id}"]`), collectLabel = $(`[data-collect-label="${id}"]`);
   if (progress) progress.style.width = j.progress / s.duration * 100 + '%';
   if (time) time.textContent = j.worker ? Math.ceil(s.duration - j.progress) + 's / lượt' : 'Đang trống';
   if (pending) pending.textContent = j.pending ? j.pending + ' lượt chờ' : j.worker ? 'Đang làm' : '—';
   if (collectLabel) { collectLabel.textContent = j.pending ? `Thu hoạch ${j.pending} lượt` : 'Đang chuẩn bị…'; collectLabel.parentElement.disabled = !j.pending; }
  }
 }
}, 1000);

function loop(now) {
 const dt = Math.min(.045, Math.max(0, (now - lastFrame) / 1000));
 lastFrame = now; homeTime += dt;
 if (!document.hidden) {
  updateBattle(dt);
  if (!battle && page === 'home') {
   updateSurvival(dt);
   CampAI.update(dt);
   WorldMap.update(dt);
  }
  CombatVFX.update(dt);
 }
 drawScene();
 if (now - lastHud > 60) {
  updateBattleHud();
  updateSurvivalHud();
  lastHud = now;
 }
 requestAnimationFrame(loop);
}

async function init() {
 const loads = [...chars, HERO].map(c => new Promise(resolve => { const im = new Image(); images[c.id] = im; im.onload = resolve; im.onerror = resolve; im.src = c.asset; }));
 for (const id of ['kitchen', 'forge', 'guard', 'hall', 'store', 'lodge']) loads.push(new Promise(resolve => { const im = new Image(); images['building-' + id] = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/building-' + id + '.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.map = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/forest.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.dungeon = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/dungeon-room.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.ui = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/ui-icons.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.campfire = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/campfire.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.outpost = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/outpost.webp'; }));
 loads.push(new Promise(resolve => { const im = new Image(); images.lair = im; im.onload = resolve; im.onerror = resolve; im.src = 'assets/lair.webp'; }));
 WorldMap.initWild(true);
 render();
 requestAnimationFrame(loop);
 await Promise.all(loads);
}

window.__demo = {
 dungeon: () => Dungeon.snapshot(),
 village: () => ({ buildings: window.AMBIENCE_CONFIG.village.buildings, owned: ['hero', ...Object.keys(state.owned)] }),
 camp: () => CampAI.snapshot(),
 effects: () => CombatVFX.snapshot(),
 survival: () => ({ ...state.survival, day: state.day, phase: survivalPhase() }),
 territories: () => WorldMap.territories(),
 homeWalkable: WorldMap.walkable,
 world: () => WorldMap.snapshot(),
 worldRoute: WorldMap.route,
 buildOnPlot,
 openPlotModal,
 marchToRegion,
 statsOf: id => byId[id] ? characterStats(byId[id]) : null,
 deployScore,
 quickDeploy,
 toggleTeam,
 grantSquadXp,
 upgrade,
 xpNeeded,
 setAIDebug: CampAI.setDebug,
 snapshot: () => JSON.parse(JSON.stringify({ state, page, battle: battle ? { wave: battle.wave, time: battle.t, done: battle.done, win: battle.win, paused: battle.paused, party: battle.party.map(a => ({ id: a.id, hp: a.hp, maxHp: a.maxHp, cd: a.cd, x: a.x, y: a.y })), enemies: battle.enemies.filter(e => e.hp > 0).length } : null })),
 catalog: chars.map(c => ({ id: c.id, rarity: c.rarity, faction: c.faction || 'human', role: c.role || 'dps', kit: c.kit || 'vanguard_dps', skills: getSkills(c).slice(0, 3).map(s => s.name), skillKinds: getSkills(c).slice(0, 3).map(s => s.kind), passive: getSkills(c)[3], job: c.job })),
 heroSkillKinds: getSkills(HERO).slice(0, 3).map(s => s.kind),
 heroRole: HERO.role
};
init();
