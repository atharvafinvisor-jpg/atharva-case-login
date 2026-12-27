import { firebaseConfig, ADMIN_EMAILS, TEAM_LEADERS } from './firebase-config.js?v=crm1';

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
  return ({ 'auth/invalid-credential': 'Incorrect email or password.', 'auth/wrong-password': 'Incorrect password.', 'auth/user-not-found': 'No account with this email.', 'auth/email-already-in-use': 'An account with this email already exists — please log in.', 'auth/weak-password': 'Password must be at least 6 characters.', 'auth/invalid-email': 'Invalid email.', 'auth/network-request-failed': 'No internet connection.', 'auth/too-many-requests': 'Too many attempts; try again later.', 'permission-denied': 'You do not have permission for this.' })[c] || ('Error: ' + (e && e.message || e));
};

const PRODS = ['PL', 'BL', 'HL', 'LAP', 'Flexi OD / DOD', 'Car loan', 'CA loan', 'Working capital', 'MSME / CGTMSE', 'Other'];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak', 'IDFC First', 'IndusInd', 'Central Bank of India', 'Bajaj Finance', 'Tata Capital', 'Aditya Birla Capital', 'L&T Finance', 'Godrej Capital', 'Poonawalla Fincorp', 'Piramal Finance', 'LIC Housing Finance', 'Chola', 'Aadhar Housing Finance', 'AU Small Finance', 'SMFG India Credit', 'Other'];
const STS = ['Logged in', 'Query', 'Credit approved', 'Sanctioned', 'Disbursed', 'Rejected'];
const ROLE = { admin: 'Admin', tl: 'Team leader', telecaller: 'Telecaller', subdsa: 'Sub-DSA', pending: 'Pending' };
const opt = (a, sel) => a.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');

const CRM_ROLE = { 'Admin': 'admin', 'Team Leader': 'tl', 'Telecaller': 'telecaller', 'Sub-DSA': 'subdsa', 'pending': 'pending' };
let rawUsers = [], rawMe = null;
function norm(d, uid) { const x = { uid, ...d }; x.role = CRM_ROLE[d.role] || d.role || 'pending'; x.active = d.active !== false; x.tlUid = d.tl || ''; const t = rawUsers.find(u => u.uid === d.tl); x.tl = t ? (t.name || '') : ''; x.name = d.name || (d.email || '').split('@')[0]; return x }
function reNorm() { users = rawUsers.map(u => norm(u, u.uid)); if (rawMe) { const isOwner = ADMIN_EMAILS.map(x => x.toLowerCase()).includes((user && user.email || '').toLowerCase()); me = norm(rawMe, user.uid); if (isOwner) { me.role = 'admin'; me.active = true } } }
let appAcl = [], dsaAcl = [], dsaApps = [], dsaOn = false, dsaQ = '';
const RESET_URL = 'https://script.google.com/macros/s/AKfycbwuwkkr3-IaYsLK4fSTCqzk3SqcaH-6VCKEQwwDYw-8g2YFGpb8GahYHihRf7MGUd9efQ/exec';
let F = {}, auth, db, user = null, me = null, cases = [], users = [], unsub = [], stF = '', editId = null, view = 'home';

/* ---------- boot ---------- */
(async () => {
  if (/PASTE_/.test(firebaseConfig.apiKey)) { $('bootMsg').textContent = 'Setup pending: add the Firebase config to www/firebase-config.js (see README).'; return }
  try {
    const [a, au, fs] = await Promise.all([import(G + 'firebase-app.js'), import(G + 'firebase-auth.js'), import(G + 'firebase-firestore.js')]);
    F = { ...a, ...au, ...fs };
  } catch (e) { $('bootMsg').textContent = 'No internet. Turn on data and reopen the app.'; return }
  const app = F.initializeApp(firebaseConfig);
  auth = F.getAuth(app);
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }) } catch (e) { db = F.getFirestore(app) }
  F.onAuthStateChanged(auth, onUser);
})();

async function onUser(u) {
  unsub.forEach(f => f()); unsub = []; user = u; me = null; cases = []; users = []; rawUsers = []; rawMe = null; appAcl = []; dsaAcl = []; dsaApps = []; dsaOn = false;
  show('boot', false);
  window.APP_OK = false;
  if (!u) { $('v-elig').innerHTML = ''; show('main', false); show('pending', false); show('sheet', false); $('af').reset(); go('home'); show('auth', true); return }
  show('auth', false);
  try {
    const ref = F.doc(db, 'users', u.uid);
    const isOwner = ADMIN_EMAILS.map(x => x.toLowerCase()).includes((u.email || '').toLowerCase());
    const snap = await F.getDoc(ref);
    if (!snap.exists() && !isOwner) { const em = u.email; await F.signOut(auth); $('aMsg').className = 'msg err'; $('aMsg').textContent = em + ' is not registered in the Atharva CRM team. Ask the CRM Admin to create an account.'; return }
    if (!snap.exists()) { rawMe = { name: 'Ajay Shukla', email: u.email, role: 'Admin', active: true }; reNorm(); route() }
    else unsub.push(F.onSnapshot(ref, s => { rawMe = s.data() || {}; reNorm(); route() }));
  } catch (e) { show('pending', true); $('pendMsg').textContent = authErr(e) }
}

// Partner accounts (made from a partner registration) see only Eligibility + Profile unless the Admin ticks them in "Partner app access".
const isPartnerMe = () => !!(rawMe && rawMe.partnerType);
const fullOk = () => !!me && (me.role === 'admin' || !isPartnerMe() || appAcl.includes(me.uid));
function partnerGate() {
  if (!me) return; const full = fullOk();
  document.querySelectorAll('nav.bot button[data-v="home"], nav.bot button[data-v="cases"]').forEach(b => { b.hidden = !full });
  show('navTeam', full && (me.role === 'admin' || me.role === 'tl'));
  if (!full && view !== 'elig' && view !== 'me') go('elig');
}
function route() {
  const ok = me && me.active && (me.role !== 'pending' || isPartnerMe());
  show('pending', !ok); show('main', !!ok);
  window.APP_OK = !!ok;
  if (!ok) { $('pendMsg').textContent = me && me.role !== 'pending' && !me.active ? 'Your account is inactive. Please contact the Admin.' : 'Your account has been created. The app opens as soon as the Admin approves it.'; return }
  $('meChip').textContent = me.name + ' · ' + (isPartnerMe() && me.role === 'pending' ? 'Partner' : ROLE[me.role]);
  show('navTeam', me.role === 'admin' || me.role === 'tl');
  if (!fullOk() && view !== 'elig' && view !== 'me') view = 'elig';
  show('adminTools', me.role === 'admin');
  if (!unsub.casesOn) { unsub.casesOn = true; listen() }
  renderAll();
  if (!unsub.viewed) { unsub.viewed = true; go(view) }
  partnerGate();
  if (localStorage.getItem('app_pending_case')) openPending();
}

function listen() {
  const col = F.collection(db, 'cases');
  const q = me.role === 'admin' ? col : me.role === 'tl' ? F.query(col, F.where('tl', '==', me.name)) : F.query(col, F.where('by', '==', me.uid));
  unsub.push(F.onSnapshot(q, s => { cases = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); renderCases(); renderHome() }, e => { $('list').innerHTML = `<div class="empty">${esc(authErr(e))}</div>` }));
  unsub.push(F.onSnapshot(F.doc(db, 'appAcl', 'main'), s => { appAcl = (s.data() || {}).uids || []; partnerGate(); if (me && me.role === 'admin' && view === 'dsa') renderDsa() }, () => { appAcl = []; partnerGate() }));
  unsub.push(F.onSnapshot(F.doc(db, 'dsaAcl', 'main'), s => { dsaAcl = (s.data() || {}).uids || []; dsaGate() }, () => { dsaAcl = []; dsaGate() }));
  unsub.push(F.onSnapshot(F.collection(db, 'users'), s => { rawUsers = s.docs.map(d => ({ uid: d.id, ...d.data() })); reNorm(); $('meChip').textContent = me.name + ' · ' + ROLE[me.role]; renderTeam(); renderCases(); renderMe(); dsaGate() }, () => { }));
}

/* ---------- auth screen ---------- */
let upMode = false;
const setUp = m => { upMode = m; $('sIn').setAttribute('aria-pressed', !m); $('sUp').setAttribute('aria-pressed', m); show('upOnly', m); $('aGo').textContent = m ? 'Account banayein' : 'Login'; $('aPass').autocomplete = m ? 'new-password' : 'current-password'; $('aMsg').textContent = '' };
$('sIn').onclick = () => setUp(false); $('sUp').onclick = () => setUp(false);
$('af').addEventListener('submit', async e => {
  e.preventDefault(); const em = $('aEmail').value.trim(), pw = $('aPass').value, msg = $('aMsg'); msg.className = 'msg'; msg.textContent = 'Please wait…';
  try {
    if (upMode) {
      const nm = $('aName').value.trim(), mob = $('aMob').value.replace(/[^\d]/g, '').slice(-10);
      if (!nm) { msg.className = 'msg err'; msg.textContent = 'Enter your name.'; return }
      if (mob && !/^[6-9]\d{9}$/.test(mob)) { msg.className = 'msg err'; msg.textContent = 'Mobile must be 10 digits.'; return }
      localStorage.setItem('pendingProfile', JSON.stringify({ name: nm, mobile: mob }));
      await F.createUserWithEmailAndPassword(auth, em, pw);
    } else await F.signInWithEmailAndPassword(auth, em, pw);
  } catch (err) { msg.className = 'msg err'; msg.textContent = authErr(err) }
});
$('aForgot').onclick = async () => { const em = $('aEmail').value.trim(), msg = $('aMsg'); if (!em) { msg.className = 'msg err'; msg.textContent = 'Enter your email first.'; return } try { await F.sendPasswordResetEmail(auth, em); msg.className = 'msg ok'; msg.textContent = 'Password reset link sent to your email.' } catch (e) { msg.className = 'msg err'; msg.textContent = authErr(e) } };
$('pOut').onclick = $('mOut').onclick = () => F.signOut(auth);
$('pRe').onclick = () => location.reload();

