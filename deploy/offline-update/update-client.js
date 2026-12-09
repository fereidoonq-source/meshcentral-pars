const get = id => document.getElementById(id);
const sessionAuth = document.body.dataset.sessionAuth === 'true';
const token = get('token');
let id = null;
let destination = null;
const status = text => { get('status').textContent = text; };
const clear = () => { id = null; destination = null; get('apply').disabled = true; };
get('open').onclick = () => get('dialog').showModal();
get('close').onclick = () => get('dialog').close();
get('dialog').onclose = () => { clear(); if (token) token.value = ''; get('package').value = ''; status(''); };
get('package').onchange = clear;
if (token) token.oninput = clear;
async function send(path, options = {}) {
    const response = await fetch(sessionAuth ? '.' + path : path, {
        method: 'POST', ...options, headers: { ...options.headers, ...(sessionAuth ? { 'X-Mesh-Offline-Update': '1' } : { Authorization: 'Bearer ' + token.value }) }
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
}
get('verify').onclick = async () => {
    clear();
    const file = get('package').files[0];
    if (!file || (!sessionAuth && !token.value)) return status('فایل و توکن مدیر را وارد کنید.');
    get('verify').disabled = true;
    get('close').disabled = true;
    status('در حال بررسی فایل…');
    try {
        const result = await send('/stage', { body: file });
        id = result.id;
        destination = result.to;
        status('نسخه فعلی ' + result.from + '، نسخه مقصد ' + result.to + '، تعداد فایل‌ها ' + result.files);
        get('apply').disabled = false;
    } catch (error) { status(error.message); }
    finally { get('verify').disabled = false; get('close').disabled = false; }
};
get('apply').onclick = async () => {
    if (!id) return;
    const updateId = id;
    const expected = destination;
    clear();
    get('verify').disabled = true;
    get('close').disabled = true;
    status('در حال نصب و بررسی سلامت…');
    try {
        const result = await send('/apply', { headers: { 'X-Update-Id': updateId } });
        status('نسخه ' + result.applied + ' نصب شد.');
    } catch (error) {
        if (!(error instanceof TypeError)) {
            status(error.message);
        } else {
            status('در حال اتصال مجدد و بررسی نتیجه نصب…');
            let resolved = false;
            for (let attempt = 0; attempt < 45 && !resolved; attempt++) {
                await new Promise(resolve => setTimeout(resolve, 2000));
                try {
                    const result = await send('/apply', { headers: { 'X-Update-Id': 'status' } });
                    if (result.recoveryRequired) {
                        status('بازگشت خودکار به بررسی مدیر نیاز دارد.');
                        resolved = true;
                    } else if (result.version === expected && !result.running) {
                        status('نسخه ' + expected + ' نصب شد.');
                        resolved = true;
                    } else if (!result.running && attempt >= 4) {
                        status('نصب ثبت نشد. نسخه فعلی ' + result.version + ' است.');
                        resolved = true;
                    }
                } catch { }
            }
            if (!resolved) status('نتیجه نصب هنوز تأیید نشده است. پیش از تلاش دوباره، نسخه فعلی را بررسی کنید.');
        }
    }
    finally { get('verify').disabled = false; get('close').disabled = false; }
};
