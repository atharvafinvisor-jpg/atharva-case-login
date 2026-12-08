import { firebaseConfig, ADMIN_EMAILS, TEAM_LEADERS } from './firebase-config.js';

const V = '10.12.2', G = 'https://www.gstatic.com/firebasejs/' + V + '/';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
const lakh = n => { n = +n || 0; return n >= 1e7 ? (n / 1e7).toFixed(2) + ' Cr' : n >= 1e5 ? (n / 1e5).toFixed(2) + ' L' : inr(n) };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const nnum = v => { const x = parseFloat(String(v ?? '').replace(/[,₹\s]/g, '')); return isFinite(x) ? x : 0 };
const show = (id, on) => { $(id).hidden = !on };
const authErr = e => {
  const c = (e && e.code) || '';
  return ({ 'auth/invalid-credential': 'Email ya password galat hai.', 'auth/wrong-password': 'Password galat hai.', 'auth/user-not-found': 'Is email se koi account nahi.', 'auth/email-already-in-use': 'Is email se account pehle se hai — Login karein.', 'auth/weak-password': 'Password kam se kam 6 akshar ka.', 'auth/invalid-email': 'Email sahi nahi hai.', 'auth/network-request-failed': 'Internet nahi chal raha.', 'auth/too-many-requests': 'Bahut koshish ho gayi, thodi der baad try karein.', 'permission-denied': 'Is kaam ki permission nahi hai.' })[c] || ('Dikkat: ' + (e && e.message || e));
};

const PRODS = ['PL', 'BL', 'HL', 'LAP', 'Flexi OD / DOD', 'Car loan', 'CA loan', 'Working capital', 'MSME / CGTMSE', 'Other'];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak', 'IDFC First', 'IndusInd', 'Central Bank of India', 'Bajaj Finance', 'Tata Capital', 'Aditya Birla Capital', 'L&T Finance', 'Godrej Capital', 'Poonawalla Fincorp', 'Piramal Finance', 'LIC Housing Finance', 'Chola', 'Aadhar Housing Finance', 'AU Small Finance', 'SMFG India Credit', 'Other'];
const STS = ['Logged in', 'Query', 'Credit approved', 'Sanctioned', 'Disbursed', 'Rejected'];
const ROLE = { admin: 'Admin', tl: 'Team leader', telecaller: 'Telecaller', subdsa: 'Sub-DSA', pending: 'Pending' };
const opt = (a, sel) => a.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');

let F = {}, auth, db, user = null, me = null, cases = [], users = [], unsub = [], stF = '', editId = null, view = 'cases';

/* ---------- boot ---------- */
(async () => {
  if (/PASTE_/.test(firebaseConfig.apiKey)) { $('bootMsg').textContent = 'Setup baaki: www/firebase-config.js mein Firebase config daalein (README dekhein).'; return }
  try {
    const [a, au, fs] = await Promise.all([import(G + 'firebase-app.js'), import(G + 'firebase-auth.js'), import(G + 'firebase-firestore.js')]);
    F = { ...a, ...au, ...fs };
  } catch (e) { $('bootMsg').textContent = 'Internet nahi mila. Net on karke app dobara kholein.'; return }
  const app = F.initializeApp(firebaseConfig);
  auth = F.getAuth(app);
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }) } catch (e) { db = F.getFirestore(app) }
  F.onAuthStateChanged(auth, onUser);
})();

async function onUser(u) {
  unsub.forEach(f => f()); unsub = []; user = u; me = null; cases = []; users = [];
  show('boot', false);
  window.APP_OK = false;
  if (!u) { $('v-elig').innerHTML = ''; show('main', false); show('pending', false); show('sheet', false); $('af').reset(); go('cases'); show('auth', true); return }
  show('auth', false);
  try {
    const ref = F.doc(db, 'users', u.uid);
    let snap = await F.getDoc(ref);
    if (!snap.exists()) {
      const isAdmin = ADMIN_EMAILS.map(x => x.toLowerCase()).includes((u.email || '').toLowerCase());
      if (!isAdmin) { const em = u.email; await F.signOut(auth); $('aMsg').className = 'msg err'; $('aMsg').textContent = em + ' Atharva Finvisor team mein registered nahi hai. Admin se account banwayein.'; return }
      const p = JSON.parse(localStorage.getItem('pendingProfile') || '{}');
      await F.setDoc(ref, { name: p.name || u.email.split('@')[0], mobile: p.mobile || '', email: u.email, role: isAdmin ? 'admin' : 'pending', active: isAdmin, tl: '', createdAt: Date.now() });
      localStorage.removeItem('pendingProfile');
      snap = await F.getDoc(ref);
    }
    unsub.push(F.onSnapshot(ref, s => { me = { uid: u.uid, ...s.data() }; route() }));
  } catch (e) { show('pending', true); $('pendMsg').textContent = authErr(e) }
}

