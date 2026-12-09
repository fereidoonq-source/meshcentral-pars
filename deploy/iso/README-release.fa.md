# نصب و انتشار MeshCentral Persian Edition

## نصب روی Ubuntu موجود

این بسته برای Ubuntu Server 24.04 روی معماری amd64 است. از کنسول یا SSH تعاملی اجرا کنید. یک IP ثابت آزاد برای کانتینر در شبکهٔ میزبان در نظر بگیرید. نصب بسته‌های لازم به دسترسی به مخازن Ubuntu نیاز دارد.

برای آزمایش با فایل محلی، بسته و فایل SHA-256 آن را در یک پوشه قرار دهید و اجرا کنید:

```bash
sha256sum -c meshcentral-persian-ubuntu-24.04-amd64.tar.gz.sha256 &&
tar -xzf meshcentral-persian-ubuntu-24.04-amd64.tar.gz &&
sudo bash meshcentral-installer/install.sh
```

پس از انتشار، دستور زیر با URL نسخهٔ GitHub Release و مقدار SHA-256 همان نسخه تکمیل می‌شود. در این مثال، `download-install.sh` اسکریپت منتشرشده در همان Release است.

```bash
bash download-install.sh 'https://github.com/OWNER/REPOSITORY/releases/download/VERSION/meshcentral-persian-ubuntu-24.04-amd64.tar.gz' 'RELEASE_SHA256'
```

ویزارد کارت شبکه، IP کانتینر و اطلاعات حساب مدیر MeshCentral را می‌گیرد. راهنمای فارسی روی کنسول محلی Linux با بارگذاری فونت و راهنمای انگلیسی در نشست SSH نمایش داده می‌شود. پس از تأیید، پیش‌نیازهای موجود بررسی می‌شوند، موارد لازم نصب می‌شوند و آدرس پنل چاپ می‌شود.

## ایزو برای VM خالی

در صورت دریافت ایزو به‌صورت دو بخش، در Linux آن‌ها را با ترتیب زیر به هم متصل کنید:

```bash
cat meshcentral-persian-terminal-v2-test.iso.part01 meshcentral-persian-terminal-v2-test.iso.part02 > meshcentral-persian-terminal-v2-test.iso
sha256sum -c ISO-SHA256SUMS
```

ایزو را به VM وصل کنید و از منوی بوت **Install MeshCentral Persian Edition (Terminal)** را انتخاب کنید. بخش‌های ایزو و فایل‌های SHA-256 را به عنوان Release Asset منتشر کنید. فایل نهایی ایزو روی میزبان دانلود ساخته می‌شود.
