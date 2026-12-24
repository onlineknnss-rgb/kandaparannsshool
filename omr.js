/* OMR Examination System — ধাপ ১ (Realtime Database: omr/*) */
(function () {
    'use strict';
    const main = document.querySelector('#admin-dashboard-box main');
    const aside = document.querySelector('#admin-dashboard-box aside');
    if (!main || !aside || typeof firebase === 'undefined') return;

    const L = ['A', 'B', 'C', 'D', 'E'];
    const $ = id => document.getElementById(id);
    const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const db = () => firebase.database();
    const now = () => firebase.database.ServerValue.TIMESTAMP;
    const toast = (m, t) => showAdminToast(m, t);
    const clsName = k => (STU_CLASSES.find(c => c.key === k) || {}).label || k;
    const round = n => Math.round(n * 100) / 100;
    let exams = {}, keys = {}, log = {}, made = {}, scans = {}, students = {}, view = 'dash', draft = null, editId = '', busy = false, error = '', unsub = [];

    /* ---------- মেনু ও প্যানেল ---------- */
    const panel = document.createElement('div');
    panel.id = 'admin-tab-omr';
    panel.className = 'admin-tab-panel space-y-6 hidden';
    panel.innerHTML = `<h2 style="font-size:24px;font-weight:800">OMR Examination System</h2>
        <div class="o-tabs">
            <button type="button" class="o-btn" data-view="dash">OMR Dashboard</button>
            <button type="button" class="o-btn" data-view="exam">Create Examination</button>
            <button type="button" class="o-btn" data-view="sheet">OMR Sheet Generator</button>
            <button type="button" class="o-btn" data-view="key">Answer Key Manager</button>
            <button type="button" class="o-btn" data-view="scan">OMR Scanner</button>
        </div><div id="omr-body"></div>`;
    main.appendChild(panel);

    const nav = document.createElement('button');
    nav.type = 'button';
    nav.id = 'nav-omr';
    const sample = $('nav-rm') || aside.querySelector('.admin-nav-btn:last-of-type');
    nav.className = sample.className.replace(/bg-brand-500|text-white/g, '') + ' text-brand-100';
    nav.textContent = 'OMR';
    nav.addEventListener('click', () => { switchAdminTab('omr', nav); render(); });
    if ($('nav-rm')) $('nav-rm').after(nav); else aside.appendChild(nav);

    /* ---------- ডাটা ---------- */
    function listen() {
        unlisten();
        const on = (ref, set) => {
            const cb = ref.on('value', s => { set(s.val() || {}); error = ''; if (view === 'dash') render(); else if (view === 'exam' && !panel.contains(document.activeElement)) render(); },
                e => { console.error(e); error = 'OMR ডাটা পড়া যাচ্ছে না। Firebase Rules-এ "omr" যোগ করে পেজ রিফ্রেশ করুন।'; render(); });
            unsub.push(() => ref.off('value', cb));
        };
        on(db().ref('omr/exams'), v => exams = v);
        on(db().ref('omr/keys'), v => keys = v);
        on(db().ref('omr/generated'), v => made = v);
        on(db().ref('omr/results'), v => scans = v);
        on(db().ref('omr/audit').limitToLast(8), v => log = v);
        db().ref('students').once('value').then(s => { students = s.val() || {}; if (view === 'dash') render(); }).catch(e => console.error(e));
    }
    function unlisten() { unsub.forEach(f => f()); unsub = []; exams = {}; keys = {}; log = {}; students = {}; draft = null; editId = ''; }

    const stamp = () => ({ updatedAt: now(), updatedBy: fbAuth.currentUser.email || fbAuth.currentUser.uid });
    function auditEntry(updates, action, examId, detail) {
        updates['audit/' + db().ref('omr/audit').push().key] = { action, examId, detail: detail || '', uid: fbAuth.currentUser.uid, by: fbAuth.currentUser.email || '', at: now() };
    }
    async function write(updates, ok) {
        if (busy) return false;
        if (!fbAuth || !fbAuth.currentUser) { toast('আগে লগইন করুন', 'error'); return false; }
        busy = true;
        try { await db().ref('omr').update(updates); toast(ok); return true; }
        catch (e) { console.error(e); toast('সংরক্ষণ হয়নি। Firebase Rules ও ইন্টারনেট দেখুন।', 'error'); return false; }
        finally { busy = false; }
    }

    const sorted = () => Object.entries(exams).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
    const answered = (id) => {
        const e = exams[id], a = (keys[id] || {}).answers || '';
        let n = 0;
        for (let i = 0; i < e.totalQuestions; i++) if (L.slice(0, e.options).includes(a[i])) n++;
        return n;
    };
    const ready = id => answered(id) === exams[id].totalQuestions;

    /* ---------- স্ক্রিন ---------- */
    function render() {
        panel.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
        const body = $('omr-body');
        if (error) { body.innerHTML = `<div class="o-card" role="alert">${esc(error)}</div>`; return; }
        ({ dash: dashboard, exam: examView, key: keyView, sheet: b => OMRSheet.view(b, { exams, db, esc, toast, now, clsName }), scan: b => OMRScan.view(b, { exams, keys, db, esc, toast, now, clsName }) })[view](body);
    }

    function dashboard(body) {
        const list = sorted();
        const classes = [...new Set(list.map(x => x[1].classKey))];
        const candidates = classes.reduce((n, c) => n + Object.keys(students[c] || {}).length, 0);
        const stat = (t, n) => `<div class="o-card"><div class="o-muted">${t}</div><div class="o-num">${n}</div></div>`;
        const acts = Object.values(log).sort((a, b) => b.at - a.at);
        const names = { exam_create: 'পরীক্ষা তৈরি', exam_edit: 'পরীক্ষা সম্পাদনা', exam_delete: 'পরীক্ষা মুছে ফেলা', key_save: 'Answer Key সংরক্ষণ', result_approve: 'ফলাফল অনুমোদন' };
        body.innerHTML = `<div class="o-grid">
                ${stat('মোট পরীক্ষা', list.length)}
                ${stat('Answer Key সম্পূর্ণ', list.filter(x => ready(x[0])).length)}
                ${stat('পরীক্ষার শ্রেণিগুলোর শিক্ষার্থী', candidates)}
                ${stat('মোট OMR শিট তৈরি', Object.values(made).reduce((n, x) => n + x.count, 0))}
            </div>
            <div class="o-card o-muted">অনুমোদিত স্ক্যান ফলাফল: ${Object.values(scans).reduce((n, x) => n + Object.keys(x).length, 0)}</div>
            <div class="o-card"><h3>সর্বশেষ কার্যক্রম</h3>${acts.length ? acts.map(a => `<div class="o-q"><span>${esc(names[a.action] || a.action)}: ${esc(a.detail)}</span><span class="o-muted" style="margin-left:auto">${a.at ? new Date(a.at).toLocaleString('bn-BD') : ''}</span></div>`).join('') : '<p class="o-muted">এখনো কোনো কার্যক্রম নেই।</p>'}</div>`;
    }

    function examView(body) {
        const e = exams[editId] || { year: new Date().getFullYear(), classKey: 'c6', totalQuestions: 30, marksPerQuestion: 1, negativeMarks: 0, options: 4 };
        const f = (id, label, val, type, attr) => `<label>${label}<input id="o-${id}" type="${type || 'text'}" value="${esc(val)}" ${attr || ''}></label>`;
        body.innerHTML = `<form class="o-card" id="o-form" novalidate>
            <h3>${editId ? 'পরীক্ষা সম্পাদনা' : 'নতুন পরীক্ষা'}</h3>
            <div class="o-grid">
                ${f('name', 'Examination Name', e.name || '')}
                ${f('year', 'Academic Year', e.year, 'number')}
                <label>Class<select id="o-class">${STU_CLASSES.map(c => `<option value="${c.key}" ${c.key === e.classKey ? 'selected' : ''}>${c.label}</option>`).join('')}</select></label>
                ${f('subject', 'Subject', e.subject || '')}
                ${f('date', 'Exam Date', e.date || '', 'date')}
                ${f('total', 'Total Questions (১–২০০)', e.totalQuestions, 'number', 'min="1" max="200"')}
                ${f('mpq', 'Marks Per Question', e.marksPerQuestion, 'number', 'min="0" step="0.25"')}
                ${f('full', 'Full Marks (স্বয়ংক্রিয়)', '', 'number', 'readonly')}
                ${f('neg', 'Negative Marks (প্রতি ভুলে)', e.negativeMarks, 'number', 'min="0" step="0.05"')}
                <label>Number of Options<select id="o-options"><option value="4" ${e.options == 4 ? 'selected' : ''}>4 (A–D)</option><option value="5" ${e.options == 5 ? 'selected' : ''}>5 (A–E)</option></select></label>
            </div>
            <label style="margin-top:12px">Instructions<textarea id="o-inst" rows="3">${esc(e.instructions || '')}</textarea></label>
            <div class="o-row" style="margin-top:12px"><button class="o-btn pri" type="submit">${editId ? 'পরিবর্তন সংরক্ষণ' : 'পরীক্ষা তৈরি করুন'}</button>${editId ? '<button type="button" class="o-btn" data-act="cancel">বাতিল</button>' : ''}</div>
        </form>
        <div class="o-card"><h3>পরীক্ষার তালিকা</h3>${sorted().map(([id, x]) => `<div style="padding:10px 0;border-bottom:1px solid var(--bd-border,#e2e8f0)">
            <b>${esc(x.name)}</b> — ${esc(clsName(x.classKey))}, ${esc(x.subject)}
            <div class="o-muted">${esc(x.date)} · ${x.totalQuestions} প্রশ্ন · পূর্ণমান ${x.fullMarks} · ${x.options} অপশন · ${ready(id) ? 'Answer Key সম্পূর্ণ' : 'Answer Key অসম্পূর্ণ'}</div>
            <div class="o-muted">ID: ${esc(id)}</div>
            <div class="o-row" style="margin-top:6px"><button type="button" class="o-btn" data-act="key" data-id="${id}">Answer Key</button><button type="button" class="o-btn" data-act="edit" data-id="${id}">এডিট</button><button type="button" class="o-btn del" data-act="del" data-id="${id}">ডিলিট</button></div>
        </div>`).join('') || '<p class="o-muted">কোনো পরীক্ষা তৈরি হয়নি।</p>'}</div>`;
        const full = () => {
            const old = (keys[editId] || {}).marks || {};
            let s = 0;
            for (let q = 1; q <= Math.min(200, +$('o-total').value || 0); q++) s += old['q' + q] != null ? old['q' + q] : (+$('o-mpq').value || 0);
            $('o-full').value = round(s);
        };
        $('o-total').oninput = $('o-mpq').oninput = full;
        full();
        $('o-form').onsubmit = saveExam;
    }

    async function saveExam(ev) {
        ev.preventDefault();
        const v = i => $('o-' + i).value.trim();
        const x = {
            name: v('name'), year: Number(v('year')), classKey: v('class'), subject: v('subject'), date: v('date'),
            totalQuestions: Number(v('total')), marksPerQuestion: Number(v('mpq')), fullMarks: Number(v('full')),
            negativeMarks: Number(v('neg') || 0), options: Number(v('options')), instructions: v('inst')
        };
        if (!x.name || !x.subject || !x.date || !(x.year > 2000)) return toast('নাম, বছর, বিষয় ও তারিখ দিন', 'warn');
        if (!Number.isInteger(x.totalQuestions) || x.totalQuestions < 1 || x.totalQuestions > 200) return toast('প্রশ্নসংখ্যা ১ থেকে ২০০ দিন', 'warn');
        if (!(x.marksPerQuestion > 0) || x.negativeMarks < 0) return toast('নম্বর সঠিকভাবে দিন', 'warn');
        const id = editId || db().ref('omr/exams').push().key, old = exams[editId];
        if (old && keys[id] && (old.totalQuestions !== x.totalQuestions || old.options !== x.options) && !confirm('প্রশ্ন বা অপশন সংখ্যা বদলালে Answer Key আবার যাচাই করতে হবে। সংরক্ষণ করবেন?')) return;
        const updates = {};
        updates['exams/' + id] = Object.assign(x, stamp(), { id, createdAt: old ? old.createdAt : now(), createdBy: old ? old.createdBy : (fbAuth.currentUser && fbAuth.currentUser.email) || '' });
        if (!fbAuth.currentUser) return toast('আগে লগইন করুন', 'error');
        auditEntry(updates, old ? 'exam_edit' : 'exam_create', id, x.name);
        if (await write(updates, 'পরীক্ষা সংরক্ষিত হয়েছে')) { editId = ''; document.activeElement.blur(); render(); }
    }

    /* ---------- Answer Key ---------- */
    function openKey(id) {
        const k = keys[id] || {}, e = exams[id];
        if (!e) { draft = null; return; }
        const a = Array.from({ length: e.totalQuestions }, (_, i) => L.slice(0, e.options).includes((k.answers || '')[i]) ? k.answers[i] : '-');
        draft = { id, a, marks: Object.assign({}, k.marks), neg: k.negativeMarks != null ? k.negativeMarks : e.negativeMarks, unans: k.unansweredMarks || 0, version: k.version || 0 };
    }

    function keyView(body) {
        const list = sorted();
        if (!list.length) { body.innerHTML = '<div class="o-card o-muted">আগে একটি পরীক্ষা তৈরি করুন।</div>'; return; }
        if (!draft || !exams[draft.id]) openKey(list[0][0]);
        const e = exams[draft.id];
        body.innerHTML = `<div class="o-card">
                <label>পরীক্ষা<select id="o-pick">${list.map(([id, x]) => `<option value="${id}" ${id === draft.id ? 'selected' : ''}>${esc(x.name)} — ${esc(clsName(x.classKey))}, ${esc(x.subject)}</option>`).join('')}</select></label>
                <div class="o-grid" style="margin-top:12px">
                    <label>Negative Marks<input id="o-kneg" type="number" min="0" step="0.05" value="${draft.neg}"></label>
                    <label>Unanswered Marks<input id="o-kun" type="number" step="0.05" value="${draft.unans}"></label>
                </div>
                <label style="margin-top:12px">Bulk Answer Entry<textarea id="o-bulk" rows="3" placeholder="ABCDA... অথবা 1:A 2:C 15:B"></textarea></label>
                <button type="button" class="o-btn" data-act="bulk" style="margin-top:8px">উত্তর বসান</button>
            </div>
            <div class="o-card"><h3>সঠিক উত্তর ও প্রশ্নভিত্তিক নম্বর</h3><p class="o-muted">নম্বরের ঘর খালি থাকলে ${e.marksPerQuestion} ধরা হবে।</p>
                <div class="o-qs">${draft.a.map((ans, i) => `<div class="o-q"><b>${i + 1}</b>${L.slice(0, e.options).map(o => `<button type="button" class="o-opt" data-q="${i}" data-o="${o}" aria-pressed="${ans === o}">${o}</button>`).join('')}<input type="number" min="0" step="0.25" data-m="${i + 1}" aria-label="প্রশ্ন ${i + 1} এর নম্বর" placeholder="${e.marksPerQuestion}" value="${draft.marks['q' + (i + 1)] != null ? draft.marks['q' + (i + 1)] : ''}"></div>`).join('')}</div>
            </div>
            <div class="o-card"><h3>Preview</h3><div class="o-preview" id="o-prev"></div>
                <button type="button" class="o-btn pri" data-act="savekey" style="margin-top:10px">Answer Key সংরক্ষণ</button></div>`;
        $('o-pick').onchange = ev => { openKey(ev.target.value); render(); };
        preview();
    }

    function preview() {
        const e = exams[draft.id];
        let full = 0;
        draft.a.forEach((_, i) => { const m = draft.marks['q' + (i + 1)]; full += m != null ? m : e.marksPerQuestion; });
        $('o-prev').textContent = draft.a.map((a, i) => (i + 1) + '-' + a).join('  ') + `  |  পূরণ হয়েছে ${draft.a.filter(a => a !== '-').length}/${e.totalQuestions}, পূর্ণমান ${round(full)}`;
    }

    function bulk() {
        const e = exams[draft.id], ok = L.slice(0, e.options);
        const text = $('o-bulk').value.toUpperCase().replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[কখগঘঙ]/g, c => L['কখগঘঙ'.indexOf(c)]);
        const next = draft.a.slice();
        if (/\d/.test(text)) {
            const re = /(\d+)\s*[:.=\-)]?\s*([A-E])/g;
            if (text.replace(re, '').replace(/[\s,;|।]/g, '')) return toast('লেখার ধরন বোঝা যায়নি। যেমন: 1:A 2:C', 'warn');
            for (const m of text.matchAll(re)) {
                if (+m[1] < 1 || +m[1] > e.totalQuestions || !ok.includes(m[2])) return toast('ভুল প্রশ্ন নম্বর বা অপশন: ' + m[0], 'warn');
                next[m[1] - 1] = m[2];
            }
        } else {
            const s = text.replace(/[\s,;|।]/g, '');
            if (!s || s.length > e.totalQuestions || [...s].some(c => !ok.includes(c))) return toast('উত্তর সংখ্যা বা অপশন ঠিক নেই', 'warn');
            [...s].forEach((c, i) => next[i] = c);
        }
        draft.a = next;
        render();
    }

    async function saveKey() {
        const e = exams[draft.id], done = draft.a.filter(a => a !== '-').length;
        if (draft.neg < 0) return toast('Negative Marks ০ বা বেশি দিন', 'warn');
        if (Object.values(draft.marks).some(m => !(m >= 0))) return toast('প্রশ্নের নম্বর ০ বা বেশি দিন', 'warn');
        if (done < e.totalQuestions && !confirm(`${e.totalQuestions - done}টি প্রশ্নের উত্তর বাকি। খসড়া হিসেবে সংরক্ষণ করবেন?`)) return;
        if (draft.version && !confirm('আগের Answer Key পরিবর্তন হবে। নিশ্চিত?')) return;
        if (!fbAuth.currentUser) return toast('আগে লগইন করুন', 'error');
        const marks = {};
        let full = 0;
        for (let q = 1; q <= e.totalQuestions; q++) {
            const m = draft.marks['q' + q];
            if (m != null) marks['q' + q] = m;
            full += m != null ? m : e.marksPerQuestion;
        }
        const updates = {}, version = draft.version + 1;
        updates['keys/' + draft.id] = Object.assign({ examId: draft.id, answers: draft.a.join(''), marks, negativeMarks: draft.neg, unansweredMarks: draft.unans, version, createdAt: (keys[draft.id] || {}).createdAt || now() }, stamp());
        updates['exams/' + draft.id + '/fullMarks'] = round(full);
        auditEntry(updates, 'key_save', draft.id, `${e.name} (সংস্করণ ${version})`);
        if (await write(updates, 'Answer Key সংরক্ষিত হয়েছে')) draft.version = version;
    }

    /* ---------- ইভেন্ট ---------- */
    panel.addEventListener('click', async ev => {
        const b = ev.target.closest('button');
        if (!b) return;
        const { view: v, act, id, q, o, } = b.dataset;
        if (v) { view = v; editId = ''; render(); }
        else if (o) {
            draft.a[q] = draft.a[q] === o ? '-' : o;
            b.parentNode.querySelectorAll('.o-opt').forEach(x => x.setAttribute('aria-pressed', x.dataset.o === draft.a[q]));
            preview();
        }
        else if (act === 'key') { view = 'key'; openKey(id); render(); }
        else if (act === 'edit') { editId = id; render(); main.scrollTop = 0; }
        else if (act === 'cancel') { editId = ''; render(); }
        else if (act === 'bulk') bulk();
        else if (act === 'savekey') saveKey();
        else if (act === 'del' && confirm(`"${exams[id].name}" ও এর Answer Key মুছে যাবে। নিশ্চিত?`)) {
            if (!fbAuth.currentUser) return toast('আগে লগইন করুন', 'error');
            const updates = { ['exams/' + id]: null, ['keys/' + id]: null };
            auditEntry(updates, 'exam_delete', id, exams[id].name);
            if (await write(updates, 'পরীক্ষা মুছে ফেলা হয়েছে')) { if (editId === id) editId = ''; draft = null; render(); }
        }
    });
    panel.addEventListener('input', ev => {
        const t = ev.target;
        if (!draft || view !== 'key') return;
        if (t.dataset.m) { if (t.value === '') delete draft.marks['q' + t.dataset.m]; else draft.marks['q' + t.dataset.m] = Number(t.value); preview(); }
        if (t.id === 'o-kneg') draft.neg = Number(t.value);
        if (t.id === 'o-kun') draft.unans = Number(t.value);
    });

    fbAuth.onAuthStateChanged(u => u ? listen() : unlisten());
})();