function route() {
  const ok = me && me.active && me.role !== 'pending';
  show('pending', !ok); show('main', !!ok);
  window.APP_OK = !!ok;
  if (!ok) { $('pendMsg').textContent = me && me.role !== 'pending' && !me.active ? 'Aapka account inactive hai. Admin se baat karein.' : 'Aapka account ban gaya hai. Admin ke approve karte hi app khul jayega.'; return }
  $('meChip').textContent = me.name + ' · ' + ROLE[me.role];
  show('navTeam', me.role === 'admin' || me.role === 'tl');
  show('adminTools', me.role === 'admin');
  if (!unsub.casesOn) { unsub.casesOn = true; listen() }
  renderAll();
  if (localStorage.getItem('app_pending_case')) openPending();
}

function listen() {
  const col = F.collection(db, 'cases');
  const q = me.role === 'admin' ? col : me.role === 'tl' ? F.query(col, F.where('tl', '==', me.name)) : F.query(col, F.where('by', '==', me.uid));
  unsub.push(F.onSnapshot(q, s => { cases = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); renderCases() }, e => { $('list').innerHTML = `<div class="empty">${esc(authErr(e))}</div>` }));
  if (me.role === 'admin' || me.role === 'tl') {
    unsub.push(F.onSnapshot(F.collection(db, 'users'), s => { users = s.docs.map(d => ({ uid: d.id, ...d.data() })); renderTeam(); renderCases() }, () => { }));
  }
}

/* ---------- auth screen ---------- */
let upMode = false;
const setUp = m => { upMode = m; $('sIn').setAttribute('aria-pressed', !m); $('sUp').setAttribute('aria-pressed', m); show('upOnly', m); $('aGo').textContent = m ? 'Account banayein' : 'Login'; $('aPass').autocomplete = m ? 'new-password' : 'current-password'; $('aMsg').textContent = '' };
$('sIn').onclick = () => setUp(false); $('sUp').onclick = () => setUp(false);
$('af').addEventListener('submit', async e => {
  e.preventDefault(); const em = $('aEmail').value.trim(), pw = $('aPass').value, msg = $('aMsg'); msg.className = 'msg'; msg.textContent = 'Ruko…';
  try {
    if (upMode) {
      const nm = $('aName').value.trim(), mob = $('aMob').value.replace(/[^\d]/g, '').slice(-10);
      if (!nm) { msg.className = 'msg err'; msg.textContent = 'Naam daalein.'; return }
      if (mob && !/^[6-9]\d{9}$/.test(mob)) { msg.className = 'msg err'; msg.textContent = 'Mobile 10 digit ka.'; return }
      localStorage.setItem('pendingProfile', JSON.stringify({ name: nm, mobile: mob }));
      await F.createUserWithEmailAndPassword(auth, em, pw);
    } else await F.signInWithEmailAndPassword(auth, em, pw);
  } catch (err) { msg.className = 'msg err'; msg.textContent = authErr(err) }
});
$('aForgot').onclick = async () => { const em = $('aEmail').value.trim(), msg = $('aMsg'); if (!em) { msg.className = 'msg err'; msg.textContent = 'Pehle email daalein.'; return } try { await F.sendPasswordResetEmail(auth, em); msg.className = 'msg ok'; msg.textContent = 'Password reset ka link email par bhej diya.' } catch (e) { msg.className = 'msg err'; msg.textContent = authErr(e) } };
$('pOut').onclick = $('mOut').onclick = () => F.signOut(auth);
$('pRe').onclick = () => location.reload();

