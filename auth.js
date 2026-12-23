// Đăng nhập, duyệt tài khoản, quản trị – VN Energy·IP Map (Firebase Authentication + Firestore)
const V = '10.12.2';
const ADMIN = 'tranviethoanggeo@gmail.com';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gate = document.createElement('div'); gate.id = 'gate'; document.body.appendChild(gate);
function screen(html) { gate.classList.remove('hide'); gate.innerHTML = `<div class="g-wrap"><header class="g-hero"><p class="g-eye">VN Energy IP Map</p><h1><span>Bản đồ.</span> <span class="gr">Năng lượng.</span></h1><p class="g-lead">Điện mặt trời, khu công nghiệp và hạ tầng Việt Nam trên một bản đồ tương tác.</p></header>
<div class="g-card">${html}</div>
<div class="g-pills"><span>Khu công nghiệp</span><span>Điện mặt trời</span><span>Mái nhà xưởng</span><span>Hồ và sông lớn</span><span>Ảnh vệ tinh</span></div><p class="g-foot">Biên tập: ThS. Trần Việt Hoàng</p></div>`; }
const msg = (t, ok) => { const m = $('g-msg'); if (m) { m.textContent = t; m.className = 'g-msg' + (ok ? ' ok' : ''); } };
const VI = {
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.', 'auth/wrong-password': 'Mật khẩu không đúng.', 'auth/user-not-found': 'Chưa có tài khoản với email này.',
  'auth/email-already-in-use': 'Email này đã được đăng ký.', 'auth/weak-password': 'Mật khẩu cần ít nhất 8 ký tự.', 'auth/invalid-email': 'Email không hợp lệ.',
  'auth/too-many-requests': 'Thử quá nhiều lần, vui lòng đợi ít phút.', 'auth/network-request-failed': 'Lỗi mạng, kiểm tra kết nối.', 'auth/unauthorized-domain': 'Tên miền web chưa được cho phép trong Firebase (Authorized domains).',
  'permission-denied': 'Không có quyền thực hiện thao tác này.'
};
const err = e => VI[e?.code] || (e?.message || String(e));

let CFG = null, started = false, signingUp = false, poll = 0;
try { CFG = (await import('./firebase-config.js')).default; } catch (e) { CFG = null; }
if (!CFG || !CFG.apiKey) {
  screen(`<p class="g-msg">Web đang được cài đặt đăng nhập. Vui lòng quay lại sau.</p>`);
  throw new Error('Thiếu firebase-config.js');
}
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
const app = initializeApp(CFG), auth = A.getAuth(app), db = F.getFirestore(app);
auth.languageCode = 'vi';

