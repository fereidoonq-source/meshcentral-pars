# مش سنترال پارس

نسخهٔ فارسی و انگلیسی MeshCentral بر پایهٔ نسخهٔ 1.3.2.

## نصب روی Ubuntu موجود

این بسته برای **Ubuntu Server 24.04 amd64** است. از کنسول یا SSH تعاملی با حساب دارای `sudo` استفاده کنید. یک IPv4 ثابت و آزاد برای کانتینر در همان شبکهٔ Ubuntu کنار بگذارید. دسترسی به مخازن Ubuntu برای نصب پیش‌نیازها لازم است.

۱. از [صفحهٔ نسخهٔ آزمایشی](https://github.com/fereidoonq-source/meshcentral-pars/releases/tag/v0.1.0-test.1)، فایل `meshcentral-persian-ubuntu-24.04-amd64.tar.gz` و فایل هم‌نام با پسوند `.sha256` را دانلود کنید. مخزن خصوصی است و دانلود به دسترسی GitHub نیاز دارد.

۲. هر دو فایل را در یک پوشه روی Ubuntu قرار دهید و این دستور را اجرا کنید:

```bash
sha256sum -c meshcentral-persian-ubuntu-24.04-amd64.tar.gz.sha256 &&
tar -xzf meshcentral-persian-ubuntu-24.04-amd64.tar.gz &&
sudo bash meshcentral-installer/install.sh
```

۳. در ویزارد متنی، کارت شبکه، IP کانتینر و نام کاربری و گذرواژهٔ مدیر MeshCentral را وارد کنید. پس از تأیید، نصب‌کننده Docker، Compose و پیش‌نیازهای لازم را بررسی و در صورت نیاز نصب می‌کند. در پایان، آدرس HTTPS پنل را نمایش می‌دهد.

### دانلود و نصب با یک دستور

اگر GitHub CLI روی Ubuntu نصب و با حساب مجاز وارد شده است، می‌توانید دانلود، بررسی فایل و اجرای ویزارد را به‌صورت یک‌جا انجام دهید:

```bash
work=$(mktemp -d) &&
gh release download v0.1.0-test.1 --repo fereidoonq-source/meshcentral-pars --pattern 'meshcentral-persian-ubuntu-24.04-amd64.tar.gz*' --dir "$work" &&
(cd "$work" &&
 sha256sum -c meshcentral-persian-ubuntu-24.04-amd64.tar.gz.sha256 &&
 tar -xzf meshcentral-persian-ubuntu-24.04-amd64.tar.gz &&
 sudo bash meshcentral-installer/install.sh)
```

## نصب با ISO

[راهنمای ترکیب دو بخش ISO و نصب روی ماشین مجازی خالی](deploy/iso/README-release.fa.md#ایزو-برای-vm-خالی)

## مجوز

قالب‌ها بر پایهٔ [MeshCentral 1.3.2](https://github.com/Ylianst/MeshCentral/tree/1.3.2) هستند. [مجوز Apache 2.0 پروژهٔ اصلی](LICENSE.upstream) و [مجوز فونت وزیرمتن](web/public/fonts/vazirmatn/OFL.txt) در مخزن موجودند.