/* ---------- navigation ---------- */
document.querySelectorAll('nav.bot button').forEach(b => b.onclick = () => go(b.dataset.v));
function go(v) {
  view = v; document.querySelectorAll('nav.bot button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v));
  ['cases', 'elig', 'team', 'me'].forEach(x => show('v-' + x, x === v));
  $('vTitle').textContent = { cases: 'Cases', elig: 'Eligibility', team: 'Team', me: 'Profile' }[v];
  if (v === 'elig' && !$('elig')) { $('v-elig').innerHTML = '<iframe id="elig" src="eligibility.html?app=1" title="Eligibility"></iframe>' }
}
window.appNewCase = d => { localStorage.setItem('app_pending_case', JSON.stringify(d)); openPending() };
function openPending() { const d = JSON.parse(localStorage.getItem('app_pending_case') || 'null'); localStorage.removeItem('app_pending_case'); if (!d || !me) return; go('cases'); openCase(null, d) }

/* ---------- cases ---------- */
function teleName(uid) { const u = users.find(x => x.uid === uid); return u ? u.name : '' }
function renderAll() { renderCases(); renderTeam(); renderMe() }
function renderCases() {
  if (!me) return;
  const fb = $('fBy'); const showBy = me.role !== 'telecaller' && me.role !== 'subdsa';
  fb.hidden = !showBy;
  if (showBy) { const cur = fb.value; const names = [...new Set(cases.map(c => c.byName).filter(Boolean))].sort(); fb.innerHTML = '<option value="">Sab telecaller</option>' + names.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('') }
  const cnt = s => cases.filter(c => c.st === s);
  const disb = cnt('Disbursed').reduce((a, c) => a + nnum(c.sanc || c.amt), 0);
  $('stats').innerHTML = [['', 'Total', cases.length], ['Logged in', 'Login', cnt('Logged in').length], ['Query', 'Query', cnt('Query').length], ['Sanctioned', 'Sanction', cnt('Sanctioned').length + cnt('Credit approved').length], ['Disbursed', 'Disbursed', cnt('Disbursed').length, lakh(disb)], ['Rejected', 'Reject', cnt('Rejected').length]]
    .map(([v, t, n, sub]) => `<button class="stat" data-s="${esc(v)}" aria-pressed="${v === stF}"><b>${n}</b><span>${esc(t)}${sub ? ' · ' + esc(sub) : ''}</span></button>`).join('');
  const q = $('q').value.toLowerCase(), by = showBy ? fb.value : '';
  const td = today();
  const l = cases.filter(c => (!stF || c.st === stF || (stF === 'Sanctioned' && c.st === 'Credit approved')) && (!by || c.byName === by) && (!q || [c.name, c.bank, c.byName, c.rem, c.prod].join(' ').toLowerCase().includes(q)));
  $('list').innerHTML = l.length ? l.map(c => `<button class="row" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span class="r">${c.amt ? esc(lakh(c.amt)) : ''}</span>
    <span class="s">${esc(c.prod)} · ${esc(c.bank)} · <span class="st ${esc((c.st || '').split(' ')[0])}">${esc(c.st)}</span>${showBy ? ' · ' + esc(c.byName) : ''}${c.fol && c.fol <= td && !['Disbursed', 'Rejected'].includes(c.st) ? ' · <b style="color:var(--bad)">Follow-up ' + esc(c.fol) + '</b>' : ''}${c.rem ? '<br>' + esc(c.rem) : ''}</span></button>`).join('')
    : `<div class="empty">${cases.length ? 'Is filter mein koi case nahi.' : 'Abhi koi case nahi. Neeche "+ New case" dabayein, ya Eligibility se case banayein.'}</div>`;
}
$('stats').onclick = e => { const b = e.target.closest('.stat'); if (b) { stF = b.dataset.s === stF ? '' : b.dataset.s; renderCases() } };
$('q').oninput = renderCases; $('fBy').onchange = renderCases;
$('list').onclick = e => { const r = e.target.closest('.row'); if (r) openCase(cases.find(c => c.id === r.dataset.id)) };
$('add').onclick = () => openCase(null);

$('cProd').innerHTML = opt(PRODS); $('cBank').innerHTML = opt(BANKS); $('cSt').innerHTML = opt(STS);
function openCase(c, pre) {
  editId = c ? c.id : null; const d = c || {};
  $('shTitle').textContent = c ? c.name : 'New case';
  $('cName').value = d.name || pre?.name || ''; $('cProd').value = d.prod || pre?.prod || 'PL'; $('cBank').value = d.bank || 'HDFC Bank';
  $('cAmt').value = d.amt || pre?.amt || ''; $('cCib').value = d.cib || pre?.cib || ''; $('cDate').value = d.date || today(); $('cSt').value = d.st || 'Logged in';
  $('cSanc').value = d.sanc || ''; $('cRem').value = d.rem || ''; $('cFol').value = d.fol || '';
  const rep = d.report || pre?.report || ''; show('repWrap', !!rep); $('cRep').textContent = rep;
  const canAssign = me.role === 'admin' || me.role === 'tl';
  show('byWrap', canAssign);
  if (canAssign) { const team = users.filter(u => u.active && u.role !== 'pending' && (me.role === 'admin' || u.tl === me.name || u.uid === me.uid)); $('cBy').innerHTML = team.map(u => `<option value="${esc(u.uid)}" ${u.uid === (d.by || me.uid) ? 'selected' : ''}>${esc(u.name)} (${esc(ROLE[u.role])})</option>`).join('') }
  show('cDel', !!c && me.role === 'admin');
  const h = d.history || []; show('histWrap', h.length > 0);
  $('cHist').innerHTML = h.slice().reverse().map(x => `<div><b>${esc(x.st)}</b> · ${esc(new Date(x.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))} · ${esc(x.byName)}${x.rem ? '<br><span class="note">' + esc(x.rem) + '</span>' : ''}</div>`).join('');
  $('cMsg').textContent = ''; show('sheet', true); $('sheet').scrollTop = 0;
}
$('shClose').onclick = () => show('sheet', false);
let delArm = false;
$('cDel').onclick = async e => {
  if (!delArm) { delArm = true; e.target.textContent = 'Pakka delete?'; setTimeout(() => { delArm = false; e.target.textContent = 'Delete' }, 4000); return }
  try { await F.deleteDoc(F.doc(db, 'cases', editId)); show('sheet', false) } catch (err) { $('cMsg').className = 'msg err'; $('cMsg').textContent = authErr(err) }
};
$('cf').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('cMsg'); msg.className = 'msg'; msg.textContent = 'Save ho raha hai…';
  const byUid = (me.role === 'admin' || me.role === 'tl') && $('cBy').value ? $('cBy').value : me.uid;
  const byU = byUid === me.uid ? me : users.find(u => u.uid === byUid) || me;
  const tl = byU.role === 'tl' ? byU.name : (byU.tl || (me.role === 'tl' ? me.name : ''));
  const o = { name: $('cName').value.trim(), prod: $('cProd').value, bank: $('cBank').value, amt: nnum($('cAmt').value), cib: parseInt($('cCib').value) || null, date: $('cDate').value, st: $('cSt').value, sanc: nnum($('cSanc').value) || null, rem: $('cRem').value.trim(), fol: $('cFol').value, by: byUid, byName: byU.name, tl, updatedAt: Date.now() };
  if (!o.name) { msg.className = 'msg err'; msg.textContent = 'Customer ka naam daalein.'; return }
  try {
    if (editId) {
      const old = cases.find(c => c.id === editId) || {};
      const h = old.history || []; if (old.st !== o.st || (o.rem && o.rem !== old.rem)) h.push({ st: o.st, at: Date.now(), byName: me.name, rem: o.rem });
      await F.updateDoc(F.doc(db, 'cases', editId), { ...o, history: h });
    } else {
      const rep = $('cRep').textContent;
      await F.addDoc(F.collection(db, 'cases'), { ...o, report: rep || '', createdAt: Date.now(), createdBy: me.uid, history: [{ st: o.st, at: Date.now(), byName: me.name, rem: o.rem }] });
    }
    show('sheet', false);
  } catch (err) { msg.className = 'msg err'; msg.textContent = authErr(err) }
});

