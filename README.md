# مش سنترال پارس | MeshCentral Pars

MeshCentral Persian Edition based on MeshCentral 1.3.2. This repository contains the Persian and English UI overrides, installer sources, and the signed offline updater.

- Ubuntu Server 24.04 amd64: use the versioned installer archive from GitHub Releases.
- Empty VM: join the two ISO parts from the same release and check their SHA-256 values before booting.
- See [راهنمای نصب](deploy/iso/README-release.fa.md) for both installation paths.

This is an experimental release. Test new installations on a disposable VM before production deployment.

## Upstream

The web templates are derived from [MeshCentral 1.3.2](https://github.com/Ylianst/MeshCentral/tree/1.3.2). See [the upstream Apache 2.0 license](LICENSE.upstream). The bundled Vazirmatn font includes its license in `web/public/fonts/vazirmatn/OFL.txt`.

## Test release

Release assets are attached separately from the source. Access to this private repository is required to download them.
