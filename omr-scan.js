/* OMR স্ক্যানার: মার্কার শনাক্ত → perspective ঠিক → বৃত্ত পড়া → যাচাই → অনুমোদন */
(function () {
    'use strict';
    const L = 'ABCDE';

    function markers(gray, w, h) {
        const S = new Float64Array((w + 1) * (h + 1));
        for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += gray[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
        const d = new Uint8Array(w * h), k = Math.round(w / 16);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const a = Math.max(0, x - k), b = Math.min(w, x + k), c = Math.max(0, y - k), e = Math.min(h, y + k);
            const mean = (S[e * (w + 1) + b] - S[c * (w + 1) + b] - S[e * (w + 1) + a] + S[c * (w + 1) + a]) / ((b - a) * (e - c));
            d[y * w + x] = gray[y * w + x] < mean * 0.62 ? 1 : 0;
        }
        const found = [], min = (w * 0.012) ** 2, max = (w * 0.08) ** 2;
        for (let i = 0; i < w * h; i++) {
            if (!d[i]) continue;
            const stack = [i]; d[i] = 0;
            let n = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
            while (stack.length) {
                const p = stack.pop(), x = p % w, y = (p - x) / w;
                n++; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
                for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && d[q]) { d[q] = 0; stack.push(q); }
            }
            const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
            if (n > min && n < max && bw / bh > 0.6 && bw / bh < 1.65 && n / (bw * bh) > 0.6) found.push({ x: sx / n, y: sy / n, n });
        }
        return found;
    }

    function homography(src, dst) {
        const A = [];
        src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
        for (let c = 0; c < 8; c++) {
            let p = c;
            for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
            [A[c], A[p]] = [A[p], A[c]];
            for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j < 9; j++) A[r][j] -= f * A[c][j]; }
        }
        const m = A.map((r, i) => r[8] / r[i]);
        return (x, y) => { const z = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z]; };
    }

    function read(img, total, options) {
        const { data, width: w, height: h } = img, gray = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) gray[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
        let c = markers(gray, w, h).sort((a, b) => b.n - a.n);
        if (c.length < 4) throw new Error('চার কোণার মার্কার পাওয়া যায়নি। পুরো পৃষ্ঠা রেখে আলোতে ছবি তুলুন।');
        c = c.filter(p => p.n > c[3].n * 0.55);
        const pick = f => c.reduce((a, b) => f(b) < f(a) ? b : a);
        const quad = [pick(p => p.x + p.y), pick(p => p.y - p.x), pick(p => -p.x - p.y), pick(p => p.x - p.y)].map(p => [p.x, p.y]);
        const lay = OMRSheet.layout(total, options);
        const at = (x, y) => x >= 0 && y >= 0 && x < w - 1 && y < h - 1 ? gray[Math.round(y) * w + Math.round(x)] : 255;
        // কেন্দ্র (cx,cy) ঘিরে কাগজের উজ্জ্বলতার তুলনায় কতটা অংশ কালো
        const fill = (H, cx, cy, r) => {
            const around = [], inside = [];
            for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
                around.push(at(...H(cx + i * r / 5, cy + j * r / 5)));
                if (i * i + j * j <= 100) inside.push(at(...H(cx + i * r * 0.072, cy + j * r * 0.072)));
            }
            const paper = around.sort((a, b) => a - b)[Math.floor(around.length * 0.9)];
            return inside.filter(v => v < paper * 0.55).length / inside.length;
        };
        const corners = [[10, 10], [200, 10], [200, 287], [10, 287]];
        let H = null, best = 0.6;
        for (let k = 0; k < 4; k++) {
            const T = homography(corners, corners.map((_, i) => quad[(i + k) % 4]));
            const score = fill(T, 20, 10, 2);
            if (score > best) { best = score; H = T; }
        }
        if (!H) throw new Error('শিটের দিক বোঝা যায়নি। সোজা করে আবার ছবি তুলুন।');
        const classify = (bubbles, r) => {
            const v = bubbles.map(b => fill(H, b.x, b.y, r)), on = v.map((x, i) => x >= 0.5 ? i : -1).filter(i => i >= 0);
            const unsure = v.some(x => x > 0.22 && x < 0.5);
            return { pick: on.length === 1 ? on[0] : -1, multi: on.length > 1, unsure };
        };
        const answers = lay.questions.map(q => classify(q.bubbles, lay.r));
        const digits = lay.roll.map(col => classify(col, 2));
        const roll = digits.every(d => d.pick >= 0 && !d.unsure) ? Number(digits.map(d => d.pick).join('')) : null;
        return { H, lay, answers, roll };
    }

    function score(exam, key, chosen) {
        const r = { correct: 0, wrong: 0, blank: 0, multiple: 0, marks: 0, full: 0 };
        for (let i = 0; i < exam.totalQuestions; i++) {
            const m = (key.marks || {})['q' + (i + 1)] ?? exam.marksPerQuestion, a = chosen[i];
            r.full += m;
            if (a === '-') { r.blank++; r.marks += key.unansweredMarks || 0; }
            else if (a === key.answers[i]) { r.correct++; r.marks += m; }
            else { a === '*' ? r.multiple++ : r.wrong++; r.marks -= key.negativeMarks || 0; }
        }
        r.marks = Math.round(r.marks * 100) / 100;
        r.full = Math.round(r.full * 100) / 100;
        r.percentage = r.full ? Math.round(r.marks / r.full * 10000) / 100 : 0;
        return r;
    }

    let queue = [], examId = '';

    function view(body, ctx) {
        const { exams, keys, db, esc, toast, now, clsName } = ctx;
        const list = Object.values(exams).filter(e => (keys[e.id] || {}).answers && !keys[e.id].answers.slice(0, e.totalQuestions).includes('-') && keys[e.id].answers.length === e.totalQuestions);
        if (!list.length) { body.innerHTML = '<div class="o-card o-muted">আগে একটি পরীক্ষার Answer Key সম্পূর্ণ করুন।</div>'; return; }
        if (!list.some(e => e.id === examId)) examId = list[0].id;
        body.innerHTML = `<div class="o-card" id="oc-drop">
            <label>পরীক্ষা<select id="oc-exam">${list.map(e => `<option value="${esc(e.id)}" ${e.id === examId ? 'selected' : ''}>${esc(e.name)} — ${esc(clsName(e.classKey))}, ${esc(e.subject)}</option>`).join('')}</select></label>
            <label style="margin-top:12px">OMR ছবি (JPG/PNG, একাধিক দেওয়া যাবে)<input id="oc-file" type="file" accept="image/jpeg,image/png" multiple></label>
            <div class="o-row" id="oc-queue" style="margin-top:10px"></div></div><div id="oc-work"></div>`;
        const $ = id => body.querySelector('#' + id);
        const chips = () => {
            $('oc-queue').innerHTML = queue.map((f, i) => `<span class="o-row"><button type="button" class="o-btn" data-open="${i}">${esc(f.name)}${f.saved ? ' (সংরক্ষিত)' : ''}</button><button type="button" class="o-btn del" data-rm="${i}">সরান</button></span>`).join('');
        };
        const add = files => { const n = queue.length; queue.push(...[...files].filter(f => /^image\/(jpeg|png)$/.test(f.type))); chips(); if (queue.length > n) open(queue[n]); };
        $('oc-file').onchange = e => { add(e.target.files); e.target.value = ''; };
        $('oc-drop').ondragover = e => e.preventDefault();
        $('oc-drop').ondrop = e => { e.preventDefault(); add(e.dataTransfer.files); };
        $('oc-exam').onchange = e => { examId = e.target.value; $('oc-work').replaceChildren(); };
        $('oc-queue').onclick = e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.open) open(queue[b.dataset.open]);
            else { queue.splice(b.dataset.rm, 1); $('oc-work').replaceChildren(); chips(); }
        };
        chips();

        let job = 0;
        async function open(file) {
            const mine = ++job, work = $('oc-work');
            work.innerHTML = '<div class="o-card" role="status">স্ক্যান হচ্ছে...</div>';
            await new Promise(r => setTimeout(r, 60));
            try {
                const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
                const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
                const cv = document.createElement('canvas');
                cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
                const g = cv.getContext('2d', { willReadFrequently: true });
                g.drawImage(bmp, 0, 0, cv.width, cv.height);
                const pixels = g.getImageData(0, 0, cv.width, cv.height);
                let qr = null;
                try {
                    await pdfLoadScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', () => window.jsQR);
                    const code = window.jsQR(pixels.data, cv.width, cv.height);
                    const p = code && code.data.split('|');
                    if (p && p[0] === 'KNSSOMR') qr = { version: +p[1], examId: p[2], total: +p[3], options: +p[4], studentId: p[5], sheetId: p[6] };
                } catch (e) { console.warn('QR', e); }
                const exam = exams[examId], key = keys[examId];
                if (qr && qr.examId !== examId) throw new Error('এই শিট অন্য পরীক্ষার। সঠিক পরীক্ষা বেছে নিন।');
                if (qr && (qr.version !== OMRSheet.VERSION || qr.total !== exam.totalQuestions || qr.options !== exam.options)) throw new Error('শিটের টেমপ্লেট পরীক্ষার সঙ্গে মিলছে না। শিট আবার তৈরি করুন।');
                const res = read(pixels, exam.totalQuestions, exam.options);
                const students = (await db().ref('students/' + exam.classKey).once('value')).val() || {};
                if (mine !== job) return;
                review(file, cv, res, qr, exam, key, students);
            } catch (e) {
                console.error(e);
                if (mine === job) work.innerHTML = `<div class="o-card" role="alert">${esc(e.message)}</div>`;
            }
        }

        function review(file, cv, res, qr, exam, key, students) {
            const detected = res.answers.map(a => a.multi ? '*' : a.pick < 0 ? '-' : L[a.pick]).join('');
            const chosen = detected.split(''), flag = res.answers.map(a => a.unsure || a.multi);
            const sts = Object.entries(students).sort((a, b) => a[1].roll - b[1].roll);
            let matches = qr && students[qr.studentId] ? [qr.studentId] : sts.filter(([, s]) => res.roll != null && Number(s.roll) === res.roll).map(x => x[0]);
            const sel = matches.length === 1 ? matches[0] : '';
            const g = cv.getContext('2d');
            g.lineWidth = 3;
            res.answers.forEach((a, i) => res.lay.questions[i].bubbles.forEach((b, o) => {
                if (!flag[i] && a.pick !== o) return;
                g.strokeStyle = flag[i] ? '#f59e0b' : L[o] === key.answers[i] ? '#059669' : '#dc2626';
                const [x, y] = res.H(b.x, b.y), [ex] = res.H(b.x + res.lay.r, b.y);
                g.beginPath(); g.arc(x, y, Math.abs(ex - x) + 2, 0, 7); g.stroke();
            }));
            $('oc-work').innerHTML = `<div class="o-scan"><div class="o-card" id="oc-img"></div><div class="o-card">
                <label>শিক্ষার্থী (পড়া রোল: ${res.roll ?? 'পড়া যায়নি'})<select id="oc-st"><option value="">— বেছে নিন —</option>${sts.map(([id, s]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(s.roll)} · ${esc(s.name)} ${esc(s.section || '')}</option>`).join('')}</select></label>
                <p class="o-muted">${qr ? 'QR যাচাই হয়েছে' : 'QR পড়া যায়নি, পরীক্ষা ও শিক্ষার্থী মিলিয়ে নিন'} · যাচাই দরকার ${flag.filter(Boolean).length}টি প্রশ্ন</p>
                <h3 id="oc-sum" style="margin-top:10px"></h3>
                <div class="o-list">${chosen.map((a, i) => `<div class="o-q ${flag[i] ? 'flag' : ''}"><b>${i + 1}</b>${L.slice(0, exam.options).split('').map(o => `<button type="button" class="o-opt" data-i="${i}" data-o="${o}" aria-pressed="${a === o}">${o}</button>`).join('')}<span class="o-muted" data-s="${i}" style="margin-left:auto"></span></div>`).join('')}</div>
                <label class="o-row" style="margin:12px 0"><input type="checkbox" id="oc-ok"> ছবির সঙ্গে মিলিয়ে দেখেছি</label>
                <button type="button" class="o-btn pri" id="oc-save">Approve & Save Result</button></div></div>`;
            $('oc-img').appendChild(cv);
            const update = () => {
                const r = score(exam, key, chosen);
                $('oc-sum').textContent = `নম্বর ${r.marks}/${r.full} (${r.percentage}%) · সঠিক ${r.correct}, ভুল ${r.wrong}, ফাঁকা ${r.blank}, একাধিক ${r.multiple}`;
                chosen.forEach((a, i) => body.querySelector(`[data-s="${i}"]`).textContent = `${a === '*' ? 'একাধিক' : a === '-' ? 'ফাঁকা' : a === key.answers[i] ? 'সঠিক' : 'ভুল'} (${key.answers[i]})`);
            };
            update();
            body.querySelector('.o-list').onclick = e => {
                const b = e.target.closest('.o-opt');
                if (!b) return;
                e.stopPropagation();
                const i = +b.dataset.i;
                chosen[i] = chosen[i] === b.dataset.o ? '-' : b.dataset.o;
                b.parentNode.querySelectorAll('.o-opt').forEach(x => x.setAttribute('aria-pressed', x.dataset.o === chosen[i]));
                $('oc-ok').checked = false;
                update();
            };
            $('oc-save').onclick = async () => {
                const sid = $('oc-st').value, btn = $('oc-save');
                if (!sid) return toast('শিক্ষার্থী বেছে নিন', 'warn');
                if (!$('oc-ok').checked) return toast('আগে মিলিয়ে দেখে টিক দিন', 'warn');
                btn.disabled = true;
                try {
                    const who = fbAuth.currentUser.email || fbAuth.currentUser.uid, st = students[sid];
                    const record = Object.assign(score(exam, key, chosen), {
                        id: sid, examId: exam.id, classKey: exam.classKey, roll: st.roll, name: st.name,
                        sheetId: qr ? qr.sheetId : '', detected, answers: chosen.join(''), keyVersion: key.version,
                        createdAt: now(), updatedAt: now(), approvedBy: who
                    });
                    const done = await db().ref(`omr/results/${exam.id}/${sid}`).transaction(old => old ? undefined : record, undefined, false);
                    if (!done.committed) throw new Error('এই শিক্ষার্থীর ফলাফল আগেই সংরক্ষিত আছে।');
                    db().ref('omr/audit').push({ action: 'result_approve', examId: exam.id, detail: `${st.name}${detected !== record.answers ? ' (সংশোধিত)' : ''}`, by: who, at: now() }).catch(e => console.error(e));
                    file.saved = true; chips(); toast('ফলাফল সংরক্ষিত হয়েছে');
                } catch (e) { console.error(e); toast(e.message, 'error'); btn.disabled = false; }
            };
        }
    }
    window.OMRScan = { read, score, view };
})();