/* ---------- team (admin / TL) ---------- */
function renderTeam() {
  if (!me || (me.role !== 'admin' && me.role !== 'tl')) return;
  const isA = me.role === 'admin';
  show('addBox', isA); if (isA) fillTl();
  $('teamNote').textContent = isA ? 'Sirf yahan banaye gaye accounts hi app mein login kar sakte hain. Role / team leader badalne ya kisi ko band karne ke liye uske card par jaayein.' : 'Aapki team (sirf dekh sakte hain; badlaav Admin karega).';
  const pend = users.filter(u => u.role === 'pending');
  $('pendList').innerHTML = isA && pend.length ? '<h3 style="margin:8px 0">Approval baaki (' + pend.length + ')</h3>' + pend.map(u => userCard(u, true)).join('') : '';
  const list = users.filter(u => u.role !== 'pending' && (isA || u.tl === me.name || u.uid === me.uid)).sort((a, b) => (a.active === b.active ? 0 : a.active ? -1 : 1) || a.name.localeCompare(b.name));
  $('teamList').innerHTML = list.length ? list.map(u => userCard(u, false)).join('') : '<div class="empty">Abhi team mein koi nahi.</div>';
}
function userCard(u, pend) {
  const isA = me.role === 'admin', cs = cases.filter(c => c.by === u.uid), dis = cs.filter(c => c.st === 'Disbursed');
  const tls = [...new Set([...TEAM_LEADERS, ...users.filter(x => x.role === 'tl').map(x => x.name)])];
  return `<div class="row" style="display:block;${u.active === false && !pend ? 'opacity:.6' : ''}" data-u="${esc(u.uid)}">
    <b>${esc(u.name)}</b> <span class="st">${esc(ROLE[u.role] || u.role)}${u.active === false && !pend ? ' · inactive' : ''}</span>
    <div class="note">${esc(u.email)}${u.mobile ? ' · ' + esc(u.mobile) : ''}${u.tl ? ' · TL: ' + esc(u.tl) : ''}${pend ? '' : ' · ' + cs.length + ' cases, ' + dis.length + ' disbursed'}</div>
    ${isA && u.uid !== me.uid ? `<div class="g2" style="margin-top:4px">
      <div><label>Role</label><select data-f="role">${['telecaller', 'subdsa', 'tl', 'admin'].map(r => `<option value="${r}" ${u.role === r || (pend && r === 'telecaller') ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select></div>
      <div><label>Team leader</label><select data-f="tl"><option value="">—</option>${tls.map(t => `<option ${t === u.tl ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
      <div class="bar" style="margin-top:8px">${pend ? '<button class="sm" data-a="approve">Approve</button><button class="ghost sm" data-a="reject">Reject</button>' : `<button class="ghost sm" data-a="save">Save</button><button class="ghost sm" data-a="toggle">${u.active ? 'Inactive karein' : 'Active karein'}</button><button class="ghost sm" data-a="reset">Password link bhejein</button>`}</div>` : ''}
  </div>`;
}
$('v-team').addEventListener('click', async e => {
  const a = e.target.dataset.a; if (!a) return; const card = e.target.closest('[data-u]'), uid = card.dataset.u, u = users.find(x => x.uid === uid);
  if (a === 'reset') { try { await F.sendPasswordResetEmail(auth, u.email); $('teamNote').textContent = u.email + ' par password set karne ka link bhej diya.' } catch (err) { $('teamNote').textContent = authErr(err) } return }
  const role = card.querySelector('[data-f=role]').value, tl = card.querySelector('[data-f=tl]').value;
  const upd = a === 'approve' || a === 'save' ? { role, tl, active: a === 'approve' ? true : u.active } : a === 'toggle' ? { active: !u.active } : { role: 'pending', active: false, rejected: true };
  try { await F.updateDoc(F.doc(db, 'users', uid), upd) } catch (err) { $('teamNote').textContent = authErr(err) }
});


/* ---------- admin: naya member ---------- */
function fillTl() { const sel = $('nTl'), cur = sel.value; const tls = [...new Set([...TEAM_LEADERS, ...users.filter(x => x.role === 'tl').map(x => x.name)])]; sel.innerHTML = '<option value="">—</option>' + tls.map(t => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('') }
const genPass = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const a = new Uint32Array(10); crypto.getRandomValues(a); return 'Af@' + [...a].map(x => c[x % c.length]).join('') };
$('nGen').onclick = () => { $('nPass').value = genPass() };
let secAuth = null;
$('nf').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('nMsg'); msg.className = 'msg';
  if (!me || me.role !== 'admin') { msg.className = 'msg err'; msg.textContent = 'Sirf Admin account bana sakta hai.'; return }
  const name = $('nName').value.trim(), email = $('nEmail').value.trim().toLowerCase(), mobile = $('nMob').value.replace(/[^\d]/g, '').slice(-10), role = $('nRole').value, tl = $('nTl').value, pw = $('nPass').value;
  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) { msg.className = 'msg err'; msg.textContent = 'Mobile 10 digit ka.'; return }
  if (users.some(x => (x.email || '').toLowerCase() === email)) { msg.className = 'msg err'; msg.textContent = 'Is email ka account pehle se hai.'; return }
  $('nGo').disabled = true; msg.textContent = 'Account ban raha hai…';
  try {
    if (!secAuth) { const sec = F.initializeApp(firebaseConfig, 'admin-create'); secAuth = F.getAuth(sec); try { await F.setPersistence(secAuth, F.inMemoryPersistence) } catch (x) { } }
    const cr = await F.createUserWithEmailAndPassword(secAuth, email, pw);
    await F.setDoc(F.doc(db, 'users', cr.user.uid), { name, email, mobile, role, tl, active: true, createdAt: Date.now(), createdBy: me.uid });
    await F.signOut(secAuth);
    let linkTxt = ''; try { await F.sendPasswordResetEmail(auth, email); linkTxt = ' Password badalne ka link bhi email par bhej diya.' } catch (x) { }
    msg.className = 'msg ok'; msg.textContent = name + ' ka account ban gaya. Login: ' + email + ' · Password: ' + pw + '.' + linkTxt;
    $('nf').reset(); fillTl();
  } catch (err) { msg.className = 'msg err'; msg.textContent = err && err.code === 'auth/email-already-in-use' ? 'Is email se Firebase mein account pehle se hai. Uske card par jaakar role set karein, ya Firebase console se purana account hata dein.' : authErr(err); try { await F.signOut(secAuth) } catch (x) { } }
  finally { $('nGo').disabled = false }
});

