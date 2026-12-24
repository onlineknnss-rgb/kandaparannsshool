/* OMR শিট জেনারেটর — টেমপ্লেট সংস্করণ ১ (সব মাপ mm-এ; স্ক্যানারও এই layout() ব্যবহার করবে) */
(function () {
    'use strict';
    const VERSION = 1, PX = 200 / 25.4, MAX = 150, L = 'ABCDE';

    function layout(total, options) {
        const cols = total <= 25 ? 1 : total <= 60 ? 2 : total <= 105 ? 3 : total <= 160 ? 4 : 5;
        const rows = Math.ceil(total / cols), pitch = Math.min(8, 170 / rows), r = Math.min(2.4, pitch * 0.4);
        const colW = 182 / cols, step = Math.min(8, (colW - 9) / options), x0 = cols === 1 ? 75 : 14;
        const questions = Array.from({ length: total }, (_, i) => {
            const x = x0 + Math.floor(i / rows) * colW, y = 110 + (i % rows) * pitch;
            return { q: i + 1, x, y, bubbles: Array.from({ length: options }, (_, o) => ({ x: x + 10 + o * step, y })) };
        });
        const roll = [0, 1, 2].map(d => Array.from({ length: 10 }, (_, n) => ({ x: 141 + d * 7, y: 54 + n * 4.8 })));
        return { version: VERSION, markers: [[10, 10], [200, 10], [10, 287], [200, 287]], markerSize: 7, orient: [20, 10, 4], r, roll, questions };
    }

    const loadImg = src => new Promise(ok => {
        if (!src) return ok(null);
        const i = new Image();
        if (!src.startsWith('data:')) i.crossOrigin = 'anonymous';
        i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src;
    });

    function draw(exam, st, sheetId, logo, cls) {
        const c = document.createElement('canvas');
        c.width = Math.round(210 * PX); c.height = Math.round(297 * PX);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.scale(PX, PX);
        g.fillStyle = g.strokeStyle = '#000';
        const lay = layout(exam.totalQuestions, exam.options);
        const text = (t, x, y, size, o = {}) => {
            g.font = `${o.bold ? 700 : 400} ${size}px Inter, Kalpurush, sans-serif`;
            g.textAlign = o.align || 'left'; g.textBaseline = 'middle';
            g.fillText(String(t), x, y, o.max);
        };
        const circle = (x, y, r, label, fill) => {
            g.lineWidth = 0.25; g.strokeStyle = '#333';
            g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
            if (fill) { g.fillStyle = '#000'; g.fill(); return; }
            g.fillStyle = '#999'; text(label, x, y + 0.1, r * 1.15, { align: 'center' }); g.fillStyle = '#000';
        };
        const square = (x, y, s) => g.fillRect(x - s / 2, y - s / 2, s, s);
        lay.markers.forEach(m => square(m[0], m[1], lay.markerSize));
        square(...lay.orient);

        const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); g.fillStyle = '#000'; };
        box(34, 13.5, 130, 26, '#14284b');
        if (logo) g.drawImage(logo, 14, 16, 18, 18);
        g.fillStyle = '#fff';
        text('Kandapara Nurunnessa Secondary School', 99, 19.5, 5.2, { bold: true, align: 'center', max: 124 });
        text(exam.name, 99, 27, 4.2, { bold: true, align: 'center', max: 124 });
        text(`Class: ${cls}  •  Subject: ${exam.subject}  •  Date: ${exam.date}`, 99, 34, 3.3, { align: 'center', max: 124 });
        g.fillStyle = '#000';
        text('OMR ANSWER SHEET', 99, 42.4, 3, { bold: true, align: 'center' });
        [['Questions', exam.totalQuestions], ['Full Marks', exam.fullMarks], ['Per Question', exam.marksPerQuestion], ['Negative', exam.negativeMarks]].forEach(([k, v], i) => {
            const y = 50 + i * 11;
            box(166, y, 31, 10, '#eef1f7');
            text(k, 181.5, y + 3, 2.5, { align: 'center' });
            text(v, 181.5, y + 7.2, 3.8, { bold: true, align: 'center' });
        });

        const q = qrcode(0, 'M');
        q.addData(['KNSSOMR', VERSION, exam.id, exam.totalQuestions, exam.options, st ? st.id : '-', sheetId].join('|'));
        q.make();
        const n = q.getModuleCount(), m = 28 / n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(168 + x * m, 16 + y * m, m + 0.03, m + 0.03);

        [['Name', st && st.name], ['Roll', st && st.roll], ['Section', st && st.section], ['Reg. No (optional)', st && st.regNo]].forEach(([k, v], i) => {
            const y = 48 + i * 10;
            text(k + ':', 14, y, 3.5, { bold: true });
            if (v) text(v, 50, y, 4, { max: 75 });
            g.fillRect(49, y + 3, 78, 0.2);
        });
        text('Use a black or blue ball pen.  সঠিক:', 14, 89, 3);
        circle(70, 89, 2, '', true);
        text('ভুল:', 78, 89, 3);
        [87, 95, 103].forEach((x, i) => {
            circle(x, 89, 2, '');
            text(['✓', '✕', '•'][i], x, 89, 4, { align: 'center', bold: true });
        });
        text(exam.instructions || 'বৃত্ত সম্পূর্ণ ভরাট করুন। একাধিক উত্তর ভরাট করা যাবে না।', 14, 95, 3.3, { max: 116 });
        text(`Total: ${exam.totalQuestions}   Full Marks: ${exam.fullMarks}   Sheet: ${sheetId}   v${VERSION}`, 14, 101, 2.8, { max: 120 });

        const digits = st && st.roll != null && st.roll <= 999 ? String(st.roll).padStart(3, '0') : '';
        text('ROLL', 148, 45, 3.5, { bold: true, align: 'center' });
        lay.roll.forEach((col, d) => col.forEach((b, v) => circle(b.x, b.y, 2, v, digits[d] === String(v))));

        const colW = 182 / Math.ceil(exam.totalQuestions / lay.questions.filter(x => x.x === lay.questions[0].x).length);
        lay.questions.forEach((qn, i) => {
            const h = lay.questions[1] ? lay.questions[1].y - lay.questions[0].y : 8;
            if (i % 10 < 5) box(qn.x, qn.y - h / 2, Math.min(colW - 2, 11 + exam.options * 8), h, '#eef1f7');
            text(qn.q, qn.x + 6, qn.y, Math.min(3.2, lay.r * 1.7), { align: 'right', bold: true });
            qn.bubbles.forEach((b, o) => circle(b.x, b.y, lay.r, L[o]));
        });
        text('Student Signature: ______________', 24, 285.5, 3);
        text('Invigilator Signature: ______________', 186, 285.5, 3, { align: 'right' });
        return c;
    }

    function view(body, ctx) {
        const { exams, db, esc, toast, now, clsName } = ctx;
        const list = Object.values(exams).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (!list.length) { body.innerHTML = '<div class="o-card o-muted">আগে একটি পরীক্ষা তৈরি করুন।</div>'; return; }
        body.innerHTML = `<div class="o-card">
            <label>পরীক্ষা<select id="os-exam">${list.map(e => `<option value="${esc(e.id)}">${esc(e.name)} — ${esc(clsName(e.classKey))}, ${esc(e.subject)}</option>`).join('')}</select></label>
            <div class="o-grid" style="margin-top:12px">
                <label>কাদের জন্য<select id="os-mode"><option value="class">শ্রেণির শিক্ষার্থী</option><option value="blank">ফাঁকা শিট</option></select></label>
                <label>রোল (খালি = সবাই)<input id="os-rolls" placeholder="1-20, 25"></label>
                <label>ফাঁকা শিট কয়টি<input id="os-copies" type="number" min="1" max="${MAX}" value="1"></label>
            </div>
            <div class="o-row" style="margin-top:12px"><button type="button" class="o-btn" id="os-prev">প্রিভিউ</button><button type="button" class="o-btn pri" id="os-pdf">PDF ডাউনলোড</button><button type="button" class="o-btn" id="os-print">প্রিন্ট</button></div>
            <p class="o-muted" id="os-status" role="status">প্রিন্টের সময় Scale "100%" বা "Actual size" রাখুন।</p></div>
            <div id="os-out"></div>`;
        const $ = id => body.querySelector('#' + id);
        let running = false;

        async function targets(e) {
            if ($('os-mode').value === 'blank') {
                const n = Math.floor(+$('os-copies').value);
                if (!(n >= 1 && n <= MAX)) throw new Error(`১ থেকে ${MAX} দিন`);
                return Array(n).fill(null);
            }
            const data = (await db().ref('students/' + e.classKey).once('value')).val() || {};
            let all = Object.entries(data).map(([id, s]) => Object.assign({ id }, s)).sort((a, b) => String(a.section || '').localeCompare(String(b.section || '')) || a.roll - b.roll);
            const spec = $('os-rolls').value.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).trim();
            if (spec) {
                const parts = spec.split(',').map(p => p.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/));
                if (parts.some(p => !p)) throw new Error('রোল এভাবে লিখুন: 1-20, 25');
                all = all.filter(s => parts.some(p => s.roll >= +p[1] && s.roll <= +(p[2] || p[1])));
            }
            if (!all.length) throw new Error('কোনো শিক্ষার্থী পাওয়া যায়নি');
            if (all.length > MAX) throw new Error(`একবারে সর্বোচ্চ ${MAX}টি — রোল ভাগ করে দিন`);
            return all;
        }

        async function run(kind) {
            if (running) return;
            running = true;
            const e = exams[$('os-exam').value];
            try {
                let sts = await targets(e);
                if (kind === 'prev') sts = sts.slice(0, 1);
                await Promise.all([document.fonts.load('16px Kalpurush', 'ক'), document.fonts.load('700 16px Inter')]).catch(() => {});
                const logo = await loadImg((document.querySelector('[data-school-logo]') || {}).src);
                let pdf = null; const pages = [];
                if (kind === 'pdf') {
                    await pdfLoadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf && window.jspdf.jsPDF);
                    pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
                }
                for (let i = 0; i < sts.length; i++) {
                    $('os-status').textContent = `তৈরি হচ্ছে ${i + 1}/${sts.length}`;
                    const st = sts[i];
                    const sheetId = e.id.slice(-6) + '-' + (st ? st.id.slice(-6) : Math.random().toString(36).slice(2, 8));
                    const canvas = draw(e, st, sheetId, logo, e.classKey.slice(1));
                    if (kind === 'prev') { canvas.style.cssText = 'width:100%;max-width:520px;border:1px solid #999;margin-top:12px'; $('os-out').replaceChildren(canvas); }
                    else if (pdf) { if (i) pdf.addPage(); pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297); }
                    else pages.push(canvas.toDataURL('image/jpeg', 0.9));
                    await new Promise(r => setTimeout(r));
                }
                if (pdf) pdf.save(`OMR-${e.subject}-${e.date}.pdf`);
                if (kind === 'print') {
                    const old = document.getElementById('os-frame'); if (old) old.remove();
                    const f = document.createElement('iframe'); f.id = 'os-frame';
                    f.style.cssText = 'position:fixed;width:0;height:0;border:0';
                    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); };
                    f.srcdoc = '<style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:296mm;break-after:page}</style>' + pages.map(p => `<img src="${p}">`).join('');
                    document.body.appendChild(f);
                }
                $('os-status').textContent = kind === 'prev' ? 'প্রিভিউ (প্রথম শিট)' : `${sts.length}টি শিট তৈরি হয়েছে`;
                if (kind !== 'prev') db().ref('omr/generated').push({ examId: e.id, count: sts.length, version: VERSION, at: now() }).catch(err => console.error(err));
            } catch (err) {
                console.error(err);
                $('os-status').textContent = err.message;
                toast(err.message, 'error');
            } finally { running = false; }
        }
        $('os-prev').onclick = () => run('prev');
        $('os-pdf').onclick = () => run('pdf');
        $('os-print').onclick = () => run('print');
    }
    window.OMRSheet = { VERSION, layout, draw, view };
})();