/* ---------- navigation ---------- */
document.querySelectorAll('nav.bot button').forEach(b => b.onclick = () => go(b.dataset.v));
function go(v) {
  if (me && !fullOk() && v !== 'elig' && v !== 'me') v = 'elig';
  view = v; document.querySelectorAll('nav.bot button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v));
  if ((v === 'dsa' || v === 'tc' || v === 'con' || v === 'ca') && !dsaOk()) v = 'cases';
  if (v === 'dsa' || v === 'tc' || v === 'con' || v === 'ca') dsaMode = v;
  const vv = v === 'tc' || v === 'con' || v === 'ca' ? 'dsa' : v;
  ['home', 'cases', 'elig', 'team', 'dsa', 'me'].forEach(x => show('v-' + x, x === vv));
  $('vTitle').textContent = { home: 'Home', cases: 'Cases', elig: 'Eligibility', team: 'Team', dsa: 'DSA recruitment', tc: 'Telecaller hiring', con: 'Referral connectors', ca: 'CA partners', me: 'Profile' }[v];
  if (v === 'home') renderHome();
  if (vv === 'dsa') renderDsa();
  if (v === 'elig' && !$('elig')) { $('v-elig').innerHTML = '<iframe id="elig" src="eligibility.html?app=1" title="Eligibility"></iframe>' }
}
window.appNewCase = d => { localStorage.setItem('app_pending_case', JSON.stringify(d)); openPending() };
function openPending() { const d = JSON.parse(localStorage.getItem('app_pending_case') || 'null'); localStorage.removeItem('app_pending_case'); if (!d || !me || !fullOk()) return; go('cases'); openCase(null, d) }

/* ---------- cases ---------- */
function teleName(uid) { const u = users.find(x => x.uid === uid); return u ? u.name : '' }
function renderAll() { renderCases(); renderTeam(); renderMe(); renderHome() }
function renderCases() {
  if (!me) return;
  const fb = $('fBy'); const showBy = me.role !== 'telecaller' && me.role !== 'subdsa';
  fb.hidden = !showBy;
  if (showBy) { const cur = fb.value; const names = [...new Set(cases.map(c => c.byName).filter(Boolean))].sort(); fb.innerHTML = '<option value="">All telecallers</option>' + names.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('') }
  const cnt = s => cases.filter(c => c.st === s);
  const disb = cnt('Disbursed').reduce((a, c) => a + nnum(c.sanc || c.amt), 0);
  $('stats').innerHTML = [['', 'Total', cases.length], ['Logged in', 'Login', cnt('Logged in').length], ['Query', 'Query', cnt('Query').length], ['Sanctioned', 'Sanction', cnt('Sanctioned').length + cnt('Credit approved').length], ['Disbursed', 'Disbursed', cnt('Disbursed').length, lakh(disb)], ['Rejected', 'Reject', cnt('Rejected').length]]
    .map(([v, t, n, sub]) => `<button class="stat" data-s="${esc(v)}" aria-pressed="${v === stF}"><b>${n}</b><span>${esc(t)}${sub ? ' · ' + esc(sub) : ''}</span></button>`).join('');
  const q = $('q').value.toLowerCase(), by = showBy ? fb.value : '';
  const td = today();
  const l = cases.filter(c => (!stF || c.st === stF || (stF === 'Sanctioned' && c.st === 'Credit approved')) && (!by || c.byName === by) && (!q || [c.name, c.bank, c.byName, c.rem, c.prod].join(' ').toLowerCase().includes(q)));
  $('list').innerHTML = l.length ? l.map(c => `<button class="row" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span class="r">${c.amt ? esc(lakh(c.amt)) : ''}</span>
    <span class="s">${esc(c.prod)} · ${esc(c.bank)} · <span class="st ${esc((c.st || '').split(' ')[0])}">${esc(c.st)}</span>${showBy ? ' · ' + esc(c.byName) : ''}${c.fol && c.fol <= td && !['Disbursed', 'Rejected'].includes(c.st) ? ' · <b style="color:var(--bad)">Follow-up ' + esc(c.fol) + '</b>' : ''}${c.rem ? '<br>' + esc(c.rem) : ''}</span></button>`).join('')
    : `<div class="empty">${cases.length ? 'No cases in this filter.' : 'No cases yet. Tap "+ New case" below, or create one from Eligibility.'}</div>`;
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
  if (!delArm) { delArm = true; e.target.textContent = 'Delete permanently?'; setTimeout(() => { delArm = false; e.target.textContent = 'Delete' }, 4000); return }
  try { await F.deleteDoc(F.doc(db, 'cases', editId)); show('sheet', false) } catch (err) { $('cMsg').className = 'msg err'; $('cMsg').textContent = authErr(err) }
};
$('cf').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('cMsg'); msg.className = 'msg'; msg.textContent = 'Saving…';
  const byUid = (me.role === 'admin' || me.role === 'tl') && $('cBy').value ? $('cBy').value : me.uid;
  const byU = byUid === me.uid ? me : users.find(u => u.uid === byUid) || me;
  const tl = byU.role === 'tl' ? byU.name : (byU.tl || (me.role === 'tl' ? me.name : ''));
  const o = { name: $('cName').value.trim(), prod: $('cProd').value, bank: $('cBank').value, amt: nnum($('cAmt').value), cib: parseInt($('cCib').value) || null, date: $('cDate').value, st: $('cSt').value, sanc: nnum($('cSanc').value) || null, rem: $('cRem').value.trim(), fol: $('cFol').value, by: byUid, byName: byU.name, tl, updatedAt: Date.now() };
  if (!o.name) { msg.className = 'msg err'; msg.textContent = 'Enter the customer name.'; return }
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
  $('teamNote').textContent = isA ? 'Team members are added / approved on the CRM Admin website. The same email and password work in this app. Roles, team leaders and deactivation are also managed in the CRM Admin.' : 'Your team (view only; changes are made by the Admin).';
  const pend = users.filter(u => u.role === 'pending');
  $('pendList').innerHTML = isA && pend.length ? '<p class="note">' + pend.length + ' new account(s) awaiting approval in the CRM. Approve them on the CRM Admin website.</p>' : '';
  const list = users.filter(u => u.role !== 'pending' && (isA || u.tl === me.name || u.uid === me.uid)).sort((a, b) => (a.active === b.active ? 0 : a.active ? -1 : 1) || a.name.localeCompare(b.name));
  $('teamList').innerHTML = list.length ? list.map(u => userCard(u, false)).join('') : '<div class="empty">No team members yet.</div>';
}
function userCard(u, pend) {
  const isA = me.role === 'admin', cs = cases.filter(c => c.by === u.uid), dis = cs.filter(c => c.st === 'Disbursed');
  const tls = [...new Set([...TEAM_LEADERS, ...users.filter(x => x.role === 'tl').map(x => x.name)])];
  return `<div class="row" style="display:block;${u.active === false && !pend ? 'opacity:.6' : ''}" data-u="${esc(u.uid)}">
    <b>${esc(u.name)}</b> <span class="st">${esc(ROLE[u.role] || u.role)}${u.active === false && !pend ? ' · inactive' : ''}</span>
    <div class="note">${esc(u.email)}${u.mobile ? ' · ' + esc(u.mobile) : ''}${u.tl ? ' · TL: ' + esc(u.tl) : ''}${pend ? '' : ' · ' + cs.length + ' cases, ' + dis.length + ' disbursed'}</div>
    ${isA && u.uid !== me.uid ? `<div class="bar" style="margin-top:8px"><button class="ghost sm" data-a="reset">Send password link</button><button class="ghost sm" data-a="resetwa" style="color:#128c4b;border-color:#9fd8b5">Password link on WhatsApp</button></div>` : ''}
  </div>`;
}
$('v-team').addEventListener('click', async e => {
  const a = e.target.dataset.a; if (!a) return; const card = e.target.closest('[data-u]'), uid = card.dataset.u, u = users.find(x => x.uid === uid);
  if (a === 'resetwa') {
    const mob = String(u.mobile || '').replace(/\D/g, '').slice(-10), note = $('teamNote');
    if (mob.length !== 10) { note.textContent = u.name + ': mobile number missing in profile, cannot open WhatsApp.'; return }
    const w = window.open('about:blank', '_blank'); const b = e.target, t0 = b.textContent; b.textContent = 'Making link…'; b.disabled = true;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const r = await fetch(RESET_URL, { method: 'POST', body: JSON.stringify({ action: 'resetLink', uid: u.uid, idToken }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.err || 'Could not make the link');
      const msg = 'Hi ' + (u.name || '').split(' ')[0] + ', Atharva Finvisor app ka password set/reset karne ke liye ye link kholiye (1 ghante tak valid):\n' + j.link + '\n\nNaya password set karke is email se login kijiye: ' + j.email + '\nApp: https://atharvafinvisor-jpg.github.io/atharva-case-login/\n\n- Atharva Finvisor';
      const wa = 'https://wa.me/91' + mob + '?text=' + encodeURIComponent(msg);
      if (w) w.location.href = wa; else location.href = wa;
      note.textContent = u.name + ': WhatsApp opened with the password link (valid 1 hour). Press Send in WhatsApp.';
    } catch (err) { if (w) w.close(); note.textContent = u.name + ': ' + (err.message || err) }
    b.textContent = t0; b.disabled = false; return
  }
  if (a === 'reset') { try { await F.sendPasswordResetEmail(auth, u.email); $('teamNote').textContent = u.email + ': password setup link sent.' } catch (err) { $('teamNote').textContent = authErr(err) } return }
});




/* ---------- home + EMI calculator ---------- */
const HP = [
  { k: 'pl', n: 'Personal Loan', t: 'Salaried · no guarantor', roi: 10.5, y: 7, p: 'PL', a: 1000000 },
  { k: 'bl', n: 'Business Loan', t: 'Self-employed · unsecured', roi: 14, y: 7, p: 'BL', a: 2000000 },
  { k: 'prof', n: 'Doctor / CA / Professional', t: 'Professional loan', roi: 11, y: 7, p: 'CA loan', a: 2500000 },
  { k: 'hl', n: 'Home Loan', t: 'Purchase · construction · BT', roi: 8.5, y: 20, p: 'HL', a: 5000000 },
  { k: 'lap', n: 'Loan Against Property', t: 'Residential / commercial', roi: 9.5, y: 15, p: 'LAP', a: 5000000 },
  { k: 'car', n: 'Car Loan', t: 'New / used car', roi: 9, y: 7, p: 'Car loan', a: 800000 },
  { k: 'od', n: 'Flexi OD / DOD', t: 'Interest only on usage', roi: 11, y: 5, p: 'Flexi OD / DOD', a: 2000000, od: 1 },
  { k: 'wc', n: 'Working Capital / MSME', t: 'CC / OD · CGTMSE', roi: 11, y: 5, p: 'Working capital', a: 5000000 },
  { k: 'eq', n: 'Industrial Equipment', t: 'Machinery finance', roi: 12, y: 5, p: 'MSME / CGTMSE', a: 3000000 }
];
let hSel = 'pl';
const emiOf = (P, r, n) => { const m = r / 1200; return m ? P * m * Math.pow(1 + m, n) / (Math.pow(1 + m, n) - 1) : P / n };
function renderHome() {
  if (!me) return;
  $('hName').textContent = (me.name || '').split(' ')[0];
  const mon = today().slice(0, 7), mine = cases, mth = mine.filter(c => (c.date || '').slice(0, 7) === mon), dis = mth.filter(c => c.st === 'Disbursed');
  $('hStats').innerHTML = [['Logins this month', mth.length], ['Disbursed', dis.length + ' · ' + lakh(dis.reduce((s, c) => s + (+c.sanc || +c.amt || 0), 0))], ['Open cases', mine.filter(c => !['Disbursed', 'Rejected'].includes(c.st)).length]].map(([k, v]) => `<div class="stat"><b style="font-size:20px">${esc(v)}</b><span>${esc(k)}</span></div>`).join('');
  if (!$('hProds').dataset.done) {
    $('hProds').dataset.done = 1;
    $('hProds').innerHTML = HP.map(x => `<button class="prod" data-hp="${x.k}" aria-pressed="${x.k === hSel}"><b>${esc(x.n)}</b><span>${esc(x.t)}</span><br><i>${x.roi}% onwards · up to ${x.y} years</i></button>`).join('');
    $('eProd').innerHTML = HP.map(x => `<option value="${x.k}">${esc(x.n)}</option>`).join('');
    setProd(hSel, true);
  }
}
function setProd(k, init) {
  const x = HP.find(p => p.k === k) || HP[0]; hSel = x.k; $('eProd').value = x.k;
  document.querySelectorAll('[data-hp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hp === x.k));
  $('eRoi').value = x.roi; $('eTen').value = x.y; if (init || !$('eAmt').dataset.touched) $('eAmt').value = x.a;
  calcEmi(true);
}
function calcEmi(sync) {
  const P = +$('eAmt').value, r = +$('eRoi').value, y = +$('eTen').value, n = y * 12, x = HP.find(p => p.k === hSel);
  if (sync) { $('eAmtN').value = P.toLocaleString('en-IN'); $('eRoiN').value = r; $('eTenN').value = y }
  const e = emiOf(P, r, n), tot = e * n, int = tot - P;
  $('eLab').textContent = x.od ? 'Equivalent term-loan EMI (for comparison)' : 'Monthly EMI';
  $('eEmi').textContent = inr(e); $('eP').textContent = lakh(P); $('eI').textContent = lakh(int); $('eT').textContent = lakh(tot);
  const pp = Math.round(P / tot * 100); $('ePbar').style.width = pp + '%'; $('eIbar').style.width = (100 - pp) + '%';
  show('eOd', !!x.od);
  if (x.od) { const io = P * r / 1200, drop = P / n; $('eOd').innerHTML = `<b>Flexi OD:</b> interest only, at full utilisation ≈ <b>${inr(io)}</b>/month; at half utilisation ≈ ${inr(io / 2)}. <b>Dropline (DOD):</b> the limit reduces by ${inr(drop)} every month; first-month interest ≈ ${inr(io)}.` }
}
$('hProds').addEventListener('click', e => { const b = e.target.closest('[data-hp]'); if (b) { setProd(b.dataset.hp); $('emiH').scrollIntoView({ behavior: 'smooth', block: 'start' }) } });
$('eProd').onchange = e => setProd(e.target.value);
['eAmt', 'eRoi', 'eTen'].forEach(id => $(id).addEventListener('input', () => { if (id === 'eAmt') $('eAmt').dataset.touched = 1; calcEmi(true) }));
[['eAmtN', 'eAmt'], ['eRoiN', 'eRoi'], ['eTenN', 'eTen']].forEach(([a, b]) => $(a).addEventListener('change', () => { const v = nnum($(a).value); if (v > 0) { $(b).value = v; if (b === 'eAmt') $('eAmt').dataset.touched = 1 } calcEmi(true) }));
$('hNew').onclick = () => { go('cases'); openCase(null) };
$('hElig').onclick = $('eElig').onclick = () => go('elig');
$('hCases').onclick = () => go('cases');
$('hDsa').onclick = () => go('dsa');
$('eCase').onclick = () => { const x = HP.find(p => p.k === hSel); go('cases'); openCase(null, { prod: x.p, amt: +$('eAmt').value }) };

/* ---------- DSA recruitment (sirf Admin + jinhe Admin access de) ---------- */
const DSA_URL = 'https://atharvafinvisor-jpg.github.io/atharva-case-login/dsa.html';
const REF_URL = DSA_URL + '?type=ref';
const REF_RATES = [['Business Loan (BL)', '1.00%'], ['Salaried / Personal Loan (PL)', '0.75%'], ['Home Loan (HL)', '0.25%'], ['Loan Against Property (LAP)', '0.40%'], ['Doctor / CA / Professional Loan', '0.75%']];
let dsaType = 'all';
const isRef = a => a.ptype === 'ref';
const isTc = a => a.ptype === 'tc';
const isCon = a => a.ptype === 'con';
const isCa = a => a.ptype === 'ca';
const isPtr = a => a.ptype === 'ptr';
const isSm = a => a.ptype === 'sm';
const SM_URL = DSA_URL + '?type=sm';
const SM_INC = 'Target: min 1 Sales Unit/month (any product) | Incentive: BL 1% | PL 0.75% | DL 0.75% | HL 0.25% | LAP 0.25% (on disbursed amount)';
const SM_POS = {"d1": [0, 174.2, 165, 20], "m1": [0, 209.2, 165, 20], "y1": [0, 255.0, 165, 18], "name": [0, 109.7, 210.7, 232], "rel": [0, 421.7, 210.7, 121.6], "addr": [0, 125.5, 226.7, 417.8], "pan": [0, 100.2, 242.7, 92], "mob": [0, 238.8, 242.7, 92], "email": [0, 373.2, 242.7, 170.1], "bh": [1, 195.8, 461.9, 347.5], "ac": [1, 109.2, 477.9, 120], "ifsc": [1, 266.8, 477.9, 86], "bn": [1, 390.4, 477.9, 152.8], "d2": [1, 186.1, 722.0, 20], "m2": [1, 221.1, 722.0, 20], "y2": [1, 267.0, 722.0, 18], "sig": [2, 359.3, 277.5, 140], "sname": [2, 346.0, 292.5, 197.3], "d3": [2, 340.7, 308.5, 20], "m3": [2, 375.7, 308.5, 20], "y3": [2, 421.6, 308.5, 18]};
const PTR_URL = DSA_URL + '?type=ptr';
const PTR_SHARE = '50:50 of Balance Revenue (Revenue minus Team Expenses of the Partner and his/her Team)';
const PTR_POS = {"d1": [0, 179.8, 176.5, 18], "m1": [0, 213.7, 176.5, 18], "y1": [0, 260.8, 176.5, 18], "name": [0, 111.2, 221.6, 202], "rel": [0, 393.5, 221.6, 141.5], "addr": [0, 129.2, 237.8, 405.8], "pan": [0, 103.8, 254.0, 92], "mob": [0, 242.4, 254.0, 92], "email": [0, 376.7, 254.0, 158.3], "bh": [1, 200.9, 509.8, 334.1], "ac": [1, 112.8, 526.0, 122], "ifsc": [1, 272.4, 526.0, 87], "bn": [1, 396.9, 526.0, 138.1], "d2": [2, 189.3, 152.7, 18], "m2": [2, 223.2, 152.7, 18], "y2": [2, 270.3, 152.7, 18], "sig": [2, 360, 428.0, 140], "sname": [2, 348, 444.5, 170], "d3": [2, 344.3, 460.5, 18], "m3": [2, 378.3, 460.5, 18], "y3": [2, 425.4, 460.5, 18]};
const CA_URL = DSA_URL + '?type=ca';
const caBasisTxt = b => b === 'amt' ? 'disbursed loan amount' : 'collected revenue (payout received by the Company from the bank/NBFC, excluding GST)';
const caPayTxt = a => Number(a.payout || 0).toFixed(2) + '% of the ' + caBasisTxt(a.payBasis);
const caUrl = () => { const p = Math.round(parseFloat($('aPay').value) * 100) / 100; if (!isFinite(p) || p < 0.5 || p > 93) return ''; return DSA_URL + '?type=ca&pay=' + p.toFixed(2) + '&b=' + $('aBasis').value };
const CA_POS = {"d1": [0, 179.8, 176.5, 18], "m1": [0, 213.7, 176.5, 18], "y1": [0, 260.8, 176.5, 18], "name": [0, 92.7, 221.6, 222], "rel": [0, 395.0, 221.6, 140.0], "firm": [0, 210.5, 237.8, 324.5], "addr": [0, 158.2, 254.0, 376.8], "pan": [0, 103.8, 270.2, 92], "mob": [0, 242.4, 270.2, 92], "email": [0, 376.7, 270.2, 158.3], "pay": [0, 247.9, 509.7, 48], "basis": [0, 79, 525.9, 456], "bh": [0, 200.9, 741.7, 334.1], "ac": [0, 112.8, 757.9, 122], "ifsc": [0, 272.4, 757.9, 87], "bn": [0, 396.9, 757.9, 138.1], "d2": [1, 189.3, 294.5, 18], "m2": [1, 223.2, 294.5, 18], "y2": [1, 270.3, 294.5, 18], "sig": [1, 360, 483.1, 140], "sname": [1, 348, 499.6, 170], "d3": [1, 344.3, 515.6, 18], "m3": [1, 378.3, 515.6, 18], "y3": [1, 425.4, 515.6, 18]};
const CON_POS = {"d1": [0, 183.9, 156, 22], "m1": [0, 215.9, 156, 22], "y1": [0, 261.9, 156, 22], "name": [0, 108.8, 207.6, 210], "rel": [0, 398.8, 207.6, 141.7], "firm": [0, 132.8, 225.6, 407.7], "addr": [0, 124.8, 243.6, 415.7], "pan": [0, 96.8, 261.6, 110], "mob": [0, 250.8, 261.6, 100], "email": [0, 390.8, 261.6, 149.7], "pay": [0, 251.6, 448.0, 60], "basis": [0, 78.8, 463.0, 461.7], "bh": [0, 208.8, 669.6, 331.7], "ac": [0, 116.8, 686.6, 130], "ifsc": [0, 280.8, 686.6, 90], "bn": [0, 404.8, 686.6, 135.7], "d2": [1, 193.3, 178.4, 22], "m2": [1, 225.3, 178.4, 22], "y2": [1, 271.3, 178.4, 22], "sig": [1, 352, 361.2, 140], "sname": [1, 334, 377.2, 160], "d3": [1, 330, 393.2, 22], "m3": [1, 362, 393.2, 22], "y3": [1, 408, 393.2, 22]};
const conBasisTxt = b => b === 'po' ? 'payout received by the Company from the bank/NBFC (excluding GST)' : 'disbursed loan amount';
const conUrl = () => { const p = Math.round(parseFloat($('cPay').value) * 100) / 100; if (!isFinite(p) || p < 0.5 || p > 93) return ''; return DSA_URL + '?type=con&pay=' + p.toFixed(2) + '&b=' + $('cBasis').value };
let dsaMode = 'dsa';
const TC_URL = DSA_URL + '?type=tc';
const tsSal = () => { const v = Math.round(parseFloat($('tsSal').value)); return isFinite(v) && v >= 1000 && v <= 500000 ? v : 0 };
const tsUrl = () => tsSal() ? DSA_URL + '?type=ts&sal=' + tsSal() + ($('tsJoin').value ? '&join=' + $('tsJoin').value : '') + ($('tsAcc').checked ? '&acc=1' + ($('tsBank').checked ? '&bank=1' : '') : '') + ($('tsRole').value.trim() ? '&role=' + encodeURIComponent($('tsRole').value.trim()) : '') : '';
const numIn = n => Number(n || 0).toLocaleString('en-IN');
const TS_POS = {"d1":[0,179.8,176.5,18],"m1":[0,213.7,176.5,18],"y1":[0,260.8,176.5,18],"name":[0,111.2,221.6,202],"rel":[0,393.5,221.6,141.5],"addr":[0,129.2,237.8,405.8],"pan":[0,103.8,254.0,92],"mob":[0,242.4,254.0,92],"email":[0,376.7,254.0,158.3],"d2":[0,335.0,325.3,18],"m2":[0,368.9,325.3,18],"y2":[0,416.1,325.3,18],"sal":[0,380.4,627.6,82],"bh":[1,197.8,664.8,337.2],"ac":[1,112.8,681.0,122],"ifsc":[1,272.4,681.0,87],"bn":[1,396.9,681.0,138.1],"sig":[2,360,708.8,140],"sname":[2,348,725.3,170],"d3":[2,344.3,741.3,18],"m3":[2,378.3,741.3,18],"y3":[2,425.4,741.3,18]};
const LD_POS = {"d1":[0,179.8,176.5,18],"m1":[0,213.7,176.5,18],"y1":[0,260.8,176.5,18],"name":[0,111.2,221.6,202],"rel":[0,393.5,221.6,141.5],"addr":[0,129.2,237.8,405.8],"pan":[0,103.8,254.0,92],"mob":[0,242.4,254.0,92],"email":[0,376.7,254.0,158.3],"role":[0,225.7,312.1,222],"d2":[0,471.6,312.1,18],"m2":[0,505.5,312.1,18],"y2":[0,552.6,312.1,18],"sal":[0,368.8,656.5,82],"bh":[1,197.8,664.8,337.2],"ac":[1,112.8,681.0,122],"ifsc":[1,272.4,681.0,87],"bn":[1,396.9,681.0,138.1],"sig":[2,360,708.8,140],"sname":[2,348,725.3,170],"d3":[2,344.3,741.3,18],"m3":[2,378.3,741.3,18],"y3":[2,425.4,741.3,18]};
const isLdr = a => a.ptype === 'tc' && /leader-agreement/.test(a.agreementFile || '');
const LD_EXTRA = a => { const sl = a.salary || 35000; return [['Designation', a.role || ''], ['Fixed monthly commission', 'Rs ' + numIn(sl) + ' per month'], ['Joining date', a.joinDate ? a.joinDate.split('-').reverse().join('/') : ''], ['Individual target', 'Rs ' + numIn(sl * 100) + ' unsecured disbursal per month'], ['Leader target', 'Individual target + Rs 1 lakh per Rs 1,000 of Team salary (monthly)'], ['Revenue target', '3 x (own commission + Team salary) per month'], ['Incentive', 'Own files: telecaller slab | Team: 1% of Balance Revenue above Leader target'], ['Shortfall / PIP', 'Revenue shortfall carried forward, no incentive till achieved; 2 months missed = PIP'], ['Office hours / leave', '10 AM - 7 PM Mon-Sat | 1 paid leave/month, rest LWP'], ['Attendance', 'Pay as per online attendance; >30 min late = half day']] };
const isTsO = a => a.ptype === 'tc' && /telecaller-salary/.test(a.agreementFile || '');
const TS_EXTRA = a => [['Fixed monthly commission', 'Rs ' + numIn(a.salary || 10000) + ' per month'], ['Joining date', a.joinDate ? a.joinDate.split('-').reverse().join('/') : ''], ['Incentive per file (month)', '1st Rs 1,000 | 2nd Rs 2,000 | 3rd Rs 3,000 | 4th Rs 4,000 | 5th+ Rs 5,000 each'], ['Monthly targets', 'Unsecured disbursal Rs ' + numIn((a.salary || 10000) * 100) + ' | Revenue Rs ' + numIn((a.salary || 10000) * 3) + ' | Min files: M1 1, M2 2'], ['Office hours', '10:00 AM - 7:00 PM, Monday to Saturday'], ['Leave', 'Only 1 paid leave/month; further leave = LWP'], ['Attendance', 'Pay as per online attendance; >30 min late = half day']];
const TC_RATES = [['Business Loan (BL)', '1.00%'], ['Salaried / Personal Loan (PL)', '0.75%'], ['Doctor Loan (DL) / Professional', '0.75%'], ['Home Loan (HL) / LAP', '0.30%']];
const TC_POS = {"d1": [0, 183.9, 156, 22], "m1": [0, 215.9, 156, 22], "y1": [0, 261.9, 156, 22], "name": [0, 108.8, 207.6, 210], "rel": [0, 398.8, 207.6, 141.7], "addr": [0, 124.8, 225.6, 415.7], "pan": [0, 96.8, 243.6, 110], "mob": [0, 250.8, 243.6, 100], "email": [0, 390.8, 243.6, 149.7], "bh": [1, 208.8, 178.4, 331.7], "ac": [1, 116.8, 195.4, 130], "ifsc": [1, 280.8, 195.4, 90], "bn": [1, 404.8, 195.4, 135.7], "d2": [1, 193.3, 383.6, 22], "m2": [1, 225.3, 383.6, 22], "y2": [1, 271.3, 383.6, 22], "sig": [1, 352, 566.4, 140], "sname": [1, 334, 582.4, 160], "d3": [1, 330, 598.4, 22], "m3": [1, 362, 598.4, 22], "y3": [1, 408, 598.4, 22]};
const DSA_ST = ['New', 'In review', 'Approved', 'Rejected'];
const dsaOk = () => !!me && me.active && (me.role === 'admin' || dsaAcl.includes(me.uid));
const fmtD = t => t ? new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
function dsaGate() {
  if (!me) return; const ok = dsaOk(); show('navDsa', ok); show('navTc', ok); show('navCon', ok); show('navCa', ok);
  if (ok && !dsaOn) { dsaOn = true; unsub.push(F.onSnapshot(F.collection(db, 'dsaApps'), s => { dsaApps = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); renderDsa() }, e => { $('dList').innerHTML = `<div class="empty">${esc(authErr(e))}</div>` })) }
  if (!ok && (view === 'dsa' || view === 'tc' || view === 'con' || view === 'ca')) go('home');
  show('hDsa', ok);
  if (view === 'dsa' || view === 'tc' || view === 'con' || view === 'ca') renderDsa();
}
function renderDsa() {
  if (!dsaOk()) return;
  $('dLinkWa').href = 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor DSA partner registration: submit your details, documents (PAN, Aadhaar, bank statement, photo, GST) and sign the agreement here 👉 ' + DSA_URL);
  $('rLinkWa').href = 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor referral partner (freelancer) registration: submit your details, documents (PAN, Aadhaar, cancelled cheque, photo) and sign the commission agreement here 👉 ' + REF_URL);
  document.querySelectorAll('#dType [data-dt]').forEach(b => { const on = b.dataset.dt === dsaType; b.setAttribute('aria-pressed', on); b.className = on ? 'sm' : 'ghost sm' });
  const TCm = dsaMode === 'tc', CNm = dsaMode === 'con', CAm = dsaMode === 'ca', DSm = !TCm && !CNm && !CAm, dt = dsaType;
  show('dCardCa', CAm || (DSm && (dt === 'all' || dt === 'ca')));
  show('dCardPtr', DSm && (dt === 'all' || dt === 'ptr'));
  show('dCardSm', DSm && (dt === 'all' || dt === 'sm'));
  $('sLinkWa').href = 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor Sales Manager registration: monthly target of minimum 1 disbursed case in any product, with incentive BL 1%, PL 0.75%, DL 0.75%, HL 0.25%, LAP 0.25% of the disbursed amount. Submit your details and documents and sign the Sales Manager Agreement here 👉 ' + SM_URL);
  $('pLinkWa').href = 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor Partner registration: every month your and your team\'s expenses are deducted from the revenue, and the balance revenue is shared 50:50 with you. Submit your details and documents and sign the Partner Agreement here 👉 ' + PTR_URL);
  caPrev();
  show('dCardTc', TCm || (DSm && (dt === 'all' || dt === 'tc'))); show('dCardTs', TCm || (DSm && (dt === 'all' || dt === 'tc'))); show('dCardCon', CNm || (DSm && (dt === 'all' || dt === 'con'))); show('dCardDsa', DSm && (dt === 'all' || dt === 'dsa')); show('dCardRef', DSm && (dt === 'all' || dt === 'ref')); show('dType', DSm); conPrev();
  tsPrev();
  $('tLinkWa').href = 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor telecaller registration (commission based): submit your details, documents (PAN, Aadhaar, cancelled cheque, photo) and sign the agreement here 👉 ' + TC_URL);
  const base = TCm ? dsaApps.filter(isTc) : CNm ? dsaApps.filter(isCon) : CAm ? dsaApps.filter(isCa) : dsaApps.filter(a => dt === 'all' || (dt === 'tc' ? isTc(a) : dt === 'con' ? isCon(a) : dt === 'ca' ? isCa(a) : dt === 'ptr' ? isPtr(a) : dt === 'sm' ? isSm(a) : dt === 'ref' ? isRef(a) : !isRef(a) && !isTc(a) && !isCon(a) && !isCa(a) && !isPtr(a) && !isSm(a)));
  const c = k => base.filter(a => (a.status || 'New') === k).length;
  $('dStats').innerHTML = [['Total', base.length], ['New', c('New')], ['In review', c('In review')], ['Approved', c('Approved')], ['Rejected', c('Rejected')]].map(([k, n]) => `<div class="stat"><b>${n}</b><span>${k}</span></div>`).join('');
  const q = dsaQ.toLowerCase(), l = base.filter(a => !q || [a.name, a.mobile, a.city, a.pan, a.firm].join(' ').toLowerCase().includes(q));
  $('dList').innerHTML = l.length ? l.map(a => `<button class="row" data-dsa="${esc(a.id)}"><b>${esc(a.name)}</b> <span class="note" style="font-size:12px;font-weight:700;color:${isRef(a) ? '#1d5fa8' : '#9a7a12'}">${isSm(a) ? 'SALES MANAGER' : isPtr(a) ? 'PARTNER 50:50' : isCa(a) ? 'CA PARTNER ' + esc(Number(a.payout || 0).toFixed(2)) + '%' : isCon(a) ? 'CONNECTOR ' + esc(Number(a.payout || 0).toFixed(2)) + '%' : isTc(a) ? 'TELECALLER' : isRef(a) ? 'REFERRAL' : 'DSA'}</span><span class="r"><span class="st ${esc((a.status || 'New').split(' ')[0])}">${esc(a.status || 'New')}</span></span><span class="s">${esc(a.mobile)} · ${esc(a.city)}${a.firm ? ' · ' + esc(a.firm) : ''} · ${esc(fmtD(a.createdAt))}${a.agreed ? ' · ✍️ Agreement signed' : ''}</span></button>`).join('') : '<div class="empty">No DSA applications yet. Send the link above to a new DSA.</div>';
  const isA = me.role === 'admin'; show('dAccess', isA);
  if (isA) { const ppl = users.filter(u => u.uid !== me.uid && u.active && u.role !== 'pending' && u.role !== 'admin'); $('dAccList').innerHTML = ppl.length ? ppl.map(u => `<label class="row" style="display:flex;gap:10px;align-items:center;margin:0 0 6px;font-weight:600;color:var(--ink)"><input type="checkbox" data-acc="${esc(u.uid)}" ${dsaAcl.includes(u.uid) ? 'checked' : ''} style="width:22px;min-height:22px;height:22px"> ${esc(u.name)} <span class="st">${esc(ROLE[u.role] || u.role)}</span></label>`).join('') : '<p class="note">No other team members.</p>';
    const PT = { sm: 'Sales Manager', ptr: 'Partner', ref: 'Referral', ca: 'CA Partner', con: 'Connector', tc: 'Telecaller', dsa: 'DSA' };
    const pp = users.filter(u => u.partnerType && u.uid !== me.uid).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    $('pAccList').innerHTML = pp.length ? pp.map(u => `<label class="row" style="display:flex;gap:10px;align-items:center;margin:0 0 6px;font-weight:600;color:var(--ink)"><input type="checkbox" data-pacc="${esc(u.uid)}" ${appAcl.includes(u.uid) ? 'checked' : ''} style="width:22px;min-height:22px;height:22px"> ${esc(u.name)} <span class="st">${esc(PT[u.partnerType] || 'Partner')}</span> <span class="note" style="font-weight:400">${esc(u.email || '')}</span></label>`).join('') : '<p class="note">No partner logins yet. A login is created automatically when someone completes a partner registration.</p>' }
}
$('dType').addEventListener('click', e => { const b = e.target.closest('[data-dt]'); if (b) { dsaType = b.dataset.dt; renderDsa() } });
function tsPrev() { const u = tsUrl(); $('tsPrev').textContent = u ? 'Candidate will see: fixed commission Rs ' + numIn(tsSal()) + ' per month + incentive slab; targets Rs ' + numIn(tsSal() * 100) + ' unsecured disbursal + Rs ' + numIn(tsSal() * 3) + ' revenue per month' + ($('tsJoin').value ? ', joining ' + $('tsJoin').value.split('-').reverse().join('/') : '') + ($('tsAcc').checked ? ($('tsBank').checked ? ' · accept-only link + bank details and cancelled cheque/bank statement' : ' · accept-only link (no documents)') : '') + '.' : 'Enter a salary between Rs 1,000 and Rs 5,00,000.'; $('tsLinkWa').href = u ? 'https://wa.me/?text=' + encodeURIComponent(($('tsAcc').checked ? 'Atharva Finvisor office telecaller agreement (fixed commission Rs ' + numIn(tsSal()) + ' per month + incentive per disbursed file; monthly target Rs ' + numIn(tsSal() * 100) + ' unsecured disbursal and Rs ' + numIn(tsSal() * 3) + ' revenue): please read, select your joining date' + ($('tsBank').checked ? ', fill your bank details with a cancelled cheque or bank statement' : '') + ' and sign here 👉 ' : 'Atharva Finvisor office telecaller registration (fixed commission Rs ' + numIn(tsSal()) + ' per month + incentive per disbursed file): submit your details, documents (PAN, Aadhaar, cancelled cheque, photo) and sign the agreement here 👉 ') + u) : '#' }
function conPrev() { const u = conUrl(); $('cPrev').textContent = u ? 'Connector will see: ' + Number($('cPay').value).toFixed(2) + '% of the ' + conBasisTxt($('cBasis').value) + '.' : 'Enter a payout between 0.50% and 93%.'; $('cLinkWa').href = u ? 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor referral connector registration: submit your details, documents and sign the agreement (payout ' + Number($('cPay').value).toFixed(2) + '% of the ' + conBasisTxt($('cBasis').value) + ') here 👉 ' + u) : '#' }
$('tsSal').oninput = tsPrev; $('tsJoin').onchange = tsPrev; $('tsAcc').onchange = tsPrev; $('tsBank').onchange = tsPrev; $('tsRole').oninput = tsPrev; $('cPay').oninput = conPrev; $('cBasis').onchange = conPrev;
$('cLinkCopy').onclick = async () => { const u = conUrl(); if (!u) { $('cLinkMsg').className = 'msg err'; $('cLinkMsg').textContent = 'Payout must be between 0.50% and 93%.'; return } try { await navigator.clipboard.writeText(u); $('cLinkMsg').className = 'msg ok'; $('cLinkMsg').textContent = 'Link copied: ' + u } catch (e) { $('cLinkMsg').className = 'msg'; $('cLinkMsg').textContent = u } };
function caPrev() { const u = caUrl(), t = Number($('aPay').value).toFixed(2) + '% of the ' + caBasisTxt($('aBasis').value); $('aPrev').textContent = u ? 'CA will see: ' + t + '.' : 'Enter the payout % for this CA (0.50% – 93%), then copy or share the link.'; $('aLinkWa').href = u ? 'https://wa.me/?text=' + encodeURIComponent('Atharva Finvisor CA partner registration: share your clients\' loan documents, our team does all the processing, and you get a payout of ' + t + ' on every disbursed case. Submit your details, documents and sign the agreement here 👉 ' + u) : '#' }
$('aPay').oninput = caPrev; $('aBasis').onchange = caPrev;
$('sLinkCopy').onclick = async () => { try { await navigator.clipboard.writeText(SM_URL); $('sLinkMsg').className = 'msg ok'; $('sLinkMsg').textContent = 'Link copied: ' + SM_URL } catch (e) { $('sLinkMsg').className = 'msg'; $('sLinkMsg').textContent = SM_URL } };
$('pLinkCopy').onclick = async () => { try { await navigator.clipboard.writeText(PTR_URL); $('pLinkMsg').className = 'msg ok'; $('pLinkMsg').textContent = 'Link copied: ' + PTR_URL } catch (e) { $('pLinkMsg').className = 'msg'; $('pLinkMsg').textContent = PTR_URL } };
$('aLinkCopy').onclick = async () => { const u = caUrl(); if (!u) { $('aLinkMsg').className = 'msg err'; $('aLinkMsg').textContent = 'Payout must be between 0.50% and 93%.'; return } try { await navigator.clipboard.writeText(u); $('aLinkMsg').className = 'msg ok'; $('aLinkMsg').textContent = 'Link copied: ' + u } catch (e) { $('aLinkMsg').className = 'msg'; $('aLinkMsg').textContent = u } };
$('tLinkCopy').onclick = async () => { try { await navigator.clipboard.writeText(TC_URL); $('tLinkMsg').className = 'msg ok'; $('tLinkMsg').textContent = 'Link copied: ' + TC_URL } catch (e) { $('tLinkMsg').className = 'msg'; $('tLinkMsg').textContent = TC_URL } };
$('tsLinkCopy').onclick = async () => { const u = tsUrl(); if (!u) { $('tsLinkMsg').className = 'msg err'; $('tsLinkMsg').textContent = 'Enter a salary between Rs 1,000 and Rs 5,00,000.'; return } try { await navigator.clipboard.writeText(u); $('tsLinkMsg').className = 'msg ok'; $('tsLinkMsg').textContent = 'Link copied: ' + u } catch (e) { $('tsLinkMsg').className = 'msg'; $('tsLinkMsg').textContent = u } };
$('rLinkCopy').onclick = async () => { try { await navigator.clipboard.writeText(REF_URL); $('rLinkMsg').className = 'msg ok'; $('rLinkMsg').textContent = 'Link copied: ' + REF_URL } catch (e) { $('rLinkMsg').className = 'msg'; $('rLinkMsg').textContent = REF_URL } };
const PREV_PDF = { sm: 'sales-manager-agreement.pdf', ptr: 'partner-agreement.pdf', dsa: 'dsa-agreement.pdf', tc: 'telecaller-agreement.pdf', ts: 'telecaller-salary-agreement.pdf', ref: 'freelancer-agreement-v2.pdf', con: 'connector-agreement.pdf', ca: 'ca-agreement.pdf' };
const PREV_MSG = { sm: 'sLinkMsg', ptr: 'pLinkMsg', dsa: 'dLinkMsg', tc: 'tLinkMsg', ts: 'tsLinkMsg', ref: 'rLinkMsg', con: 'cLinkMsg', ca: 'aLinkMsg' };
$('v-dsa').addEventListener('click', async e => {
  const b = e.target.closest('[data-prev]'); if (!b) return;
  const k = b.dataset.prev, f = PREV_PDF[k], m = $(PREV_MSG[k]);
  if (k === 'ts') { if (!tsSal()) { m.className = 'msg err'; m.textContent = 'Enter a salary to preview the agreement.'; return } const t0 = b.textContent; b.textContent = 'Preparing…'; try { const P = await loadPdfLib(); const r = await fetch(f); if (!r.ok) throw new Error('Agreement PDF not found'); const pdf = await P.PDFDocument.load(await r.arrayBuffer()), fB = await pdf.embedFont(P.StandardFonts.HelveticaBold); const pg = pdf.getPages(), H = pg[0].getHeight(), q = TS_POS.sal; pg[q[0]].drawText(numIn(tsSal()), { x: q[1], y: H - q[2], size: 10.5, font: fB, color: P.rgb(0.05, 0.15, 0.45) }); const blob = new Blob([await pdf.save()], { type: 'application/pdf' }); if (!window.open(URL.createObjectURL(blob), '_blank')) saveBlob(blob, 'Office_Telecaller_Agreement_Preview.pdf'); m.textContent = '' } catch (err) { m.className = 'msg err'; m.textContent = 'Preview failed: ' + err.message } b.textContent = t0; return }
  if (k !== 'con' && k !== 'ca') { if (!window.open(f, '_blank')) location.href = f; return }
  const pay = Math.round(parseFloat($(k === 'ca' ? 'aPay' : 'cPay').value) * 100) / 100, basis = $(k === 'ca' ? 'aBasis' : 'cBasis').value;
  if (!isFinite(pay) || pay < 0.5 || pay > 93) { m.className = 'msg err'; m.textContent = 'Enter a payout between 0.50% and 93% to preview the agreement.'; return }
  const t0 = b.textContent; b.textContent = 'Preparing…';
  try {
    const P = await loadPdfLib(); const r = await fetch(f); if (!r.ok) throw new Error('Agreement PDF not found');
    const pdf = await P.PDFDocument.load(await r.arrayBuffer()), fB = await pdf.embedFont(P.StandardFonts.HelveticaBold);
    const pg = pdf.getPages(), H = pg[0].getHeight(), ink = P.rgb(0.05, 0.15, 0.45), POS = k === 'ca' ? CA_POS : CON_POS;
    const put = (key, t, size) => { const q = POS[key]; if (!q) return; let sz = size; while (sz > 6 && fB.widthOfTextAtSize(t, sz) > q[3]) sz -= 0.25; pg[q[0]].drawText(t, { x: q[1], y: H - q[2], size: sz, font: fB, color: ink }) };
    put('pay', pay.toFixed(2), 10.5); put('basis', (k === 'ca' ? caBasisTxt : conBasisTxt)(basis), 10);
    const blob = new Blob([await pdf.save()], { type: 'application/pdf' });
    if (!window.open(URL.createObjectURL(blob), '_blank')) saveBlob(blob, (k === 'ca' ? 'CA_Partner' : 'Connector') + '_Agreement_Preview.pdf');
    b.textContent = t0; m.textContent = '';
  } catch (err) { b.textContent = t0; m.className = 'msg err'; m.textContent = err.message || String(err) }
});
$('dQ').oninput = e => { dsaQ = e.target.value; renderDsa() };
$('dLinkCopy').onclick = async () => { try { await navigator.clipboard.writeText(DSA_URL); $('dLinkMsg').className = 'msg ok'; $('dLinkMsg').textContent = 'Link copied: ' + DSA_URL } catch (e) { $('dLinkMsg').className = 'msg'; $('dLinkMsg').textContent = DSA_URL } };
$('pAccList').addEventListener('change', async e => { const id = e.target.dataset.pacc; if (!id) return; const uids = new Set(appAcl); e.target.checked ? uids.add(id) : uids.delete(id); try { await F.setDoc(F.doc(db, 'appAcl', 'main'), { uids: [...uids], by: me.uid, at: Date.now() }); $('pAccMsg').className = 'msg ok'; $('pAccMsg').textContent = 'Access updated.' } catch (err) { e.target.checked = !e.target.checked; $('pAccMsg').className = 'msg err'; $('pAccMsg').textContent = authErr(err) } });
$('dAccList').addEventListener('change', async e => { const id = e.target.dataset.acc; if (!id) return; const uids = new Set(dsaAcl); e.target.checked ? uids.add(id) : uids.delete(id); try { await F.setDoc(F.doc(db, 'dsaAcl', 'main'), { uids: [...uids], by: me.uid, at: Date.now() }); $('dAccMsg').className = 'msg ok'; $('dAccMsg').textContent = 'Access updated.' } catch (err) { e.target.checked = !e.target.checked; $('dAccMsg').className = 'msg err'; $('dAccMsg').textContent = authErr(err) } });
$('dList').addEventListener('click', e => { const b = e.target.closest('[data-dsa]'); if (b) openDsa(b.dataset.dsa) });
$('dClose').onclick = () => show('dSheet', false);
let dsaCur = null;
const WELCOME_FROM = Date.UTC(2026, 11, 16, 14, 53);
const ptLabel = a => isSm(a) ? 'Sales Manager' : isPtr(a) ? 'Partner' : isCa(a) ? 'CA Partner' : isCon(a) ? 'Referral Connector' : isLdr(a) ? (a.role || 'Leader') : isTsO(a) ? 'Office Telecaller' : isTc(a) ? 'Telecaller' : isRef(a) ? 'Referral Partner (Freelancer)' : 'DSA Partner';
const waWelcome = a => { const m = String(a.mobile || '').replace(/\D/g, '').slice(-10); const t = 'Namaste ' + (a.name || '') + ' 🙏\n\nWelcome to Atharva Finvisor! We have received your ' + ptLabel(a) + ' registration and signed agreement (Ref ' + a.id.slice(0, 10) + ').\n\nOur team will verify your details and documents and call you soon.\n\nHelp: 88177 25717 / 97023 67000\n– Team Atharva Finvisor'; return 'https://wa.me/91' + m + '?text=' + encodeURIComponent(t) };
const welcomeTxt = a => a.welcomeMail === 'sent' ? '✅ Sent to ' + (a.email || '') + ' · ' + fmtD(a.welcomeMailAt) : a.welcomeMail === 'no email' ? '— No email given in the form' : Number(a.createdAt || 0) < WELCOME_FROM ? 'Not sent (registered before automatic welcome started)' : '⏳ Sending (goes out within 5 minutes)';
function openDsa(id) {
  const a = dsaApps.find(x => x.id === id); if (!a) return; dsaCur = a;
  const row = (k, v) => v ? `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>` : '';
  $('dTitle').textContent = a.name;
  $('dBody').innerHTML = `
    <p><span class="st ${esc((a.status || 'New').split(' ')[0])}">${esc(a.status || 'New')}</span> <span class="note">· Received: ${esc(fmtD(a.createdAt))} · Ref ${esc(a.id.slice(0, 10))}</span></p>
    <h3 style="margin-top:12px">Welcome</h3><p class="note" style="margin:4px 0">Email: ${esc(welcomeTxt(a))}${a.welcomeWa === 'sent' ? ' · WhatsApp: ✅ sent automatically' : ''}</p><p style="margin:6px 0"><a class="ghost" href="${esc(waWelcome(a))}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:10px;color:var(--ink);text-decoration:none;font-weight:700;font-size:14px">Send WhatsApp welcome</a></p>
    <h3 style="margin-top:12px">Details</h3><dl class="dl">${row('Type', isSm(a) ? 'Sales Manager - ' + SM_INC : isPtr(a) ? 'Partner - ' + PTR_SHARE + '; targets, backlog and team liability apply' : isCa(a) ? 'CA partner - payout ' + caPayTxt(a) + '; CA shares documents, processing by Atharva Finvisor team' : isCon(a) ? 'Referral connector - payout ' + Number(a.payout || 0).toFixed(2) + '% of the ' + conBasisTxt(a.payBasis) : isLdr(a) ? (a.role || 'Leader') + ' - fixed commission Rs ' + numIn(a.salary || 35000) + '/month' + (a.joinDate ? ', joining ' + a.joinDate.split('-').reverse().join('/') : '') + '; individual target Rs ' + numIn((a.salary || 35000) * 100) + ' + Rs 1 lakh per Rs 1,000 Team salary; revenue 3 x (own + Team salary); own files telecaller slab, Team 1% of Balance Revenue above target; carry-forward + PIP; 1 paid leave/month' : isTsO(a) ? 'Office telecaller - fixed commission Rs ' + numIn(a.salary || 10000) + '/month' + (a.joinDate ? ', joining ' + a.joinDate.split('-').reverse().join('/') : '') + ' + incentive 1st file Rs 1,000, 2nd Rs 2,000, 3rd Rs 3,000, 4th Rs 4,000, 5th+ Rs 5,000; targets: unsecured disbursal Rs ' + numIn((a.salary || 10000) * 100) + '/month, revenue Rs ' + numIn((a.salary || 10000) * 3) + '/month, min files M1 1, M2 2; 10 AM - 7 PM Mon-Sat; 1 paid leave/month, rest LWP' : isTc(a) ? 'Telecaller (commission) - BL 1%, PL 0.75%, DL 0.75%, HL/LAP 0.30%, min 3 hours/day' : isRef(a) ? 'Referral partner (Freelancer) - BL ' + (/v2/.test(a.agreementFile || '') ? '1%' : '0.75%') + ', PL 0.75%, HL 0.25%, LAP 0.40%, Doctor/CA 0.75%' : 'DSA')}${row('Name', a.name)}${row('S/o, D/o, W/o', a.relName)}${row('Mobile', a.mobile)}${row('Email', a.email)}${row('Firm', a.firm)}${row('City', a.city)}${row('PIN', a.pin)}${row('Address', a.address)}${row('PAN', a.pan)}${row('Aadhaar', a.aadhaar)}${row('GSTIN', a.gstin)}</dl>
    <h3>Bank</h3><dl class="dl">${row('Account holder', a.bank && a.bank.holder)}${row('Account no.', a.bank && a.bank.acno)}${row('IFSC', a.bank && a.bank.ifsc)}${row('Bank', a.bank && a.bank.name)}</dl>
    <h3>Documents</h3><div id="dFiles">${(a.files || []).map(f => `<div class="row" style="display:flex;justify-content:space-between;align-items:center"><span><b style="font-size:14px">${esc(f.kind)}</b> <span class="note">${esc(f.name)}</span></span><span style="display:flex;gap:6px"><button class="ghost sm" data-file="${esc(f.key)}">View</button><button class="ghost sm" data-dl="${esc(f.key)}">Download</button></span></div>`).join('') || '<p class="note">No documents.</p>'}${(a.files || []).length ? '<button class="ghost sm" data-dlall="1" style="margin-top:8px">Download all documents (folder)</button><p class="note" style="margin-top:4px">On laptop (Chrome / Edge): pick a main folder once, e.g. "DSA Documents". A folder per DSA is created inside it. On mobile you get a ZIP.</p>' : ''}</div>
    <h3 style="margin-top:12px">Agreement</h3>
    <p class="note" style="margin:4px 0">${a.agreed ? '✅ Accepted' : '❌ Not accepted'} · Signed name: <b>${esc(a.signName || '')}</b> · ${esc(fmtD(a.agreedAt))} · <a href="${esc(a.agreementFile || 'dsa-agreement.pdf')}" target="_blank" rel="noopener">Blank agreement</a></p>
    ${a.agreed ? '<p style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="ghost sm" data-sagr="view">View signed agreement</button><button class="ghost sm" data-sagr="dl">Download signed agreement</button></p>' : ''}
    ${a.proof ? `<h3 style="margin-top:12px">Signature proof</h3><dl class="dl">${row('IP address', a.proof.ip)}${row('IP location', a.proof.ipCity)}${row('Internet provider', a.proof.ipOrg)}${a.proof.lat != null ? `<dt>GPS location</dt><dd><a href="https://maps.google.com/?q=${a.proof.lat},${a.proof.lng}" target="_blank" rel="noopener">${esc(a.proof.lat + ', ' + a.proof.lng)}</a> (±${esc(a.proof.acc)} m)</dd>` : row('GPS location', 'Not allowed')}${row('Server time', a.serverAt && a.serverAt.toDate ? fmtD(a.serverAt.toDate().getTime()) : '')}${row('Device / browser', a.ua)}${row('Platform', a.proof.platform)}${row('Time zone', a.proof.tz)}${row('Agreement fingerprint (SHA-256)', a.proof.agrHash)}</dl>` : ''}
    ${a.sign ? `<img src="${esc(a.sign)}" alt="Signature of ${esc(a.signName || a.name)}" style="max-width:100%;width:340px;border:1px solid var(--line);border-radius:10px;background:#fff">` : ''}
    <h3 style="margin-top:16px">Status</h3>
    <div class="g2"><div><label for="dSt">Status</label><select id="dSt">${opt(DSA_ST, a.status || 'New')}</select></div><div><label for="dCode">DSA code (on approval)</label><input id="dCode" value="${esc(a.code || '')}"></div></div>
    <label for="dRem">Remarks</label><textarea id="dRem" rows="2">${esc(a.remark || '')}</textarea>
    <div class="bar"><button id="dSave" style="flex:1">Save</button>${me.role === 'admin' ? '<button class="ghost" id="dDel">Delete</button>' : ''}</div>
    <p class="msg" id="dMsg" aria-live="polite"></p>
    ${a.reviewedAt ? `<p class="note">Last update: ${esc(a.reviewedByName || '')} · ${esc(fmtD(a.reviewedAt))}</p>` : ''}`;
  show('dSheet', true); $('dSheet').scrollTop = 0;
}


// ---- Signed agreement: fill DSA details + signature into the agreement PDF ----
let _pdfLib = null;
const loadPdfLib = () => _pdfLib || (_pdfLib = new Promise((res, rej) => { if (window.PDFLib) return res(window.PDFLib); const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'; sc.onload = () => res(window.PDFLib); sc.onerror = () => { _pdfLib = null; rej(new Error('Could not load PDF tool. Check internet.')) }; document.head.appendChild(sc) }));
async function signedAgreement(a) {
  if (isRef(a)) return signedRefAgreement(a);
  if (isLdr(a)) return signedTcAgreement(a, LD_POS, 'leader-agreement.pdf', 'LEADER FIXED COMMISSION CUM INCENTIVE AGREEMENT', LD_EXTRA(a), 'leader');
  if (isTsO(a)) return signedTcAgreement(a, TS_POS, 'telecaller-salary-agreement.pdf', 'TELECALLER FIXED COMMISSION CUM INCENTIVE AGREEMENT', TS_EXTRA(a), 'telecaller');
  if (isTc(a)) return signedTcAgreement(a);
  if (isSm(a)) return signedTcAgreement(a, SM_POS, 'sales-manager-agreement.pdf', 'SALES MANAGER AGREEMENT', [['Monthly target', 'Minimum 1 Sales Unit (disbursed case) in any product'], ['Incentive', 'BL 1% | PL 0.75% | DL 0.75% | HL 0.25% | LAP 0.25% (on disbursed amount)']], 'sales manager');
  if (isPtr(a)) return signedTcAgreement(a, PTR_POS, 'partner-agreement.pdf', 'PARTNER AGREEMENT', [['Revenue sharing', PTR_SHARE]], 'partner');
  if (isCa(a)) return signedTcAgreement(a, CA_POS, 'ca-agreement.pdf', 'CA PARTNER AGREEMENT', [['Payout', caPayTxt(a)], ['Processing', 'Documents shared by CA; processed by Atharva Finvisor team']], 'ca');
  if (isCon(a)) return signedTcAgreement(a, CON_POS, 'connector-agreement.pdf', 'REFERRAL CONNECTOR AGREEMENT', [['Payout', Number(a.payout || 0).toFixed(2) + '% of the ' + conBasisTxt(a.payBasis)]], 'connector');
  const P = await loadPdfLib(); const r = await fetch(a.agreementFile || 'dsa-agreement.pdf'); if (!r.ok) throw new Error('Agreement PDF not found');
  const pdf = await P.PDFDocument.load(await r.arrayBuffer()); const fR = await pdf.embedFont(P.StandardFonts.Helvetica), fB = await pdf.embedFont(P.StandardFonts.HelveticaBold);
  const pg = pdf.getPages(), H = pg[0].getHeight(), ink = P.rgb(0.05, 0.15, 0.45), A = v => String(v == null ? '' : v).replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  const put = (p, t, x, yTop, size = 9.5, maxW = 0, bold) => { t = A(t); if (!t) return; const f = bold ? fB : fR; let sz = size; if (maxW) { while (sz > 6 && f.widthOfTextAtSize(t, sz) > maxW) sz -= 0.25; while (f.widthOfTextAtSize(t, sz) > maxW && t.length > 3) t = t.slice(0, -2) } p.drawText(t, { x, y: H - yTop, size: sz, font: f, color: ink }) };
  const d = new Date(a.agreedAt || Date.now()), dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), yy = String(d.getFullYear()).slice(2), full = dd + '/' + mm + '/' + d.getFullYear();
  const p1 = pg[0]; put(p1, dd, 323, 172.5, 10, 0, 1); put(p1, mm, 355, 172.5, 10, 0, 1); put(p1, yy, 393, 172.5, 10, 0, 1);
  const bk = a.bank || {}, X = 238, W = 312;
  put(p1, (a.firm ? a.firm + ' (' + a.name + ')' : a.name), X, 269, 9.5, W, 1);
  { const ad = A([a.address, a.city, a.pin].filter(Boolean).join(', ')); if (fR.widthOfTextAtSize(ad, 9) <= W) put(p1, ad, X, 290, 9, W); else { const ws = ad.split(' '); let l1 = ''; while (ws.length && fR.widthOfTextAtSize((l1 + ' ' + ws[0]).trim(), 8) <= W) l1 = (l1 + ' ' + ws.shift()).trim(); put(p1, l1, X, 286, 8, W); put(p1, ws.join(' '), X, 295, 8, W) } }
  put(p1, (a.pan || '') + (a.aadhaar ? '   |   Aadhaar: XXXX XXXX ' + String(a.aadhaar).replace(/\D/g, '').slice(-4) : ''), X, 310, 9.5, W);
  put(p1, a.gstin || 'Not applicable', X, 331, 9.5, W);
  put(p1, [a.mobile, a.email].filter(Boolean).join(' / '), X, 351, 9.5, W);
  put(p1, [bk.name, bk.acno, bk.ifsc].filter(Boolean).join(', '), X, 372, 9.5, W);
  const p3 = pg[2]; put(p3, a.signName || a.name, 337, 366, 10, 210, 1); put(p3, 'DSA / Channel Partner' + (a.code ? ' (' + a.code + ')' : ''), 363, 386, 9.5, 190); put(p3, full, 332, 426, 10, 0, 1);
  let sig = null; if (a.sign) { try { const b = new Uint8Array(await (await fetch(a.sign)).arrayBuffer()); sig = /^data:image\/png/.test(a.sign) ? await pdf.embedPng(b) : await pdf.embedJpg(b) } catch (e) { } }
  if (sig) { const w = 150, h = Math.min(44, w * sig.height / sig.width); p3.drawImage(sig, { x: 388, y: H - 409 - h / 2 + 4, width: w, height: h }) }
  put(p3, 'e-Signed online - see Electronic Signature Record (last page)', 304, 440, 7, 250);
  const p4 = pdf.addPage([pg[0].getWidth(), H]); let y = 70; const line = (k, v) => { put(p4, k, 60, y, 9.5, 150, 1); put(p4, v, 215, y, 9.5, 330); y += 18 };
  put(p4, 'ATHARVA FINVISOR', 60, 50, 14, 0, 1); put(p4, 'ELECTRONIC SIGNATURE RECORD - DSA AGREEMENT', 60, y, 12, 0, 1); y += 28;
  const pr = a.proof || {}, sv = a.serverAt && a.serverAt.toDate ? fmtD(a.serverAt.toDate().getTime()) : '';
  [['DSA name', a.name], ['Firm', a.firm], ['Mobile', a.mobile], ['Email', a.email], ['PAN', a.pan], ['City / PIN', [a.city, a.pin].filter(Boolean).join(' ')], ['Signed name (typed)', a.signName], ['Agreement accepted', a.agreed ? 'Yes - checkbox ticked and signed' : 'No'], ['Signed at (device time)', a.agreedAt ? fmtD(a.agreedAt) : ''], ['Server time (Google)', sv], ['IP address', pr.ip], ['IP location', pr.ipCity], ['Internet provider', pr.ipOrg], ['GPS location', pr.lat != null ? pr.lat + ', ' + pr.lng + ' (+/- ' + pr.acc + ' m)' : 'Not allowed by signer'], ['Device / browser', a.ua], ['Platform / time zone', [pr.platform, pr.tz].filter(Boolean).join(' / ')], ['Agreement SHA-256', pr.agrHash], ['Application ID', a.id]].forEach(([k, v]) => line(k, v));
  y += 10; put(p4, 'Signature:', 60, y + 10, 9.5, 0, 1); if (sig) { const w = 170, h = Math.min(70, w * sig.height / sig.width); p4.drawImage(sig, { x: 215, y: H - y - h, width: w, height: h }); y += h + 20 } else y += 30;
  put(p4, 'This agreement was accepted and signed electronically through the Atharva Finvisor DSA registration form.', 60, y, 8.5, 480); y += 13;
  put(p4, 'The SHA-256 fingerprint above identifies the exact agreement text shown to the signer. PDF generated: ' + fmtD(Date.now()), 60, y, 8.5, 480);
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}

async function signedRefAgreement(a) {
  const P = await loadPdfLib(); const r = await fetch(a.agreementFile || 'freelancer-agreement.pdf'); if (!r.ok) throw new Error('Agreement PDF not found');
  const pdf = await P.PDFDocument.load(await r.arrayBuffer()); const fR = await pdf.embedFont(P.StandardFonts.Helvetica), fB = await pdf.embedFont(P.StandardFonts.HelveticaBold);
  const pg = pdf.getPages(), H = pg[0].getHeight(), ink = P.rgb(0.05, 0.15, 0.45), A = v => String(v == null ? '' : v).replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  const put = (p, t, x, yb, size = 9.5, maxW = 0, bold, col) => { t = A(t); if (!t) return; const f = bold ? fB : fR; let sz = size; if (maxW) { while (sz > 6 && f.widthOfTextAtSize(t, sz) > maxW) sz -= 0.25; while (f.widthOfTextAtSize(t, sz) > maxW && t.length > 3) t = t.slice(0, -2) } p.drawText(t, { x, y: H - yb, size: sz, font: f, color: col || ink }) };
  const wipe = (p, x, yTop, w, h) => p.drawRectangle({ x, y: H - yTop - h, width: w, height: h, color: P.rgb(1, 1, 1) });
  const d = new Date(a.agreedAt || Date.now()), dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), yy = String(d.getFullYear()).slice(2), full = dd + '/' + mm + '/' + d.getFullYear();
  const bk = a.bank || {}, p1 = pg[0], p2 = pg[1], bl = 170.5;
  put(p1, dd, 192, bl, 10, 0, 1); put(p1, mm, 224, bl, 10, 0, 1); put(p1, yy, 265, bl, 10, 0, 1);
  put(p1, a.name, 110, 222.5, 10, 185, 1); put(p1, a.relName, 60, 238.5, 9.5, 172); put(p1, [a.address, a.city, a.pin].filter(Boolean).join(', '), 60, 254.5, 8.5, 360); put(p1, a.pan, 60, 270.5, 9.5, 92, 1); put(p1, a.mobile, 196, 270.5, 9.5, 88, 1);
  wipe(p1, 74, 551, 472, 29);
  const blk = P.rgb(0.1, 0.1, 0.1);
  put(p1, 'The Freelancer will earn a commission on each disbursed Referred Case at the rates given in the', 76.8, 562, 10, 470, 0, blk);
  put(p1, 'Commission Schedule (Annexure A, last page), calculated on the disbursed loan amount.', 76.8, 576, 10, 470, 0, blk);
  put(p2, bk.holder || a.name, 212, 159.5, 9.5, 162); put(p2, bk.acno, 80, 175.5, 9.5, 162, 1); put(p2, bk.ifsc, 276, 175.5, 9.5, 92, 1); put(p2, bk.name, 80, 191.5, 9.5, 162);
  put(p2, dd, 201, 446.5, 10, 0, 1); put(p2, mm, 233, 446.5, 10, 0, 1); put(p2, yy, 274, 446.5, 10, 0, 1);
  let sig = null; if (a.sign) { try { const b = new Uint8Array(await (await fetch(a.sign)).arrayBuffer()); sig = /^data:image\/png/.test(a.sign) ? await pdf.embedPng(b) : await pdf.embedJpg(b) } catch (e) { } }
  if (sig) { const w = 120, h = Math.min(36, w * sig.height / sig.width); p2.drawImage(sig, { x: 356, y: H - 679 , width: w, height: h }) }
  put(p2, a.signName || a.name, 340, 694.5, 10, 135, 1); put(p2, dd, 335, 710.5, 10, 0, 1); put(p2, mm, 367, 710.5, 10, 0, 1); put(p2, yy, 408, 710.5, 10, 0, 1);
  put(p2, 'e-Signed online - see Electronic Signature Record (last page)', 303, 724, 7, 250);
  const p4 = pdf.addPage([pg[0].getWidth(), H]); let y = 50;
  put(p4, 'ATHARVA FINVISOR', 60, y, 14, 0, 1); y += 24;
  if (pg.length < 4) { put(p4, 'ANNEXURE A - COMMISSION SCHEDULE', 60, y, 12, 0, 1); y += 20;
  put(p4, 'Commission is a percentage of the disbursed loan amount of each Referred Case.', 60, y, 9.5, 480); y += 18;
  REF_RATES.forEach(([k, v]) => { p4.drawRectangle({ x: 60, y: H - y - 6, width: 420, height: 18, borderColor: P.rgb(0.8, 0.84, 0.9), borderWidth: 0.7 }); put(p4, k, 68, y + 6, 10, 300); put(p4, v, 420, y + 6, 10, 0, 1); y += 18 });
  y += 30 } else { put(pg[3], (a.signName || a.name) + '  (' + full + ')', 380, 371, 9.5, 160, 1) }
  put(p4, 'ELECTRONIC SIGNATURE RECORD - FREELANCER COMMISSION AGREEMENT', 60, y, 12, 0, 1); y += 24;
  const pr = a.proof || {}, sv = a.serverAt && a.serverAt.toDate ? fmtD(a.serverAt.toDate().getTime()) : '';
  const line = (k, v) => { put(p4, k, 60, y, 9.5, 150, 1); put(p4, v, 215, y, 9.5, 330); y += 17 };
  [['Freelancer name', a.name], ['S/o, D/o, W/o', a.relName], ['Mobile', a.mobile], ['Email', a.email], ['PAN', a.pan], ['Signed name (typed)', a.signName], ['Agreement accepted', a.agreed ? 'Yes - checkbox ticked and signed' : 'No'], ['Signed at (device time)', a.agreedAt ? fmtD(a.agreedAt) : ''], ['Server time (Google)', sv], ['IP address', pr.ip], ['IP location', pr.ipCity], ['Internet provider', pr.ipOrg], ['GPS location', pr.lat != null ? pr.lat + ', ' + pr.lng + ' (+/- ' + pr.acc + ' m)' : 'Not allowed by signer'], ['Device / browser', a.ua], ['Agreement SHA-256', pr.agrHash], ['Application ID', a.id]].forEach(([k, v]) => line(k, v));
  y += 8; put(p4, 'Signature:', 60, y + 10, 9.5, 0, 1); if (sig) { const w = 160, h = Math.min(64, w * sig.height / sig.width); p4.drawImage(sig, { x: 215, y: H - y - h, width: w, height: h }); y += h + 18 } else y += 28;
  put(p4, 'Accepted and signed electronically through the Atharva Finvisor referral partner form. PDF generated: ' + fmtD(Date.now()), 60, y, 8.5, 480);
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}

async function signedTcAgreement(a, POS = TC_POS, defFile = 'telecaller-agreement.pdf', ttl = 'TELECALLER COMMISSION AGREEMENT', extra = null, who = 'telecaller') {
  const P = await loadPdfLib(); const r = await fetch(a.agreementFile || defFile); if (!r.ok) throw new Error('Agreement PDF not found');
  const pdf = await P.PDFDocument.load(await r.arrayBuffer()); const fR = await pdf.embedFont(P.StandardFonts.Helvetica), fB = await pdf.embedFont(P.StandardFonts.HelveticaBold);
  const pg = pdf.getPages(), H = pg[0].getHeight(), ink = P.rgb(0.05, 0.15, 0.45), A = v => String(v == null ? '' : v).replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  const put = (k, t, bold = 1, size = 9.5) => { const q = POS[k]; if (!q) return; t = A(t); if (!t) return; const [pi, x, y, w] = q, f = bold ? fB : fR; let sz = size; while (sz > 6 && f.widthOfTextAtSize(t, sz) > w) sz -= 0.25; while (f.widthOfTextAtSize(t, sz) > w && t.length > 3) t = t.slice(0, -2); pg[pi].drawText(t, { x, y: H - y, size: sz, font: f, color: ink }) };
  const d = new Date(a.agreedAt || Date.now()), dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), yy = String(d.getFullYear()).slice(2), bk = a.bank || {};
  ['1', '2', '3'].forEach(n => { if (n === '2' && /^\d{4}-\d\d-\d\d$/.test(a.joinDate || '')) { const [jy, jm, jd] = a.joinDate.split('-'); put('d2', jd); put('m2', jm); put('y2', jy.slice(2)); return } put('d' + n, dd); put('m' + n, mm); put('y' + n, yy) });
  put('name', a.name); put('rel', a.relName, 0); put('addr', [a.address, a.city, a.pin].filter(Boolean).join(', '), 0, 9); put('pan', a.pan); put('mob', a.mobile); put('email', a.email, 0);
  put('bh', bk.holder || a.name, 0); put('ac', bk.acno); put('ifsc', bk.ifsc); put('bn', bk.name, 0); put('sname', a.signName || a.name); if (a.salary) put('sal', numIn(a.salary), 1, 10.5); put('role', a.role);
  if (extra) { put('firm', a.firm, 0); put('pay', Number(a.payout || 0).toFixed(2), 1, 10.5); put('basis', (who === 'ca' ? caBasisTxt : conBasisTxt)(a.payBasis), 1, 10) }
  let sig = null; if (a.sign) { try { const b = new Uint8Array(await (await fetch(a.sign)).arrayBuffer()); sig = /^data:image\/png/.test(a.sign) ? await pdf.embedPng(b) : await pdf.embedJpg(b) } catch (e) { } }
  const sq = POS.sig; if (sig && sq) { const w = 120, h = Math.min(34, w * sig.height / sig.width); pg[sq[0]].drawImage(sig, { x: sq[1] + 4, y: H - sq[2] - 2, width: w, height: h }) }
  pg[sq ? sq[0] : 1].drawText('e-Signed online - see Electronic Signature Record (last page)', { x: 300, y: H - (sq ? sq[2] + 48 : 614), size: 7, font: fR, color: ink });
  const p4 = pdf.addPage([pg[0].getWidth(), H]); let y = 50; const T = (t, x, yy, s = 9.5, b) => { t = A(t); if (t) p4.drawText(t.length > 95 ? t.slice(0, 95) : t, { x, y: H - yy, size: s, font: b ? fB : fR, color: ink }) };
  T('ATHARVA FINVISOR', 60, y, 14, 1); y += 24; T('ELECTRONIC SIGNATURE RECORD - ' + ttl, 60, y, 12, 1); y += 24;
  const pr = a.proof || {}, sv = a.serverAt && a.serverAt.toDate ? fmtD(a.serverAt.toDate().getTime()) : '';
  [[(who === 'connector' ? 'Connector' : who === 'ca' ? 'CA Partner' : who === 'partner' ? 'Partner' : who === 'sales manager' ? 'Sales Manager' : who === 'leader' ? 'Leader' : 'Telecaller') + ' name', a.name], ['S/o, D/o, W/o', a.relName], ['Mobile', a.mobile], ['Email', a.email], ['PAN', a.pan], ...(extra || [['Commission', 'BL 1% | PL 0.75% | DL 0.75% | HL/LAP 0.30% (on disbursed amount)'], ['Minimum working hours', '3 hours per day']]), ['Signed name (typed)', a.signName], ['Agreement accepted', a.agreed ? 'Yes - checkbox ticked and signed' : 'No'], ['Signed at (device time)', a.agreedAt ? fmtD(a.agreedAt) : ''], ['Server time (Google)', sv], ['IP address', pr.ip], ['IP location', pr.ipCity], ['Internet provider', pr.ipOrg], ['GPS location', pr.lat != null ? pr.lat + ', ' + pr.lng + ' (+/- ' + pr.acc + ' m)' : 'Not allowed by signer'], ['Device / browser', a.ua], ['Agreement SHA-256', pr.agrHash], ['Application ID', a.id]].forEach(([k, v]) => { T(k, 60, y, 9.5, 1); T(v, 215, y, k === 'Device / browser' || k === 'Agreement SHA-256' ? 7 : 9.5); y += 17 });
  y += 8; T('Signature:', 60, y + 10, 9.5, 1); if (sig) { const w = 160, h = Math.min(64, w * sig.height / sig.width); p4.drawImage(sig, { x: 215, y: H - y - h, width: w, height: h }); y += h + 18 } else y += 28;
  T('Accepted and signed electronically through the Atharva Finvisor ' + who + ' registration form. PDF generated: ' + fmtD(Date.now()), 60, y, 8);
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
// ---- DSA documents: collect, save to folder (Chrome/Edge) or ZIP ----
const safeN = x => String(x || '').trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'file';
const saveBlob = (blob, name) => { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000) };
const dsaFolderName = a => safeN(a.name) + (a.mobile ? '_' + a.mobile : '');
async function dsaCollect(a, only) {
  const snap = await F.getDocs(F.query(F.collection(db, 'dsaFiles'), F.where('app', '==', a.id))); const all = snap.docs.map(d => d.data());
  const keys = only || [...new Set((a.files || []).map(f => f.key))]; const out = [], used = {};
  for (const k of keys) { const parts = all.filter(x => x.key === k).sort((x, y) => x.i - y.i); if (!parts.length) continue;
    const bin = atob(parts.map(p => p.data).join('')), u8 = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++)u8[j] = bin.charCodeAt(j);
    const f = (a.files || []).find(x => x.key === k) || {}; const ext = (String(parts[0].name || '').match(/\.[A-Za-z0-9]+$/) || [''])[0].toLowerCase();
    let n = safeN(f.kind || k); used[n] = (used[n] || 0) + 1; if (used[n] > 1) n += '_' + used[n];
    out.push({ name: n + ext, blob: new Blob([u8], { type: parts[0].type || 'application/octet-stream' }) }) }
  if (only) return out;
  if (a.sign) { try { out.push({ name: 'Signature.jpg', blob: await (await fetch(a.sign)).blob() }) } catch (e) { } }
  try { out.push({ name: (isSm(a) ? 'Sales_Manager_Agreement_Signed.pdf' : isPtr(a) ? 'Partner_Agreement_Signed.pdf' : isCa(a) ? 'CA_Partner_Agreement_Signed.pdf' : isCon(a) ? 'Connector_Agreement_Signed.pdf' : isLdr(a) ? 'Leader_Agreement_Signed.pdf' : isTsO(a) ? 'Telecaller_Salary_Agreement_Signed.pdf' : isTc(a) ? 'Telecaller_Agreement_Signed.pdf' : isRef(a) ? 'Freelancer_Agreement_Signed.pdf' : 'DSA_Agreement_Signed.pdf'), blob: await signedAgreement(a) }) } catch (e) { try { const r = await fetch(a.agreementFile || 'dsa-agreement.pdf'); if (r.ok) out.push({ name: 'DSA_Agreement.pdf', blob: await r.blob() }) } catch (e2) { } }
  const p = a.proof || {}, bk = a.bank || {}, sv = a.serverAt && a.serverAt.toDate ? fmtD(a.serverAt.toDate().getTime()) : '';
  const txt = ['ATHARVA FINVISOR - DSA APPLICATION', '', 'Name: ' + (a.name || ''), 'Mobile: ' + (a.mobile || ''), 'Email: ' + (a.email || ''), 'Firm: ' + (a.firm || ''), 'City / PIN: ' + (a.city || '') + ' ' + (a.pin || ''), 'Address: ' + (a.address || ''), 'PAN: ' + (a.pan || ''), 'Aadhaar: ' + (a.aadhaar || ''), 'GSTIN: ' + (a.gstin || ''), '', 'Bank holder: ' + (bk.holder || ''), 'Account no.: ' + (bk.acno || ''), 'IFSC: ' + (bk.ifsc || ''), 'Bank: ' + (bk.name || ''), '', 'Status: ' + (a.status || '') + (a.code ? ' | DSA code: ' + a.code : ''), '', 'AGREEMENT SIGNATURE PROOF', 'Accepted: ' + (a.agreed ? 'Yes' : 'No'), 'Signed name: ' + (a.signName || ''), 'Signed at (device): ' + (a.agreedAt ? fmtD(a.agreedAt) : ''), 'Server time: ' + sv, 'IP address: ' + (p.ip || ''), 'IP location: ' + (p.ipCity || ''), 'Internet provider: ' + (p.ipOrg || ''), 'GPS: ' + (p.lat != null ? p.lat + ', ' + p.lng + ' (+/-' + p.acc + ' m)' : 'Not allowed'), 'Device / browser: ' + (a.ua || ''), 'Platform: ' + (p.platform || ''), 'Time zone: ' + (p.tz || ''), 'Agreement SHA-256: ' + (p.agrHash || ''), '', 'Downloaded: ' + fmtD(Date.now())].join('\r\n');
  out.push({ name: 'Details_and_Signature_Proof.txt', blob: new Blob([txt], { type: 'text/plain' }) });
  return out;
}
const idbH = { open: () => new Promise((res, rej) => { const r = indexedDB.open('atharva-dsa', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) }),
  async get(k) { try { const d = await this.open(); return await new Promise(res => { const q = d.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null) }) } catch (e) { return null } },
  async set(k, v) { try { const d = await this.open(); d.transaction('h', 'readwrite').objectStore('h').put(v, k) } catch (e) { } } };