const today = () => { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
const isAdminUser = u => !!u && (u.email || '').toLowerCase() === ADMIN && u.emailVerified;

function showLogin(note) {
  screen(`<div class="g-tabs"><button class="on" data-t="in">Đăng nhập</button><button data-t="up">Đăng ký</button></div>
  <form id="g-in"><label>Email<input type="email" name="email" autocomplete="username" required></label>
  <label>Mật khẩu<input type="password" name="pw" autocomplete="current-password" required></label>
  <button class="g-btn" type="submit">Đăng nhập</button><a href="#" id="g-forgot">Quên mật khẩu?</a></form>
  <form id="g-up" class="hide"><label>Họ và tên<input name="ten" required maxlength="80"></label><label>Cơ quan / đơn vị<input name="dv" maxlength="120"></label>
  <label>Email<input type="email" name="email" autocomplete="username" required></label>
  <label>Mật khẩu (ít nhất 8 ký tự)<input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>
  <label>Nhập lại mật khẩu<input type="password" name="pw2" minlength="8" autocomplete="new-password" required></label>
  <button class="g-btn" type="submit">Đăng ký</button><p class="g-note">Tài khoản mới cần quản trị viên duyệt trước khi xem bản đồ.</p></form>
  <p id="g-msg" class="g-msg"></p>`);
  if (note) msg(note, true);
  gate.querySelectorAll('.g-tabs button').forEach(b => b.onclick = () => { gate.querySelectorAll('.g-tabs button').forEach(x => x.classList.toggle('on', x === b)); $('g-in').classList.toggle('hide', b.dataset.t !== 'in'); $('g-up').classList.toggle('hide', b.dataset.t !== 'up'); msg(''); });
  $('g-in').onsubmit = async e => { e.preventDefault(); const f = e.target; msg('Đang đăng nhập…', true);
    try { await A.signInWithEmailAndPassword(auth, f.email.value.trim(), f.pw.value); } catch (x) { msg(err(x)); } };
  $('g-up').onsubmit = async e => { e.preventDefault(); const f = e.target;
    if (f.pw.value !== f.pw2.value) return msg('Hai mật khẩu không khớp.');
    msg('Đang tạo tài khoản…', true); signingUp = true;
    try {
      const c = await A.createUserWithEmailAndPassword(auth, f.email.value.trim(), f.pw.value);
      await A.updateProfile(c.user, { displayName: f.ten.value.trim() });
      await createProfile(c.user, f.ten.value.trim(), f.dv.value.trim());
      try { await A.sendEmailVerification(c.user); } catch (x) {}
      signingUp = false; route(c.user);
    } catch (x) { signingUp = false; msg(err(x)); } };
  $('g-forgot').onclick = async e => { e.preventDefault(); const em = $('g-in').email.value.trim(); if (!em) return msg('Nhập email vào ô Email rồi bấm lại "Quên mật khẩu?".');
    try { await A.sendPasswordResetEmail(auth, em); msg('Đã gửi thư đặt lại mật khẩu tới ' + em + '. Kiểm tra cả hộp thư Spam.', true); } catch (x) { msg(err(x)); } };
}
async function createProfile(u, ten, dv) {
  const ref = F.doc(db, 'users', u.uid);
  const s = await F.getDoc(ref);
  if (!s.exists()) await F.setDoc(ref, { email: (u.email || '').toLowerCase(), ho_ten: ten || u.displayName || '', don_vi: dv || '', status: 'cho_duyet', role: 'user', ngay_dk: F.serverTimestamp(), so_lan: 0 });
  return (await F.getDoc(ref)).data();
}
function waitScreen(title, text, verify) {
  screen(`<h2 class="g-h2">${title}</h2><p class="g-text">${text}</p>${verify ? '<button class="g-btn" id="g-ver">Gửi lại thư xác minh</button><button class="g-btn alt" id="g-chk">Tôi đã xác minh</button>' : '<button class="g-btn alt" id="g-chk">Kiểm tra lại</button>'}
  <button class="g-link" id="g-out">Đăng xuất</button><p id="g-msg" class="g-msg"></p>`);
  $('g-out').onclick = () => A.signOut(auth).then(() => location.reload());
  clearInterval(poll);
  const check = async silent => { const u = auth.currentUser; if (!u) return clearInterval(poll);
    if (!silent) msg('Đang kiểm tra…', true);
    try { await u.reload();
      if (verify && !u.emailVerified) { if (!silent) msg('Firebase vẫn ghi email này chưa xác minh. Mở thư từ noreply@vn-energy-map.firebaseapp.com và bấm liên kết trong thư.'); return; }
      if (verify) { clearInterval(poll); await u.getIdToken(true); route(u); } else if (!silent) route(u);
    } catch (x) { if (!silent) msg(err(x)); } };
  $('g-chk').onclick = () => check(false);
  if (verify) poll = setInterval(() => check(true), 5000);
  if (verify) $('g-ver').onclick = async () => { try { await A.sendEmailVerification(auth.currentUser); msg('Đã gửi thư xác minh tới ' + auth.currentUser.email + '. Dùng thư mới nhất, xem cả mục Spam.', true); } catch (x) { msg(err(x)); } };
}

async function route(u) {
  if (!u) return showLogin();
  if ((u.email || '').toLowerCase() === ADMIN && !u.emailVerified)
    return waitScreen('Xác minh email quản trị', `Mở hộp thư <b>${esc(u.email)}</b>, tìm thư từ <b>noreply@vn-energy-map.firebaseapp.com</b> (xem cả mục Spam) và bấm liên kết trong thư. Trang này sẽ tự mở khi xác minh xong.`, true);
  let p;
  try { p = await createProfile(u); } catch (x) { return waitScreen('Không đọc được hồ sơ', esc(err(x))); }
  const admin = isAdminUser(u);
  if (!admin && p.status === 'cho_duyet') return waitScreen('Đang chờ duyệt', `Tài khoản <b>${esc(u.email)}</b> đã đăng ký. Quản trị viên sẽ duyệt sớm; khi được duyệt, bấm "Kiểm tra lại" hoặc tải lại trang.`);
  if (!admin && p.status === 'khoa') return waitScreen('Tài khoản bị khoá', 'Tài khoản này đã bị khoá. Liên hệ quản trị viên để được mở lại.');
  window.USER = { uid: u.uid, email: u.email, ten: p.ho_ten || u.displayName || u.email, role: admin ? 'admin' : p.role };
  window.IS_ADMIN = admin; window.IS_EDITOR = admin || p.role === 'bien_tap';
  gate.classList.add('hide'); setupMenu();
  if (started) return; started = true;
  F.setDoc(F.doc(db, 'thong_ke', today()), { luot: F.increment(1) }, { merge: true }).catch(() => {});
  F.updateDoc(F.doc(db, 'users', u.uid), { lan_cuoi: F.serverTimestamp(), so_lan: F.increment(1) }).catch(() => {});
  window.applyKcnEdits = applyKcnEdits;
  window.startApp && window.startApp();
}
A.onAuthStateChanged(auth, u => { if (!signingUp) route(u); });
screen('<p class="g-msg ok">Đang tải…</p>');

// ---------- Menu tài khoản ----------
function setupMenu() {
  const m = $('menu'); if (!m || $('m-acc')) return;
  const h = document.createElement('div'); h.id = 'm-acc';
  h.innerHTML = `<h5>Tài khoản</h5><div class="m-user"><b>${esc(USER.ten)}</b><span>${esc(USER.email)} · ${IS_ADMIN ? 'Quản trị viên' : (USER.role === 'bien_tap' ? 'Biên tập viên' : 'Người dùng')}</span></div>
  ${IS_ADMIN ? '<button class="ml" id="m-admin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>Quản trị <span class="badge hide" id="m-badge"></span></button>' : ''}
  <button class="ml" id="m-out"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg>Đăng xuất</button>`;
  m.appendChild(h);
  $('m-out').onclick = () => A.signOut(auth).then(() => location.reload());
  if (IS_ADMIN) { $('m-admin').onclick = () => { m.classList.add('hide'); openAdmin(); }; pendingBadge(); }
}
async function pendingBadge() {
  try { const s = await F.getDocs(F.query(F.collection(db, 'users'), F.where('status', '==', 'cho_duyet'))); const b = $('m-badge'); if (b && s.size) { b.textContent = s.size; b.classList.remove('hide'); } if (s.size) window.toast?.(`Có ${s.size} tài khoản đang chờ duyệt (Menu → Quản trị)`); } catch (e) {}
}

// ---------- Sửa thông tin KCN ----------
const kKey = p => (p.osm_url ? p.osm_url.replace(/^https?:\/\/www\.openstreetmap\.org\//, '').replace('/', '_') : ((p.ten || '') + '|' + (p.tinh_2025 || '')).replace(/[\/.#$\[\]]/g, '-')).slice(0, 140);
const EDIT = [['trang_thai', 'Trạng thái', 'sel', ['', 'Đang hoạt động', 'Đang xây dựng', 'Đang giải phóng mặt bằng', 'Quy hoạch', 'Tạm dừng']], ['ty_le_lap_day', 'Tỷ lệ lấp đầy (%)', 'num'],
  ['chu_dau_tu', 'Chủ đầu tư hạ tầng', 'txt'], ['gia_thue', 'Giá thuê đất (VD: 120 USD/m²/chu kỳ)', 'txt'], ['nganh_nghe', 'Ngành nghề thu hút', 'txt'], ['website', 'Website', 'txt'], ['lien_he', 'Liên hệ', 'txt'], ['ghi_chu', 'Ghi chú', 'area']];
let EDITS = {};
async function applyKcnEdits(fc) {
  try { const s = await F.getDocs(F.collection(db, 'kcn_sua')); s.forEach(d => EDITS[d.id] = d.data()); } catch (e) { return; }
  fc.features.forEach(f => { const e = EDITS[kKey(f.properties)]; if (e) EDIT.forEach(([k]) => { if (k in e && e[k] !== null && e[k] !== '') f.properties[k] = e[k]; }); });
}
window.editKcn = id => {
  const it = (typeof ITEMS !== 'undefined' ? ITEMS : []).find(i => i.id === id); if (!it) return; const p = it.p;
  modal(`<h3>Sửa thông tin: ${esc(it.name)}</h3><form id="e-f">${EDIT.map(([k, l, t, o]) => `<label>${l}${t === 'sel' ? `<select name="${k}">${o.map(v => `<option${(p[k] || '') === v ? ' selected' : ''} value="${esc(v)}">${v || '– Chưa rõ –'}</option>`).join('')}</select>` : t === 'area' ? `<textarea name="${k}" rows="3">${esc(p[k] || '')}</textarea>` : `<input name="${k}" ${t === 'num' ? 'type="number" min="0" max="100" step="0.1"' : ''} value="${esc(p[k] ?? '')}">`}</label>`).join('')}
    <div class="e-act"><button type="button" class="g-btn alt" id="e-x">Huỷ</button><button class="g-btn" type="submit">Lưu</button></div><p id="g-msg" class="g-msg"></p></form>`);
  $('e-x').onclick = closeModal;
  $('e-f').onsubmit = async e => { e.preventDefault(); const f = e.target, v = {};
    EDIT.forEach(([k, , t]) => { let x = f[k].value.trim(); if (t === 'num') x = x === '' ? null : +x; v[k] = x; });
    try { await F.setDoc(F.doc(db, 'kcn_sua', kKey(p)), { ...v, ten: p.ten, tinh_2025: p.tinh_2025 || '', sua_boi: USER.email, sua_luc: F.serverTimestamp() }, { merge: true });
      Object.assign(p, v); const fp = (D.khu_cong_nghiep.features.find(x => x.properties._id === p._id) || {}).properties; if (fp) Object.assign(fp, v);
      it.status = v.trang_thai || it.status; closeModal(); window.toast?.('Đã lưu thông tin KCN'); window.openItem?.(it, false);
    } catch (x) { msg(err(x)); } };
};

// ---------- Trang quản trị ----------
function modal(h, wide) { let o = $('adm'); if (!o) { o = document.createElement('div'); o.id = 'adm'; document.body.appendChild(o); o.onclick = e => { if (e.target === o) closeModal(); }; }
  o.innerHTML = `<div class="adm-card${wide ? ' wide' : ''}">${h}</div>`; o.classList.remove('hide'); }
function closeModal() { $('adm')?.classList.add('hide'); }
const fd = t => t?.toDate ? t.toDate().toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '–';
const ST = { cho_duyet: ['Chờ duyệt', 'w'], duyet: ['Đã duyệt', 'ok'], khoa: ['Đã khoá', 'bad'] };
async function openAdmin(tab = 'u') {
  modal(`<div class="adm-h"><h3>Quản trị</h3><button class="x" id="a-x">×</button></div>
  <div class="g-tabs"><button data-t="u" class="${tab === 'u' ? 'on' : ''}">Người dùng</button><button data-t="s" class="${tab === 's' ? 'on' : ''}">Thống kê truy cập</button><button data-t="k" class="${tab === 'k' ? 'on' : ''}">Lịch sử sửa KCN</button></div><div id="a-b"><p class="g-msg ok">Đang tải…</p></div>`, true);
  $('a-x').onclick = closeModal;
  document.querySelectorAll('#adm .g-tabs button').forEach(b => b.onclick = () => openAdmin(b.dataset.t));
  try { if (tab === 'u') await tabUsers(); else if (tab === 's') await tabStats(); else await tabKcn(); } catch (x) { $('a-b').innerHTML = `<p class="g-msg">${esc(err(x))}</p>`; }
}
async function tabUsers() {
  const s = await F.getDocs(F.collection(db, 'users')); const U = []; s.forEach(d => U.push({ id: d.id, ...d.data() }));
  U.sort((a, b) => (a.status === 'cho_duyet' ? 0 : 1) - (b.status === 'cho_duyet' ? 0 : 1) || (b.ngay_dk?.seconds || 0) - (a.ngay_dk?.seconds || 0));
  const n = k => U.filter(u => u.status === k).length;
  $('a-b').innerHTML = `<div class="a-kpi"><div><b>${U.length}</b><span>tài khoản</span></div><div><b>${n('cho_duyet')}</b><span>chờ duyệt</span></div><div><b>${n('duyet')}</b><span>đã duyệt</span></div><div><b>${n('khoa')}</b><span>đã khoá</span></div></div>
  <div class="a-tbl"><table><thead><tr><th>Họ tên / email</th><th>Đơn vị</th><th>Đăng ký</th><th>Lần cuối</th><th>Lượt</th><th>Trạng thái</th><th>Vai trò</th><th></th></tr></thead><tbody>
  ${U.map(u => { const me = u.email === ADMIN; const [t, c] = ST[u.status] || ['?', 'w'];
    return `<tr data-u="${u.id}"><td><b>${esc(u.ho_ten || '–')}</b><br><small>${esc(u.email)}</small></td><td>${esc(u.don_vi || '')}</td><td>${fd(u.ngay_dk)}</td><td>${fd(u.lan_cuoi)}</td><td>${u.so_lan || 0}</td>
    <td><span class="pill ${me ? 'ok' : c}">${me ? 'Quản trị viên' : t}</span></td>
    <td>${me ? '–' : `<select data-role><option value="user"${u.role !== 'bien_tap' ? ' selected' : ''}>Người dùng</option><option value="bien_tap"${u.role === 'bien_tap' ? ' selected' : ''}>Biên tập (sửa KCN)</option></select>`}</td>
    <td class="a-btns">${me ? '' : (u.status !== 'duyet' ? '<button data-s="duyet" class="ok">Duyệt</button>' : '') + (u.status !== 'khoa' ? '<button data-s="khoa" class="bad">Khoá</button>' : '')}</td></tr>`; }).join('')}</tbody></table></div><p id="g-msg" class="g-msg"></p>`;
  $('a-b').onclick = async e => { const b = e.target.closest('button[data-s]'); if (!b) return; const id = b.closest('tr').dataset.u;
    try { await F.updateDoc(F.doc(db, 'users', id), { status: b.dataset.s, duyet_boi: USER.email, duyet_luc: F.serverTimestamp() }); await tabUsers(); pendingBadge(); } catch (x) { msg(err(x)); } };
  $('a-b').onchange = async e => { const s = e.target.closest('select[data-role]'); if (!s) return; const id = s.closest('tr').dataset.u;
    try { await F.updateDoc(F.doc(db, 'users', id), { role: s.value }); msg('Đã đổi vai trò', true); } catch (x) { msg(err(x)); } };
}
async function tabStats() {
  const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); days.push(d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0')); }
  const s = await F.getDocs(F.query(F.collection(db, 'thong_ke'), F.where(F.documentId(), '>=', days[0])));
  const L = {}; s.forEach(d => L[d.id] = d.data().luot || 0);
  const us = await F.getDocs(F.collection(db, 'users')); let homnay = 0, tuan = 0; const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  us.forEach(d => { const t = d.data().lan_cuoi?.toDate?.(); if (t && t >= t0) homnay++; if (t && Date.now() - t < 7 * 864e5) tuan++; });
  const v = days.map(d => L[d] || 0), mx = Math.max(1, ...v), sum = v.reduce((a, b) => a + b, 0);
  $('a-b').innerHTML = `<div class="a-kpi"><div><b>${L[days[29]] || 0}</b><span>lượt hôm nay</span></div><div><b>${sum}</b><span>lượt 30 ngày</span></div><div><b>${homnay}</b><span>người dùng hôm nay</span></div><div><b>${tuan}</b><span>người dùng 7 ngày</span></div></div>
  <div class="a-chart">${v.map((x, i) => `<div title="${days[i].slice(6)}/${days[i].slice(4, 6)}: ${x} lượt"><i style="height:${Math.round(x / mx * 100)}%"></i><span>${i % 5 === 4 || i === 29 ? days[i].slice(6) + '/' + days[i].slice(4, 6) : ''}</span></div>`).join('')}</div>
  <p class="g-note">Một lượt = một lần người dùng đã duyệt mở web. Số liệu tính theo giờ trên máy người xem.</p>`;
}
async function tabKcn() {
  const s = await F.getDocs(F.collection(db, 'kcn_sua')); const K = []; s.forEach(d => K.push(d.data())); K.sort((a, b) => (b.sua_luc?.seconds || 0) - (a.sua_luc?.seconds || 0));
  $('a-b').innerHTML = K.length ? `<div class="a-tbl"><table><thead><tr><th>KCN</th><th>Tỉnh</th><th>Trạng thái</th><th>Lấp đầy</th><th>Chủ đầu tư</th><th>Sửa bởi</th><th>Lúc</th></tr></thead><tbody>
  ${K.map(k => `<tr><td>${esc(k.ten)}</td><td>${esc(k.tinh_2025)}</td><td>${esc(k.trang_thai || '–')}</td><td>${k.ty_le_lap_day ?? '–'}</td><td>${esc(k.chu_dau_tu || '')}</td><td>${esc(k.sua_boi)}</td><td>${fd(k.sua_luc)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="g-text">Chưa có KCN nào được sửa. Mở một KCN trên bản đồ, bấm nút <b>✎ Sửa</b> trong thẻ thông tin.</p>';
}
