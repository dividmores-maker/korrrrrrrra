/* Firebase Configuration */
const firebaseConfig = {
  apiKey: "AIzaSyCHpkIlf8A13cL6TLggr7-3u8FM-PxzfSY",
  authDomain: "activitiescommittee-5b22c.firebaseapp.com",
  projectId: "activitiescommittee-5b22c",
  storageBucket: "activitiescommittee-5b22c.firebasestorage.app",
  messagingSenderId: "378991885059",
  appId: "1:378991885059:web:d8db039a6fc569fffb8736"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const tournamentDoc = db.collection('tournaments').doc('main');

/* Auth and initial state */
const AUTH = { user: 'admin', pass: '1234' };
const state = {
  teams: [],
  groups: {},
  standings: {},
  matches: {},
  knockout: {}
};

let isLoadingFromFirebase = false;

/* Load from Firestore on startup */
async function loadFromFirestore() {
  try {
    isLoadingFromFirebase = true;
    const doc = await tournamentDoc.get();
    if (doc.exists) {
      const data = doc.data();
      state.teams = data.teams || [];
      state.groups = data.groups || {};
      state.standings = data.standings || {};
      state.matches = data.matches || {};
      state.knockout = data.knockout || {};
    }
    isLoadingFromFirebase = false;
  } catch (error) {
    console.error('Error loading from Firestore:', error);
    isLoadingFromFirebase = false;
  }
}

/* Save to Firestore */
async function saveToFirestore() {
  if (isLoadingFromFirebase) return;
  try {
    await tournamentDoc.set({
      teams: state.teams,
      groups: state.groups,
      standings: state.standings,
      matches: state.matches,
      knockout: state.knockout,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error('Error saving to Firestore:', error);
  }
}

/* Listen to real-time updates */
tournamentDoc.onSnapshot((doc) => {
  if (!isLoadingFromFirebase && doc.exists) {
    const data = doc.data();
    state.teams = data.teams || [];
    state.groups = data.groups || {};
    state.standings = data.standings || {};
    state.matches = data.matches || {};
    state.knockout = data.knockout || {};

    // Update UI if elements exist
    if (document.getElementById('teams-list')) renderTeamsList();
    if (document.getElementById('org-groups')) renderGroupsOrg();
    if (document.getElementById('org-brackets')) renderBracketsOrg();
    if (document.getElementById('audience-groups')) renderAudience();
  }
});

function saveAll() {
  saveToFirestore();
}

/* Navigation */
function show(id) {
  document.querySelectorAll('[id^="page-"]').forEach(e => e.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}
function goHome() { show('page-main') }
function enterOrganizer() { show('page-login') }
function enterAudience() { show('page-audience'); renderAudience(); }
function doLogin() {
  const u = document.getElementById('login-user').value.trim();
  const p = document.getElementById('login-pass').value.trim();
  if (u === AUTH.user && p === AUTH.pass) { show('page-org'); renderOrganizer(); }
  else alert('بيانات الدخول غلط');
}

/* Teams */
function addTeam() {
  const v = document.getElementById('team-input').value.trim();
  if (!v) return;
  if (state.teams.includes(v)) { alert('الفريق موجود'); return; }
  state.teams.push(v);
  document.getElementById('team-input').value = '';
  saveAll(); renderTeamsList();
}
function renderTeamsList() {
  const wrap = document.getElementById('teams-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  state.teams.forEach((t, i) => {
    const el = document.createElement('div'); el.className = 'tag'; el.style.display = 'inline-flex'; el.style.gap = '8px';
    el.innerHTML = `<span>⚽ ${t}</span> <button class="ghost" onclick="removeTeam(${i})">حذف</button>`;
    wrap.appendChild(el);
  });
}
function removeTeam(i) { state.teams.splice(i, 1); saveAll(); renderTeamsList(); }

/* Helper: get groups as array */
function getGroupsArray() {
  return Object.keys(state.groups).sort((a, b) => a - b).map(k => state.groups[k]);
}

/* Helper: get group count */
function getGroupCount() {
  return Object.keys(state.groups).length;
}

/* Draw groups & create schedule (each pair once) */
function runGroupsDraw() {
  if (state.teams.length < 4) { alert('سجل 4 فرق على الأقل'); return; }
  const shuffled = [...state.teams].sort(() => Math.random() - 0.5);

  // ✅ التقسيم الذكي على المجموعات
  state.groups = {};
  let groupIndex = 0;
  
  // نقسم الفرق على مجموعات (كل مجموعة 4 فرق)
  // المجموعة الأخيرة ممكن يكون فيها أقل من 4 فرق
  for (let i = 0; i < shuffled.length; i += 4) {
    state.groups[groupIndex] = shuffled.slice(i, i + 4);
    groupIndex++;
  }

  // create empty standings as OBJECT
  state.standings = {};
  Object.keys(state.groups).forEach(gi => {
    const g = state.groups[gi];
    state.standings[gi] = g.map(name => ({ name, played: 0, win: 0, draw: 0, lose: 0, gf: 0, ga: 0, pts: 0, yellow: 0, red: 0 }));
  });

  // create schedule (all unique pairs per group)
  state.matches = {};
  Object.keys(state.groups).forEach(gi => {
    const g = state.groups[gi];
    const pairs = [];
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        pairs.push({ a: g[i], b: g[j], sA: null, sB: null, yA: 0, yB: 0, rA: 0, rB: 0, played: false });
      }
    }
    state.matches[gi] = pairs;
  });

  state.knockout = {}; // clear previous brackets
  saveAll(); renderGroupsOrg(); renderAudience();
  alert('تم عمل القرعة وإنشاء جدول المباريات لكل مجموعة');
}

/* Sorting rules */
function sortGroup(arr) {
  return arr.slice().sort((A, B) => {
    const gdA = A.gf - A.ga, gdB = B.gf - B.ga;
    if (B.pts !== A.pts) return B.pts - A.pts;
    if (gdB !== gdA) return gdB - gdA;
    if (A.red !== B.red) return A.red - B.red;
    if (A.yellow !== B.yellow) return A.yellow - B.yellow;
    if (B.gf !== A.gf) return B.gf - A.gf;
    return A.name.localeCompare(B.name, 'ar');
  });
}

/* Recalculate standings from all recorded matches */
function rebuildStandings() {
  // reset standings as OBJECT
  state.standings = {};
  Object.keys(state.groups).forEach(gi => {
    const g = state.groups[gi];
    state.standings[gi] = g.map(name => ({ name, played: 0, win: 0, draw: 0, lose: 0, gf: 0, ga: 0, pts: 0, yellow: 0, red: 0 }));
  });

  // apply all matches
  Object.keys(state.matches).forEach(gi => {
    const groupMatches = state.matches[gi];
    groupMatches.forEach(m => {
      if (m.played && Number.isFinite(m.sA) && Number.isFinite(m.sB)) {
        const g = state.standings[gi];
        const A = g.find(x => x.name === m.a);
        const B = g.find(x => x.name === m.b);
        if (!A || !B) return;
        A.played++; B.played++;
        A.gf += m.sA; A.ga += m.sB; B.gf += m.sB; B.ga += m.sA;
        A.yellow += (m.yA || 0); B.yellow += (m.yB || 0);
        A.red += (m.rA || 0); B.red += (m.rB || 0);
        if (m.sA > m.sB) { A.win++; B.lose++; A.pts += 3; }
        else if (m.sA < m.sB) { B.win++; A.lose++; B.pts += 3; }
        else { A.draw++; B.draw++; A.pts++; B.pts++; }
      }
    });
  });
  saveAll();
}

/* Organizer: render groups + schedule + match editors */
function renderGroupsOrg() {
  const host = document.getElementById('org-groups');
  if (!host) return;
  host.innerHTML = '';
  if (getGroupCount() === 0) { host.innerHTML = '<div class="muted">لا توجد مجموعات بعد — قم بالقرعة</div>'; return; }

  Object.keys(state.groups).sort((a, b) => a - b).forEach(gi => {
    const g = state.groups[gi];
    const c = document.createElement('div'); c.className = 'card';
    // table
    const sorted = sortGroup(state.standings[gi] || []);
    let html = `<h3>المجموعة ${parseInt(gi) + 1}</h3>
      <div class="table"><table><thead><tr>
      <th>الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th>
      <th>له</th><th>عليه</th><th>فرق</th><th>نقاط</th><th>إنذار</th><th>طرد</th>
      </tr></thead><tbody>`;
    sorted.forEach(t => {
      html += `<tr><td>${t.name}</td><td>${t.played}</td><td>${t.win}</td><td>${t.draw}</td><td>${t.lose}</td>
        <td>${t.gf}</td><td>${t.ga}</td><td>${t.gf - t.ga}</td><td><b>${t.pts}</b></td><td>${t.yellow}</td><td>${t.red}</td></tr>`;
    });
    html += `</tbody></table></div>`;
    // schedule (matches)
    html += `<div style="margin-top:10px"><h4>جدول المباريات (Schedule)</h4>`;
    const matches = state.matches[gi] || [];
    if (!matches.length) html += `<div class="muted">لا توجد مباريات</div>`;
    matches.forEach((m, mi) => {
      html += `<div class="pair" id="m-${gi}-${mi}">
        <span>${m.a}</span>
        <span class="vs">—</span>
        <span>${m.b}</span>
        <input type="number" id="m-${gi}-${mi}-a" placeholder="أهداف ${m.a}" style="width:90px" value="${m.sA === null ? '' : m.sA}" />
        <input type="number" id="m-${gi}-${mi}-b" placeholder="أهداف ${m.b}" style="width:90px" value="${m.sB === null ? '' : m.sB}" />
        <input type="number" id="m-${gi}-${mi}-yA" placeholder="إنذارات ${m.a}" style="width:120px" value="${m.yA || 0}" />
        <input type="number" id="m-${gi}-${mi}-yB" placeholder="إنذارات ${m.b}" style="width:120px" value="${m.yB || 0}" />
        <input type="number" id="m-${gi}-${mi}-rA" placeholder="طرد ${m.a}" style="width:100px" value="${m.rA || 0}" />
        <input type="number" id="m-${gi}-${mi}-rB" placeholder="طرد ${m.b}" style="width:100px" value="${m.rB || 0}" />
        <button onclick="saveMatchResult('${gi}',${mi})">${m.played ? 'تحديث' : 'حفظ'}</button>
        <button class="ghost" onclick="clearMatchResult('${gi}',${mi})">مسح نتيجة</button>
      </div>`;
    });
    html += `</div>`;
    c.innerHTML = html;
    host.appendChild(c);
  });
}

/* Save match result, then rebuild standings from all matches */
function saveMatchResult(gi, mi) {
  const m = state.matches[gi][mi];
  const sA = document.getElementById(`m-${gi}-${mi}-a`).value;
  const sB = document.getElementById(`m-${gi}-${mi}-b`).value;
  if (sA === '' || sB === '') { if (!confirm('سجل الأهداف كـ0 إذا تريد ذلك؟')) return; }
  const a = parseInt(sA || '0', 10), b = parseInt(sB || '0', 10);
  const yA = parseInt(document.getElementById(`m-${gi}-${mi}-yA`).value || '0', 10);
  const yB = parseInt(document.getElementById(`m-${gi}-${mi}-yB`).value || '0', 10);
  const rA = parseInt(document.getElementById(`m-${gi}-${mi}-rA`).value || '0', 10);
  const rB = parseInt(document.getElementById(`m-${gi}-${mi}-rB`).value || '0', 10);
  m.sA = a; m.sB = b; m.yA = yA; m.yB = yB; m.rA = rA; m.rB = rB; m.played = true;
  // rebuild full standings to avoid double-counting / support edits
  rebuildStandings();
  renderGroupsOrg(); renderAudience(); saveAll();
}

/* Clear a match (make it unplayed) and rebuild standings */
function clearMatchResult(gi, mi) {
  if (!confirm('هل أنت متأكد من مسح نتيجة هذه المباراة؟')) return;
  const m = state.matches[gi][mi];
  m.sA = null; m.sB = null; m.yA = 0; m.yB = 0; m.rA = 0; m.rB = 0; m.played = false;
  rebuildStandings(); renderGroupsOrg(); renderAudience(); saveAll();
}

/* Knockout functions */
function topTwoFromGroupIndex(gi) { return sortGroup(state.standings[gi] || []).slice(0, 2).map(x => x.name) }

function createKnockoutFromGroups() {
  if (getGroupCount() === 0) { alert('لا توجد مجموعات'); return; }
  
  const qualified = [];
  
  // ✅ نشوف كل مجموعة ونأهل الفرق منها بناءً على عددها
  Object.keys(state.groups).forEach(gi => {
    const group = state.groups[gi];
    const sorted = sortGroup(state.standings[gi] || []);
    
    if (group.length === 2) {
      // لو المجموعة فيها 2 فرق بس، الاتنين يتأهلوا
      qualified.push(...sorted.slice(0, 2).map(x => x.name));
    } else if (group.length === 3) {
      // لو المجموعة فيها 3 فرق، أول 2 يتأهلوا
      qualified.push(...sorted.slice(0, 2).map(x => x.name));
    } else {
      // لو المجموعة فيها 4 فرق، أول 2 يتأهلوا
      qualified.push(...sorted.slice(0, 2).map(x => x.name));
    }
  });
  
  if (qualified.length < 2) { alert('المتأهلون أقل من اللازم'); return; }
  
  const shuffled = qualified.sort(() => Math.random() - 0.5);
  const pairs = [];
  
  // ✅ التعامل مع الأعداد الفردية
  for (let i = 0; i < shuffled.length; i += 2) {
    if (shuffled[i + 1]) {
      // لو في خصم، اعمل مباراة عادية
      pairs.push({ 
        a: shuffled[i], 
        b: shuffled[i + 1], 
        sA: null, 
        sB: null, 
        winner: null, 
        loser: null 
      });
    } else {
      // لو الفريق الأخير لوحده (عدد فردي)، يتأهل تلقائياً للدور التالي
      pairs.push({ 
        a: shuffled[i], 
        b: '(تأهل مباشر)', 
        sA: 1, 
        sB: 0, 
        winner: shuffled[i], 
        loser: null,
        autoAdvance: true 
      });
    }
  }
  
  state.knockout.R2 = pairs; 
  saveAll(); 
  renderBracketsOrg(); 
  renderAudience(); 
  alert('تم إنشاء الدور الثاني من المتأهلين');
}

function advanceKnockout(fromKey, toKey) {
  const from = state.knockout[fromKey];
  if (!from || !from.length) { alert('لا توجد مباريات في هذا الدور'); return; }
  const winners = from.filter(p => p.winner).map(p => p.winner);
  if (winners.length !== from.length) { alert('سجِّل نتائج كل مباريات هذا الدور أولاً'); return; }
  
  const shuffled = winners.sort(() => Math.random() - 0.5);
  const next = [];
  
  // ✅ التعامل مع الأعداد الفردية
  for (let i = 0; i < shuffled.length; i += 2) {
    if (shuffled[i + 1]) {
      // لو في خصم، اعمل مباراة عادية
      next.push({ 
        a: shuffled[i], 
        b: shuffled[i + 1], 
        sA: null, 
        sB: null, 
        winner: null, 
        loser: null 
      });
    } else {
      // لو الفريق الأخير لوحده (عدد فردي)
      next.push({ 
        a: shuffled[i], 
        b: '(تأهل مباشر)', 
        sA: 1, 
        sB: 0, 
        winner: shuffled[i], 
        loser: null,
        autoAdvance: true 
      });
    }
  }
  
  state.knockout[toKey] = next; 
  saveAll(); 
  renderBracketsOrg(); 
  renderAudience(); 
  alert('تم إنشاء الدور التالي');
}

function advanceFinals() {
  const sf = state.knockout.SF;
  if (!sf || !sf.length) { alert('لا يوجد نصف نهائي'); return; }
  
  // ✅ نتحقق من كل المباريات اتسجلت
  if (sf.some(p => !p.winner)) { alert('سجل نتائج نصف النهائي أولاً'); return; }
  
  const winners = sf.map(p => p.winner);
  
  // ✅ لو عندنا مباراة واحدة بس (خطأ في التدفق)
  if (winners.length === 1) {
    alert('خطأ: نصف النهائي فيه مباراة واحدة بس!\n\nالحل: امسح البيانات وابدأ من جديد، أو اضغط "مسح الجميع"');
    return;
  }
  
  // ✅ لو عندنا أكتر من مباراتين في نصف النهائي
  if (winners.length > 2) {
    alert('نصف النهائي فيه أكتر من مباراتين!\n\nاستخدم زرار "إنشاء الدور التالي" بدلاً من هذا الزرار');
    return;
  }
  
  // ✅ المفروض يكون عندنا 2 مباراة بالظبط
  const losers = [];
  
  // نحدد الخاسر: اللي مش فائز
  sf.forEach(p => {
    if (p.autoAdvance) {
      // لو في تأهل مباشر، نتجاهله
      return;
    }
    if (p.winner === p.a) {
      losers.push(p.b);
    } else {
      losers.push(p.a);
    }
  });
  
  // ✅ نتأكد إن عندنا خاسرين عشان مباراة المركز الثالث
  if (losers.length !== 2) {
    // لو مفيش كفاية خاسرين، نعمل النهائي بس بدون مباراة المركز الثالث
    state.knockout.F = [{ a: winners[0], b: winners[1], sA: null, sB: null, winner: null, loser: null }];
    saveAll(); 
    renderBracketsOrg(); 
    renderAudience(); 
    alert('تم إنشاء النهائي (بدون مباراة المركز الثالث)');
    return;
  }
  
  state.knockout.F = [{ a: winners[0], b: winners[1], sA: null, sB: null, winner: null, loser: null }];
  state.knockout.P3 = [{ a: losers[0], b: losers[1], sA: null, sB: null, winner: null, loser: null }];
  saveAll(); renderBracketsOrg(); renderAudience(); alert('تم إنشاء النهائي ومباراة المركز الثالث');
}

/* ✅ دالة ذكية لإنشاء الدور التالي تلقائياً */
function smartAdvance() {
  // أولاً: نشوف لو النهائي موجود
  if (state.knockout.F && state.knockout.F.length > 0) {
    const final = state.knockout.F[0];
    if (final.winner) {
      alert('البطولة انتهت! الفائز: ' + final.winner + ' 🏆');
    } else {
      alert('سجل نتيجة المباراة النهائية أولاً');
    }
    return;
  }
  
  // ثانياً: نشوف لو نصف النهائي موجود
  if (state.knockout.SF && state.knockout.SF.length > 0) {
    const sf = state.knockout.SF;
    const winners = sf.filter(p => p.winner).map(p => p.winner);
    
    // لو مسجلناش كل النتائج
    if (winners.length !== sf.length) {
      alert('سجِّل نتائج نصف النهائي أولاً (مباراتين)');
      return;
    }
    
    // ✅ لو عندنا بالظبط 2 فائزين → النهائي!
    if (winners.length === 2) {
      const losers = [];
      sf.forEach(p => {
        if (p.winner === p.a) losers.push(p.b);
        else losers.push(p.a);
      });
      state.knockout.F = [{ a: winners[0], b: winners[1], sA: null, sB: null, winner: null, loser: null }];
      state.knockout.P3 = [{ a: losers[0], b: losers[1], sA: null, sB: null, winner: null, loser: null }];
      saveAll();
      renderBracketsOrg();
      renderAudience();
      alert('تم إنشاء النهائي ومباراة المركز الثالث! 🏆');
      return;
    }
    
    alert('خطأ: نصف النهائي يجب أن ينتج عنه فائزين اثنين فقط');
    return;
  }
  
  // نجمع كل الأدوار الموجودة ونشوف آخر واحد فيهم
  const rounds = ['R2', 'R3', 'R4', 'R5']; // أدوار محتملة قبل نصف النهائي
  let lastRound = null;
  
  for (let i = rounds.length - 1; i >= 0; i--) {
    if (state.knockout[rounds[i]] && state.knockout[rounds[i]].length > 0) {
      lastRound = rounds[i];
      break;
    }
  }
  
  if (!lastRound) {
    alert('أنشئ الدور الثاني أولاً من المتأهلين');
    return;
  }
  
  // نتأكد إن كل المباريات اتسجلت
  const currentRound = state.knockout[lastRound];
  const winners = currentRound.filter(p => p.winner).map(p => p.winner);
  
  if (winners.length !== currentRound.length) {
    alert('سجِّل نتائج كل مباريات ' + getRoundName(lastRound) + ' أولاً');
    return;
  }
  
  // لو عندنا 4 فائزين بالضبط → نصف نهائي
  if (winners.length === 4) {
    // ✅ نتأكد إننا مش عاملين نصف نهائي قبل كده
    if (state.knockout.SF && state.knockout.SF.length > 0) {
      alert('نصف النهائي موجود بالفعل! سجل النتائج أولاً');
      return;
    }
    
    // ✅ نعمل نصف نهائي بمباراتين (بدون shuffle في الحالة دي)
    const shuffled = winners.sort(() => Math.random() - 0.5);
    state.knockout.SF = [
      { a: shuffled[0], b: shuffled[1], sA: null, sB: null, winner: null, loser: null },
      { a: shuffled[2], b: shuffled[3], sA: null, sB: null, winner: null, loser: null }
    ];
    saveAll();
    renderBracketsOrg();
    renderAudience();
    alert('تم إنشاء نصف النهائي (مباراتين) ✅');
    return;
  }
  
  // لو عندنا 2 فائزين بس → النهائي مباشرة (بدون نصف نهائي)
  if (winners.length === 2) {
    // ✅ لو عدد الفرق 2 بس، نروح النهائي مباشرة
    state.knockout.F = [{ a: winners[0], b: winners[1], sA: null, sB: null, winner: null, loser: null }];
    saveAll();
    renderBracketsOrg();
    renderAudience();
    alert('تم إنشاء النهائي مباشرة (عدد الفرق قليل - لا يوجد نصف نهائي) ⚠️');
    return;
  }
  
  // لو عندنا 3 فائزين (عدد فردي) - نكمل دور إضافي
  if (winners.length === 3) {
    const nextRoundKey = getNextRound(lastRound);
    if (nextRoundKey === 'SF') {
      // لو المفروض نروح نصف نهائي بس عندنا 3 فرق بس، نعمل دور إضافي الأول
      advanceKnockout(lastRound, 'R' + (parseInt(lastRound.slice(1)) + 1));
    } else {
      advanceKnockout(lastRound, nextRoundKey);
    }
    return;
  }
  
  // لو 5 أو 6 أو 7 فائزين - نكمل دور إضافي
  if (winners.length > 4 && winners.length < 8) {
    const nextRoundKey = getNextRound(lastRound);
    advanceKnockout(lastRound, nextRoundKey);
    return;
  }
  
  // لو أكتر من 8، نكمل دور جديد
  if (winners.length >= 8) {
    const nextRoundKey = getNextRound(lastRound);
    advanceKnockout(lastRound, nextRoundKey);
    return;
  }
  
  // لو أقل من 2
  alert('عدد الفائزين قليل جداً لإكمال البطولة');
}

/* مساعد: اسم الدور بالعربي */
function getRoundName(key) {
  const names = {
    'R2': 'الدور الثاني',
    'R3': 'الدور الثالث', 
    'R4': 'الدور الرابع',
    'R5': 'الدور الخامس',
    'SF': 'نصف النهائي',
    'F': 'النهائي'
  };
  return names[key] || key;
}

/* مساعد: الدور التالي */
function getNextRound(currentKey) {
  const sequence = ['R2', 'R3', 'R4', 'R5', 'SF', 'F'];
  const idx = sequence.indexOf(currentKey);
  return sequence[idx + 1] || 'R' + (parseInt(currentKey.slice(1)) + 1);
}

function renderBracketsOrg() {
  const host = document.getElementById('org-brackets');
  if (!host) return;
  host.innerHTML = '';
  const order = [['R2', 'الدور الثاني'], ['R3', 'الدور الثالث'], ['R4', 'الدور الرابع'], ['R5', 'الدور الخامس'], ['SF', 'نصف النهائي'], ['F', 'النهائي'], ['P3', 'مركز ثالث']];
  order.forEach(([k, label]) => {
    const list = state.knockout[k] || [];
    if (!list.length) return; // نخفي الأدوار الفاضية
    const card = document.createElement('div'); card.className = 'card';
    let html = `<h4>${label}</h4>`;
    list.forEach((p, idx) => {
      html += `<div class="pair">
        <span>${p.a}</span>`;
      
      // لو تأهل مباشر، عرضه بدون input
      if (p.autoAdvance) {
        html += `<span class="ok" style="font-weight:bold;margin:0 10px">✓ تأهل مباشر</span>`;
      } else {
        html += `<input type="number" id="${k}-a-${idx}" placeholder="أهداف ${p.a}" style="width:80px" value="${p.sA === null ? '' : p.sA}" />
        <span class="vs">:</span>
        <input type="number" id="${k}-b-${idx}" placeholder="أهداف ${p.b}" style="width:80px" value="${p.sB === null ? '' : p.sB}" />
        <button onclick="saveBracketResult('${k}',${idx})">حفظ</button>`;
      }
      
      html += `<span>${p.b}</span>
        ${p.winner ? `<span class="ok">الفائز: ${p.winner}</span>` : ''}
        ${p.loser ? `<span class="bad">الخاسر: ${p.loser}</span>` : ''}
      </div>`;
    });
    card.innerHTML = html; host.appendChild(card);
  });
}

function saveBracketResult(stage, idx) {
  const list = state.knockout[stage]; 
  if (!list) return;
  
  const p = list[idx];
  
  // لو تأهل مباشر، متعملش حاجة
  if (p.autoAdvance) {
    alert('هذا الفريق متأهل مباشرة');
    return;
  }
  
  const sA = parseInt(document.getElementById(`${stage}-a-${idx}`).value || '0', 10);
  const sB = parseInt(document.getElementById(`${stage}-b-${idx}`).value || '0', 10);
  if (isNaN(sA) || isNaN(sB)) { alert('أدخل أرقام صحيحة'); return; }
  p.sA = sA; p.sB = sB;
  if (sA === sB) { alert('الأدوار الإقصائية تحتاج فائز (سجِّل نتيجة مختلفة أو ضع نتيجة بعد ضربات الترجيح)'); return; }
  p.winner = sA > sB ? p.a : p.b; 
  p.loser = sA > sB ? p.b : p.a;
  saveAll(); renderBracketsOrg(); renderAudience();
}

/* دالة عرض الفائزين */
function renderWinners(host) {
  const final = state.knockout.F;
  const third = state.knockout.P3;
  
  // لو النهائي موجود وفيه فائز
  if (final && final.length > 0 && final[0].winner) {
    const card = document.createElement('div');
    card.className = 'card winners-card';
    card.style.background = 'linear-gradient(135deg, #1e3c72 0%, #2a5298 50%, #7e22ce 100%)';
    card.style.border = '3px solid #ffd700';
    card.style.marginBottom = '20px';
    card.style.boxShadow = '0 20px 60px rgba(255, 215, 0, 0.4), 0 0 100px rgba(126, 34, 206, 0.3)';
    
    let html = '<div style="text-align:center; padding:30px 20px;">';
    html += '<h2 style="color:#ffd700; margin-bottom:40px; font-size:42px; text-shadow: 3px 3px 6px rgba(0,0,0,0.7); font-weight:900;">🎉 أبطال البطولة 🎉</h2>';
    
    // Container للفائز الأول والثاني
    html += '<div style="display:flex; justify-content:center; gap:60px; flex-wrap:wrap; margin-bottom:40px;">';
    
    // 🏆 المركز الأول - تصميم خاص
    html += '<div style="text-align:center; flex:0 1 350px; position:relative;">';
    html += '<div style="position:relative; display:inline-block;">';
    html += '<div style="font-size:140px; margin-bottom:15px; filter: drop-shadow(0 10px 20px rgba(255,215,0,0.6)); animation: trophy-glow 2s ease-in-out infinite;">🏆</div>';
    html += '</div>';
    html += `<h3 style="color:#ffd700; font-size:32px; margin:15px 0; text-shadow: 2px 2px 4px rgba(0,0,0,0.7); font-weight:800; letter-spacing:1px;">المركز الأول</h3>`;
    html += `<div style="background:linear-gradient(135deg, rgba(255,215,0,0.3), rgba(255,215,0,0.15)); padding:25px 40px; border-radius:20px; margin-top:15px; border: 3px solid #ffd700; box-shadow: 0 10px 30px rgba(255,215,0,0.4); backdrop-filter: blur(10px);">`;
    html += `<p style="font-size:30px; font-weight:900; color:#ffd700; margin:0; text-shadow: 2px 2px 4px rgba(0,0,0,0.8);">${final[0].winner}</p>`;
    html += '</div></div>';
    
    // 🥈 المركز الثاني - تصميم أقل
    const secondPlace = final[0].winner === final[0].a ? final[0].b : final[0].a;
    html += '<div style="text-align:center; flex:0 1 300px;">';
    html += '<div style="font-size:100px; margin-bottom:15px; filter: drop-shadow(0 8px 15px rgba(192,192,192,0.5));">🥈</div>';
    html += `<h3 style="color:#c0c0c0; font-size:28px; margin:12px 0; text-shadow: 2px 2px 4px rgba(0,0,0,0.7); font-weight:700;">المركز الثاني</h3>`;
    html += `<div style="background:linear-gradient(135deg, rgba(192,192,192,0.25), rgba(192,192,192,0.12)); padding:20px 35px; border-radius:18px; margin-top:12px; border: 2px solid #c0c0c0; box-shadow: 0 8px 25px rgba(192,192,192,0.3); backdrop-filter: blur(8px);">`;
    html += `<p style="font-size:26px; font-weight:800; color:#e8e8e8; margin:0; text-shadow: 2px 2px 4px rgba(0,0,0,0.7);">${secondPlace}</p>`;
    html += '</div></div>';
    
    html += '</div>';
    
    // 🥉 المركز الثالث (لو موجود) - منفصل تحت
    if (third && third.length > 0 && third[0].winner) {
      html += '<div style="display:flex; justify-content:center; margin-top:30px;">';
      html += '<div style="text-align:center; flex:0 1 280px;">';
      html += '<div style="font-size:90px; margin-bottom:10px; filter: drop-shadow(0 6px 12px rgba(205,127,50,0.5));">🥉</div>';
      html += `<h3 style="color:#cd7f32; font-size:26px; margin:10px 0; text-shadow: 2px 2px 4px rgba(0,0,0,0.7); font-weight:700;">المركز الثالث</h3>`;
      html += `<div style="background:linear-gradient(135deg, rgba(205,127,50,0.25), rgba(205,127,50,0.12)); padding:18px 32px; border-radius:16px; margin-top:10px; border: 2px solid #cd7f32; box-shadow: 0 8px 20px rgba(205,127,50,0.3); backdrop-filter: blur(8px);">`;
      html += `<p style="font-size:24px; font-weight:800; color:#f4a460; margin:0; text-shadow: 2px 2px 4px rgba(0,0,0,0.7);">${third[0].winner}</p>`;
      html += '</div></div>';
      html += '</div>';
    }
    
    // إضافة معلومات النتائج
    html += '<div style="margin-top:40px; padding-top:25px; border-top: 2px solid rgba(255,255,255,0.25);">';
    html += `<p style="color:#fff; font-size:19px; margin:8px 0; font-weight:600; text-shadow: 1px 1px 3px rgba(0,0,0,0.7);">⚽ نتيجة المباراة النهائية: ${final[0].a} <span style="color:#ffd700; font-weight:800;">${final[0].sA}</span> - <span style="color:#ffd700; font-weight:800;">${final[0].sB}</span> ${final[0].b}</p>`;
    if (third && third.length > 0 && third[0].winner) {
      html += `<p style="color:#ddd; font-size:17px; margin:8px 0; font-weight:500; text-shadow: 1px 1px 3px rgba(0,0,0,0.7);">🥉 مباراة المركز الثالث: ${third[0].a} <span style="color:#cd7f32; font-weight:700;">${third[0].sA}</span> - <span style="color:#cd7f32; font-weight:700;">${third[0].sB}</span> ${third[0].b}</p>`;
    }
    html += '</div>';
    
    html += '</div>';
    
    // CSS Animation للكأس
    const style = document.createElement('style');
    style.textContent = `
      @keyframes trophy-glow {
        0%, 100% { 
          transform: scale(1) rotate(0deg);
          filter: drop-shadow(0 10px 20px rgba(255,215,0,0.6));
        }
        50% { 
          transform: scale(1.1) rotate(-5deg);
          filter: drop-shadow(0 15px 30px rgba(255,215,0,0.9));
        }
      }
    `;
    document.head.appendChild(style);
    
    card.innerHTML = html;
    host.appendChild(card);
  }
}

/* Audience render */
function renderAudience() {
  // groups
  const gHost = document.getElementById('audience-groups');
  if (!gHost) return;
  gHost.innerHTML = '';
  
  // عرض الفائزين في البداية
  renderWinners(gHost);

  Object.keys(state.groups).sort((a, b) => a - b).forEach(gi => {
    const g = state.groups[gi];
    const sorted = sortGroup(state.standings[gi] || []);
    const card = document.createElement('div'); card.className = 'card';
    let html = `<h3>المجموعة ${parseInt(gi) + 1}</h3><div class="table"><table><thead><tr>
      <th>الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th><th>له</th><th>عليه</th><th>فرق</th><th>نقاط</th><th>إنذار</th><th>طرد</th>
      </tr></thead><tbody>`;
    sorted.forEach(t => html += `<tr><td>${t.name}</td><td>${t.played}</td><td>${t.win}</td><td>${t.draw}</td><td>${t.lose}</td>
      <td>${t.gf}</td><td>${t.ga}</td><td>${t.gf - t.ga}</td><td><b>${t.pts}</b></td><td>${t.yellow}</td><td>${t.red}</td></tr>`);
    html += `</tbody></table></div><details style="margin-top:10px"><summary>عرض جدول المباريات</summary>`;
    const matches = state.matches[gi] || [];
    matches.forEach(m => html += `<div class="pair">${m.a} ${m.played ? '(' + m.sA + ':' + m.sB + ')' : '(لم تُسجَّل)'} <span style="margin-inline:8px">—</span> ${m.b}</div>`);
    html += `</details>`;
    card.innerHTML = html; gHost.appendChild(card);
  });

  // brackets
  const bHost = document.getElementById('audience-brackets');
  if (!bHost) return;
  bHost.innerHTML = '';
  const order = [['R2', 'الدور الثاني'], ['R3', 'الدور الثالث'], ['R4', 'الدور الرابع'], ['R5', 'الدور الخامس'], ['SF', 'نصف النهائي'], ['F', 'النهائي'], ['P3', 'مركز ثالث']];
  order.forEach(([k, label]) => {
    const list = state.knockout[k]; 
    if (!list || !list.length) return; // نخفي الأدوار الفاضية
    const card = document.createElement('div'); card.className = 'card';
    let html = `<h3>${label}</h3>`;
    list.forEach(p => html += `<div class="pair">${p.a} ${(p.sA === null ? '' : '(' + p.sA + ':' + p.sB + ')')} — ${p.b} ${p.winner ? `<span class="ok"> (فائز: ${p.winner})</span>` : ''}</div>`);
    card.innerHTML = html; bHost.appendChild(card);
  });
}

/* Organizer render */
function renderOrganizer() { renderTeamsList(); renderGroupsOrg(); renderBracketsOrg(); }

/* Reset all */
function resetAll() {
  if (!confirm('مسح كل البيانات؟')) return;
  state.teams = []; state.groups = {}; state.standings = {}; state.matches = {}; state.knockout = {};
  saveAll(); renderOrganizer(); renderAudience(); alert('تم المسح');
}

/* Init - Load data from Firestore */
loadFromFirestore().then(() => {
  renderTeamsList();
});