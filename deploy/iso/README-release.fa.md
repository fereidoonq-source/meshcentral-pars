# مش سنترال پارس

نسخهٔ فارسی و انگلیسی MeshCentral بر پایهٔ نسخهٔ 1.3.2.

## نصب روی Ubuntu موجود با یک دستور

برای **Ubuntu Server 24.04 amd64**، از کنسول یا SSH تعاملی با حساب دارای `sudo` استفاده کنید. دستور زیر بستهٔ نسخهٔ مشخص را از GitHub دانلود می‌کند، SHA-256 آن را تطبیق می‌دهد و ویزارد متنی را باز می‌کند. برای دانلود نیازی به حساب GitHub یا GitHub CLI نیست.

```bash
bash -c 'set -e; w=$(mktemp -d); trap "rm -rf -- \"$w\"" EXIT; cd "$w"; f=meshcentral-persian-ubuntu-24.04-amd64.tar.gz; curl -fL --proto "=https" --proto-redir "=https" -o "$f" "https://github.com/fereidoonq-source/meshcentral-pars/releases/download/v0.1.0-test.1/$f"; printf "%s  %s\n" 681d31472492feeae669ed69e2ed5453777c52e6ce874b6292aaf6425da53887 "$f" | sha256sum -c; tar -xzf "$f"; sudo bash meshcentral-installer/install.sh'
```

اگر `curl` نصب نیست، ابتدا `sudo apt-get update && sudo apt-get install -y curl` را اجرا کنید. در ویزارد، کارت شبکه، **یک IP ثابت و آزاد برای کانتینر در شبکهٔ میزبان** و اطلاعات حساب مدیر MeshCentral را وارد کنید. پس از تأیید، ویزارد Docker، Compose و پیش‌نیازهای لازم را در صورت نبودن نصب می‌کند و آدرس HTTPS پنل را نمایش می‌دهد. نصب بسته‌های لازم به دسترسی به مخازن Ubuntu نیاز دارد.

## دانلود ISO برای ماشین مجازی خالی

از [صفحهٔ نسخهٔ آزمایشی](https://github.com/fereidoonq-source/meshcentral-pars/releases/tag/v0.1.0-test.1) هر دو بخش `.part01` و `.part02` و فایل `ISO-SHA256SUMS` را دانلود کنید. GitHub فایل ISO را در دو بخش ارائه می‌کند. برای ساخت فایل واحد روی Linux اجرا کنید:

```bash
cat meshcentral-persian-terminal-v2-test.iso.part01 meshcentral-persian-terminal-v2-test.iso.part02 > meshcentral-persian-terminal-v2-test.iso
sha256sum -c ISO-SHA256SUMS
```

در Windows، در Command Prompt و در پوشهٔ دانلودها:

```cmd
copy /b meshcentral-persian-terminal-v2-test.iso.part01+meshcentral-persian-terminal-v2-test.iso.part02 meshcentral-persian-terminal-v2-test.iso
certutil -hashfile meshcentral-persian-terminal-v2-test.iso SHA256
```

در Windows مقدار SHA-256 را با خط آخر `ISO-SHA256SUMS` مقایسه کنید. ISO را به VM آزمایشی با دیسک خالی وصل کنید و از منوی بوت **Install MeshCentral Persian Edition (Terminal)** را انتخاب کنید.

این نسخه آزمایشی است. نصب بستهٔ Ubuntu روی VM تمیز هنوز در همهٔ مراحل تأیید نشده است.

## مجوز

قالب‌ها بر پایهٔ [MeshCentral 1.3.2](https://github.com/Ylianst/MeshCentral/tree/1.3.2) هستند. [مجوز Apache 2.0 پروژهٔ اصلی](../../LICENSE.upstream) و [مجوز فونت وزیرمتن](../../web/public/fonts/vazirmatn/OFL.txt) در مخزن موجودند.