/* ---------- profile + admin export ---------- */
function renderMe() { if (!me) return; $('meName').textContent = me.name; $('meInfo').textContent = me.email + ' · ' + ROLE[me.role] + (me.tl ? ' · TL: ' + me.tl : ''); $('mName').value = me.name; $('mMob').value = me.mobile || '' }
$('mSave').onclick = async () => { try { await F.updateDoc(F.doc(db, 'users', me.uid), { name: $('mName').value.trim() || me.name, mobile: $('mMob').value.replace(/[^\d]/g, '').slice(-10) }); $('mMsg').className = 'msg ok'; $('mMsg').textContent = 'Save ho gaya.' } catch (e) { $('mMsg').className = 'msg err'; $('mMsg').textContent = authErr(e) } };
function misRows() { return [['Login date', 'Customer', 'Product', 'Bank/NBFC', 'Amount', 'Sanction/Disbursed', 'CIBIL', 'Telecaller', 'Team leader', 'Status', 'Remarks', 'Follow-up'], ...cases.map(c => [c.date, c.name, c.prod, c.bank, c.amt || '', c.sanc || '', c.cib || '', c.byName, c.tl, c.st, c.rem, c.fol || ''])] }
$('xMis').onclick = async () => { const t = misRows().map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); $('xMsg').className = 'msg ok'; $('xMsg').textContent = cases.length + ' cases copy ho gaye — Google Sheet ke cell A1 mein paste karein.' } catch (e) { $('xMsg').className = 'msg err'; $('xMsg').textContent = 'Copy nahi hua.' } };
$('xCsv').onclick = async () => {
  const csv = misRows().map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n'), fn = 'Atharva cases ' + today() + '.csv';
  try { await saveFile(fn, csv); $('xMsg').className = 'msg ok'; $('xMsg').textContent = fn + ' taiyaar.' } catch (e) { $('xMsg').className = 'msg err'; $('xMsg').textContent = 'File nahi bani: ' + (e.message || e) }
};
export async function saveFile(name, text) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (P && P.Filesystem && P.Share) {
    const data = btoa(unescape(encodeURIComponent(text)));
    const r = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    await P.Share.share({ title: name, url: r.uri, dialogTitle: 'File bhejein / save karein' });
  } else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click() }
}
