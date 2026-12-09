(function () {
    'use strict';

    const interval = 60000;
    let run = null;
    let timer = null;

    function namesFromResponse(value) {
        const processes = JSON.parse(value);
        if (!processes || typeof processes !== 'object') throw new TypeError('Invalid process response');
        const names = new Set();
        for (const [pid, entry] of Object.entries(processes)) {
            if (!/^\d+$/.test(pid) || Number(pid) === 0 || typeof entry?.cmd !== 'string') continue;
            const command = entry.cmd.trim();
            const match = /^(?:"([^"]+)"|(.+?\.exe)(?=\s|$)|([^\s]+))/i.exec(command);
            const name = (match?.[1] || match?.[2] || match?.[3] || '').split(/[\\/]/).pop();
            if (/^[\p{L}\p{N}_. -]+\.exe$/iu.test(name)) names.add(name.toLowerCase());
        }
        return names;
    }

    function record(run, names, time) {
        const countable = run.last && time > run.last.time && time - run.last.time <= interval * 1.5;
        for (const name of names) {
            const row = run.rows.get(name) || { name, first: time, last: time, duration: 0 };
            if (countable && run.last.names.has(name)) row.duration += time - run.last.time;
            row.last = time;
            run.rows.set(name, row);
        }
        run.last = { time, names };
    }

    function controls(active) {
        Q('activityProcessStart').hidden = active;
        Q('activityProcessStop').hidden = !active;
        Q('activityProcessExport').disabled = !run?.rows.size;
        const list = Q('activityProcessRows');
        if (!list) return;
        const locale = document.documentElement.lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en';
        const date = new Intl.DateTimeFormat(locale, {
            dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran'
        });
        const minutes = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
        const rows = [...(run?.rows.values() || [])].sort((a, b) => b.duration - a.duration || a.name.localeCompare(b.name));
        list.replaceChildren(...rows.map(row => {
            const item = document.createElement('li');
            item.textContent = [row.name, date.format(row.first), date.format(row.last), minutes.format(row.duration / interval)].join(' | ');
            return item;
        }));
    }

    function stop() {
        clearInterval(timer);
        timer = null;
        if (run) run.requestedAt = null;
        controls(false);
    }

    function request() {
        if (!run || xxcurrentView !== 11 || !currentNode || currentNode._id !== run.nodeId ||
            Q('DeskTools').nodeid !== run.nodeId || meshserver.State !== 2 ||
            Date.now() >= run.until) {
            stop();
            return;
        }
        run.requestedAt = Date.now();
        meshserver.send({ action: 'msg', type: 'ps', nodeid: run.nodeId });
    }

    function start() {
        if (timer !== null || !currentNode || Q('DeskTools').nodeid !== currentNode._id || meshserver.State !== 2) return;
        run = { nodeId: currentNode._id, until: Date.now() + 30 * interval, requestedAt: null, rows: new Map(), last: null };
        Q('activityProcessCount').textContent = '0';
        controls(true);
        timer = setInterval(request, interval);
        request();
    }

    function receive(message) {
        if (timer === null || run?.nodeId !== message.nodeid || !run.requestedAt ||
            currentNode?._id !== run.nodeId || xxcurrentView !== 11) return;
        const now = Date.now();
        const timely = now - run.requestedAt <= 15000;
        run.requestedAt = null;
        if (!timely) return;
        try {
            record(run, namesFromResponse(message.value), now);
        } catch { return; }
        Q('activityProcessCount').textContent = String(run.rows.size);
        controls(true);
    }

    function exportCsv() {
        if (!run?.rows.size) return;
        const fa = document.documentElement.lang === 'fa';
        const date = new Intl.DateTimeFormat(fa ? 'fa-IR-u-ca-persian-nu-latn' : 'en-CA', {
            dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Tehran', hourCycle: 'h23'
        });
        const header = fa ? ['برنامه', 'اولین مشاهده', 'آخرین مشاهده', 'مدت تخمینی (دقیقه)'] :
            ['Application', 'First seen', 'Last seen', 'Estimated minutes'];
        const rows = [...run.rows.values()].sort((a, b) => b.duration - a.duration || a.name.localeCompare(b.name));
        const values = rows.map(row => [row.name, date.format(row.first), date.format(row.last), (row.duration / interval).toFixed(1)]);
        const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
        saveAs(new Blob(['\uFEFF', [header, ...values].map(row => row.map(quote).join(',')).join('\r\n'), '\r\n'],
            { type: 'text/csv;charset=utf-8' }), 'observed-applications.csv');
    }

    window.meshProcessReport = { start, stop, receive, exportCsv };
})();
