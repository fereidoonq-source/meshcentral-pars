(function (root) {
    'use strict';
    const TZ = 'Asia/Tehran';
    const DAY = 86400000;
    const persian = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {timeZone:'UTC',year:'numeric',month:'numeric',day:'numeric'});
    const iran = new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn', {timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    const months = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
    const fa = x => String(x).replace(/[0-9]/g, n => '۰۱۲۳۴۵۶۷۸۹'[Number(n)]);
    const pad = x => String(x).padStart(2,'0');
    function parts(fmt,d) {
        const p = {};
        fmt.formatToParts(d).forEach(x => { if (x.type !== 'literal') p[x.type]=Number(x.value); });
        return p;
    }
    function wall(d) { return parts(iran,d); }
    function jalali(d) {
        const w=wall(d), p=parts(persian,new Date(Date.UTC(w.year,w.month-1,w.day,12)));
        return {y:p.year,m:p.month,d:p.day,h:w.hour,i:w.minute};
    }
    function civil(y,m,d) {
        if (!Number.isInteger(y)||y<1000||y>1700||m<1||m>12||d<1||d>31) return null;
        const offset = (m<=7 ? (m-1)*31 : 186+(m-7)*30) + d-1;
        const approx=Date.UTC(y+621,2,20,12)+offset*DAY;
        for (let j=-3;j<=3;j++) {
            const t=new Date(approx+j*DAY), p=parts(persian,t);
            if(p.year===y&&p.month===m&&p.day===d) return t;
        }
        return null;
    }
    function toDate(y,m,d,h,i) {
        const c=civil(y,m,d);
        if(!c||!Number.isInteger(h)||h<0||h>23||!Number.isInteger(i)||i<0||i>59) return null;
        const desired=Date.UTC(c.getUTCFullYear(),c.getUTCMonth(),c.getUTCDate(),h,i,0);
        const candidates=[];
        for(const delta of [-DAY,0,DAY]) {
            const t=new Date(desired+delta), w=wall(t);
            const offset=Date.UTC(w.year,w.month-1,w.day,w.hour,w.minute,w.second)-t.getTime();
            const result=new Date(desired-offset), p=wall(result);
            if(p.year===c.getUTCFullYear()&&p.month===c.getUTCMonth()+1&&p.day===c.getUTCDate()&&p.hour===h&&p.minute===i) candidates.push(result);
        }
        return candidates.length ? new Date(Math.min(...candidates.map(x=>x.getTime()))) : null;
    }
    function format(d) { const p=jalali(d); return fa(p.y+'/'+pad(p.m)+'/'+pad(p.d)+' - '+pad(p.h)+':'+pad(p.i)); }
    function dayKey(p) { return p.y*10000+p.m*100+p.d; }
    function valid(d) { return d instanceof Date && Number.isFinite(d.getTime()); }
    function offsetMinutes(d) { const w=wall(d); return Math.round((d.getTime()-Date.UTC(w.year,w.month-1,w.day,w.hour,w.minute,w.second))/60000); }
    let active = null;
    function picker(selector, opts) {
        const input=document.querySelector(selector);
        if(!input) throw new Error('Jalali report input not found: '+selector);
        const panel=document.createElement('div'); panel.className='mc-jalali-panel'; panel.dir='rtl'; panel.hidden=true;
        input.insertAdjacentElement('afterend',panel);
        input.readOnly=true; input.autocomplete='off'; input.setAttribute('aria-expanded','false'); input.title='تاریخ و ساعت تهران'; input.setAttribute('dir','ltr');
        let min=valid(opts.minDate)?new Date(opts.minDate):null, max=valid(opts.maxDate)?new Date(opts.maxDate):null;
        let draft=null, viewY,viewM;
        const api={selectedDates:[],set:function(k,v){if(k==='minDate'){min=valid(v)?new Date(v):null;if(api.selectedDates[0]&&min&&api.selectedDates[0]<min)commit(min,false);if(!panel.hidden)open();}},clear:function(){api.selectedDates=[];input.value='';}};
        function commit(d,notify){api.selectedDates=[new Date(d)];input.value=format(d);if(notify&&typeof opts.onChange==='function')opts.onChange(api.selectedDates,input.value,api);}
        function close(){panel.hidden=true;input.setAttribute('aria-expanded','false');if(active===close)active=null;}
        function open(){if(active&&active!==close)active();active=close;draft=jalali(api.selectedDates[0]||new Date());viewY=draft.y;viewM=draft.m;panel.hidden=false;input.setAttribute('aria-expanded','true');render();}
        function make(tag,text,cls,parent){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(parent)parent.appendChild(e);return e;}
        function button(text,parent,fn){const b=make('button',text,'',parent);b.type='button';b.addEventListener('click',fn);return b;}
        function shift(n){viewM+=n;if(viewM===0){viewM=12;viewY--;}if(viewM===13){viewM=1;viewY++;}if(viewY<1000){viewY=1000;viewM=1;}if(viewY>1700){viewY=1700;viewM=12;}render();}
        function render(){
            panel.replaceChildren();
            const head=make('div',null,'mc-jalali-row',panel);
            button('›',head,()=>shift(-1)).title='ماه قبل';
            const ms=make('select',null,'',head);ms.setAttribute('aria-label','ماه');months.forEach((m,i)=>{const o=make('option',m,'',ms);o.value=i+1;});ms.value=viewM;ms.onchange=()=>{viewM=Number(ms.value);render();};
            const ys=make('input',null,'mc-jalali-year',head);ys.type='number';ys.min=1000;ys.max=1700;ys.value=viewY;ys.setAttribute('aria-label','سال');ys.onchange=()=>{if(Number.isInteger(Number(ys.value))&&Number(ys.value)>=1000&&Number(ys.value)<=1700)viewY=Number(ys.value);render();};
            button('‹',head,()=>shift(1)).title='ماه بعد';
            const grid=make('div',null,'mc-jalali-grid',panel);
            ['ش','ی','د','س','چ','پ','ج'].forEach(w=>make('span',w,'mc-jalali-week',grid));
            const first=civil(viewY,viewM,1);
            if(first){const lead=(first.getUTCDay()+1)%7;for(let j=0;j<lead;j++)make('span','','',grid);for(let d=1;d<=31;d++){if(!civil(viewY,viewM,d))break;const key=dayKey({y:viewY,m:viewM,d});const b=button(fa(d),grid,()=>{draft.y=viewY;draft.m=viewM;draft.d=d;render();});b.disabled=(min&&key<dayKey(jalali(min)))||(max&&key>dayKey(jalali(max)));if(key===dayKey(draft))b.classList.add('mc-jalali-selected');}}
            const tm=make('div',null,'mc-jalali-row',panel);make('span','ساعت تهران','',tm);
            const clock=make('div',null,'',tm);
            clock.dir='ltr';
            clock.style.display='flex';
            clock.style.alignItems='center';
            clock.style.gap='6px';
            const hh=make('select',null,'',clock);
            make('span',':','',clock);
            const mm=make('select',null,'',clock);hh.setAttribute('aria-label','ساعت');mm.setAttribute('aria-label','دقیقه');
            for(let n=0;n<24;n++){const o=make('option',fa(pad(n)),'',hh);o.value=n;}for(let n=0;n<60;n++){const o=make('option',fa(pad(n)),'',mm);o.value=n;}hh.value=draft.h;mm.value=draft.i;hh.onchange=()=>{draft.h=Number(hh.value);};mm.onchange=()=>{draft.i=Number(mm.value);};
            const msg=make('div','','mc-jalali-error',panel);msg.setAttribute('role','alert');
            const foot=make('div',null,'mc-jalali-row',panel);
            button('امروز',foot,()=>{draft=jalali(new Date());viewY=draft.y;viewM=draft.m;render();});
            button('انصراف',foot,close);
            const apply=button('تأیید',foot,()=>{let d=toDate(draft.y,draft.m,draft.d,draft.h,draft.i);if(!d){msg.textContent='تاریخ یا ساعت نامعتبر است.';return;}if(min&&d<min){msg.textContent='زمان انتخابی قبل از حد مجاز است.';return;}if(max&&d>max){msg.textContent='زمان انتخابی بعد از حد مجاز است.';return;}close();commit(d,true);});apply.className='mc-jalali-selected';
        }
        input.addEventListener('click',()=>{if(panel.hidden)open();else close();});input.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(panel.hidden)open();else close();}else if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();close();}});
        panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();input.focus();}else if(e.key==='Enter'){e.stopPropagation();}});
        let initial=valid(opts.defaultDate)?new Date(opts.defaultDate):new Date();initial.setSeconds(0,0);if(min&&initial<min)initial=new Date(min);if(max&&initial>max)initial=new Date(max);commit(initial,false);return api;
    }
    root.meshJalaliReportPicker=picker;
    root.meshJalaliReportOffset=offsetMinutes;
    if(typeof module==='object'&&module.exports)module.exports={jalali,civil,toDate,format,offsetMinutes};
})(typeof window==='object'?window:globalThis);