async function dsaSaveFolder(a, files) {
  const sub = dsaFolderName(a);
  if (window.showDirectoryPicker && !/Android|iPhone|iPad/i.test(navigator.userAgent)) {
    let root = await idbH.get('root');
    if (root) { try { let st = await root.queryPermission({ mode: 'readwrite' }); if (st !== 'granted') st = await root.requestPermission({ mode: 'readwrite' }); if (st !== 'granted') root = null } catch (e) { root = null } }
    if (!root) { root = await window.showDirectoryPicker({ id: 'atharva-dsa', mode: 'readwrite', startIn: 'documents' }); await idbH.set('root', root) }
    const dir = await root.getDirectoryHandle(sub, { create: true });
    for (const f of files) { const fh = await dir.getFileHandle(f.name, { create: true }); const w = await fh.createWritable(); await w.write(f.blob); await w.close() }
    return 'Saved ' + files.length + ' files in folder: ' + root.name + ' / ' + sub;
  }
  saveBlob(await makeZip(files.map(f => ({ ...f, name: sub + '/' + f.name }))), sub + '.zip');
  return 'Downloaded ' + sub + '.zip (' + files.length + ' files). Open it to get the folder.';
}
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++)c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++)c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 };
async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0; const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  for (const f of files) { const data = new Uint8Array(await f.blob.arrayBuffer()), nm = enc.encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, nm, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cen.push(c.buffer, nm); off += 30 + nm.length + data.length }
  const cs = cen.reduce((s, x) => s + (x.byteLength || x.length), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e.buffer], { type: 'application/zip' });
}
$('dBody').addEventListener('click', async e => {
  const a = dsaCur; if (!a) return; const msg = $('dMsg');
  const fk = e.target.dataset.file;
  const sg = e.target.dataset.sagr;
  if (sg) { const b = e.target, t0 = b.textContent; b.textContent = 'Preparing…'; try { const blob = await signedAgreement(a); if (sg === 'dl') saveBlob(blob, dsaFolderName(a) + '_DSA_Agreement_Signed.pdf'); else { const u = URL.createObjectURL(blob); if (!window.open(u, '_blank')) saveBlob(blob, dsaFolderName(a) + '_DSA_Agreement_Signed.pdf') } b.textContent = t0 } catch (err) { b.textContent = t0; msg.className = 'msg err'; msg.textContent = err.message || String(err) } return }
  const dlk = e.target.dataset.dl, dla = e.target.dataset.dlall;
  if (dlk || dla) { const b = e.target, t0 = b.textContent; b.textContent = 'Preparing…'; msg.textContent = ''; try { const out = await dsaCollect(a, dlk ? [dlk] : null); if (!out.length) throw new Error('No files found'); if (dlk) { saveBlob(out[0].blob, out[0].name) } else { const r = await dsaSaveFolder(a, out); msg.className = 'msg ok'; msg.textContent = r } b.textContent = t0 } catch (err) { b.textContent = t0; if (err && err.name === 'AbortError') return; msg.className = 'msg err'; msg.textContent = err && err.message && !err.code ? err.message : authErr(err) } return }
  if (fk) { const b = e.target; b.textContent = 'Opening…'; try { const snap = await F.getDocs(F.query(F.collection(db, 'dsaFiles'), F.where('app', '==', a.id))); const parts = snap.docs.map(d => d.data()).filter(x => x.key === fk).sort((x, y) => x.i - y.i); if (!parts.length) throw new Error('File not found'); const bin = atob(parts.map(p => p.data).join('')), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++)u8[i] = bin.charCodeAt(i); const url = URL.createObjectURL(new Blob([u8], { type: parts[0].type })); const w = window.open(url, '_blank'); if (!w) { const l = document.createElement('a'); l.href = url; l.download = parts[0].name; l.click() } b.textContent = 'View' } catch (err) { b.textContent = 'View'; msg.className = 'msg err'; msg.textContent = authErr(err) } return }
  if (e.target.id === 'dSave') { try { await F.updateDoc(F.doc(db, 'dsaApps', a.id), { status: $('dSt').value, code: $('dCode').value.trim(), remark: $('dRem').value.trim(), reviewedBy: me.uid, reviewedByName: me.name, reviewedAt: Date.now() }); msg.className = 'msg ok'; msg.textContent = 'Saved.' } catch (err) { msg.className = 'msg err'; msg.textContent = authErr(err) } return }
  if (e.target.id === 'dDel') {
    if (e.target.dataset.arm !== '1') { e.target.dataset.arm = '1'; e.target.textContent = 'Sure? Delete permanently'; msg.className = 'msg err'; msg.textContent = 'Tapping again will permanently delete ' + a.name + '\u2019s application and all documents.'; return }
    try { const snap = await F.getDocs(F.query(F.collection(db, 'dsaFiles'), F.where('app', '==', a.id))); const b = F.writeBatch(db); snap.docs.forEach(d => b.delete(d.ref)); b.delete(F.doc(db, 'dsaApps', a.id)); await b.commit(); show('dSheet', false) } catch (err) { msg.className = 'msg err'; msg.textContent = authErr(err) }
  }
});

/* ---------- profile + admin export ---------- */
function renderMe() { if (!me) return; $('meName').textContent = me.name; $('meInfo').textContent = me.email + ' · ' + ROLE[me.role] + (me.tl ? ' · TL: ' + me.tl : ''); $('mName').value = me.name; $('mMob').value = me.mobile || '' }
$('mSave').onclick = async () => { try { await F.updateDoc(F.doc(db, 'users', me.uid), { name: $('mName').value.trim() || me.name, mobile: $('mMob').value.replace(/[^\d]/g, '').slice(-10) }); $('mMsg').className = 'msg ok'; $('mMsg').textContent = 'Saved.' } catch (e) { $('mMsg').className = 'msg err'; $('mMsg').textContent = authErr(e) } };
function misRows() { return [['Login date', 'Customer', 'Product', 'Bank/NBFC', 'Amount', 'Sanction/Disbursed', 'CIBIL', 'Telecaller', 'Team leader', 'Status', 'Remarks', 'Follow-up'], ...cases.map(c => [c.date, c.name, c.prod, c.bank, c.amt || '', c.sanc || '', c.cib || '', c.byName, c.tl, c.st, c.rem, c.fol || ''])] }
$('xMis').onclick = async () => { const t = misRows().map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); $('xMsg').className = 'msg ok'; $('xMsg').textContent = cases.length + ' cases copied — paste into cell A1 of a Google Sheet.' } catch (e) { $('xMsg').className = 'msg err'; $('xMsg').textContent = 'Copy failed.' } };
$('xCsv').onclick = async () => {
  const csv = misRows().map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n'), fn = 'Atharva cases ' + today() + '.csv';
  try { await saveFile(fn, csv); $('xMsg').className = 'msg ok'; $('xMsg').textContent = fn + ' taiyaar.' } catch (e) { $('xMsg').className = 'msg err'; $('xMsg').textContent = 'Could not create file: ' + (e.message || e) }
};
export async function saveFile(name, text) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (P && P.Filesystem && P.Share) {
    const data = btoa(unescape(encodeURIComponent(text)));
    const r = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    await P.Share.share({ title: name, url: r.uri, dialogTitle: 'Send / save file' });
  } else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click() }
}
