# GoAccess 1.12 Linux x86_64 static artifact

Artifact: `goaccess` in the final flat operator bundle (local build output is named `goaccess-linux-x86_64`).

- SHA256: `a7af27fd7c4c5e6ac7104612459cd7f0fe3ea1207de7b2a811ae320e7dd67cf2`
- Size: 2,639,600 bytes.
- ELF64 little-endian, machine 62 / x86_64, ET_EXEC.
- No PT_INTERP and no PT_DYNAMIC, therefore no dynamic loader or DT_NEEDED dependencies.
- GoAccess 1.12 linked statically with ncurses 6.5 and musl 1.2.5 from Zig 0.13.0.
- JSON/offline use only. GeoIP, TLS, zlib, NLS and wide-character terminal support disabled. The Python generator handles gzip input itself.

`goaccess-LICENSES.txt` accompanies the binary and must remain covered by the bundle manifest. It includes the upstream GoAccess, ncurses, musl and Zig compiler/runtime notices.

## Sources and integrity

The sources were fetched over HTTPS; the following SHA256 values identify exactly what was built. The Zig archive hash was additionally checked against Zig's official download index. The source archive hashes record the downloaded source; they are not a claim of independent source signatures.

| Input | Official URL | SHA256 |
| --- | --- | --- |
| GoAccess 1.12 | https://tar.goaccess.io/goaccess-1.12.tar.gz | `3aef5f6d5061decc6fc4946339b3a61b170bd256f80b4e861194b095df83ec86` |
| ncurses 6.5 | https://ftp.gnu.org/pub/gnu/ncurses/ncurses-6.5.tar.gz | `136d91bc269a9a5785e5f9e980bc76ab57428f604ce3e5a5a90cebc767971cc6` |
| Zig 0.13.0 macOS ARM64 | https://ziglang.org/download/0.13.0/zig-macos-aarch64-0.13.0.tar.xz | `46fae219656545dfaf4dce12fb4e8685cec5b51d721beee9389ab4194d43394c` |
| Zig download index | https://ziglang.org/download/index.json | Used to check the pinned 0.13.0 archive hash |

All compilation took place locally on macOS ARM64 using Zig's cross C compiler; the VPS did not install packages or compile anything. Upstream source files were not modified. The GoAccess build-only `bin2c` helper was compiled for the native Mac because generated resource headers must be produced during the build.

An attempted Alpine x86_64 development-package fetch failed repository signature verification. No trust checks were bypassed and no downloaded Alpine target package was used in the artifact. The successful build uses the GNU ncurses source above.

## Rebuilding on a local macOS ARM64 build machine

Use an isolated writable build directory; the example used `/tmp/cirno11-goaccess-x86`. Extract the verified source archives and Zig archive there. The native `cc`, `make`, `sed`, `awk` and `tr` come from the local Apple command-line tools. Nothing is installed globally.

Create executable compiler/archive wrappers:

```sh
#!/bin/sh
# x86-cc
exec /tmp/cirno11-goaccess-x86/zig-macos-aarch64-0.13.0/zig cc \
  -target x86_64-linux-musl -fno-pie "$@"
```

```sh
#!/bin/sh
# x86-ar
exec /tmp/cirno11-goaccess-x86/zig-macos-aarch64-0.13.0/zig ar "$@"
```

Build the target ncurses static archive and headers under the local prefix:

```sh
cd /tmp/cirno11-goaccess-x86/ncurses-6.5
CC=/tmp/cirno11-goaccess-x86/x86-cc \
AR=/tmp/cirno11-goaccess-x86/x86-ar \
RANLIB='/tmp/cirno11-goaccess-x86/zig-macos-aarch64-0.13.0/zig ranlib' \
CFLAGS=-O2 LDFLAGS='-static -no-pie' \
./configure --host=x86_64-linux-musl --build=aarch64-apple-darwin \
  --prefix=/tmp/cirno11-goaccess-x86/sysroot --with-build-cc=cc \
  --without-shared --without-debug --without-cxx --without-cxx-binding \
  --without-ada --without-progs --without-tests --without-manpages \
  --disable-widec --without-termlib --without-ticlib
make -j2
make install.libs install.includes
```

Configure GoAccess using both include directories (ncurses headers include `ncurses/ncurses_dll.h`):

```sh
cd /tmp/cirno11-goaccess-x86/goaccess-1.12
CC=/tmp/cirno11-goaccess-x86/x86-cc \
AR=/tmp/cirno11-goaccess-x86/x86-ar \
RANLIB='/tmp/cirno11-goaccess-x86/zig-macos-aarch64-0.13.0/zig ranlib' \
CFLAGS='-Os -fno-pie' \
CPPFLAGS='-I/tmp/cirno11-goaccess-x86/sysroot/include -I/tmp/cirno11-goaccess-x86/sysroot/include/ncurses' \
LDFLAGS='-L/tmp/cirno11-goaccess-x86/sysroot/lib -static -no-pie' \
./configure --host=x86_64-linux-musl --build=aarch64-apple-darwin \
  --disable-nls --disable-utf8 --disable-geoip --without-openssl --without-zlib

# Produce the bin2c prerequisite/object, then replace only this build helper
# with the native helper before the resource-generation rules execute.
make bin2c AM_LDFLAGS='' \
  LDFLAGS='-L/tmp/cirno11-goaccess-x86/sysroot/lib -static -no-pie -Wl,--strip-all'
cc -O2 src/bin2c.c -o bin2c
make -j2 AM_LDFLAGS='' \
  LDFLAGS='-L/tmp/cirno11-goaccess-x86/sysroot/lib -static -no-pie -Wl,--strip-all'
```

`AM_LDFLAGS=''` deliberately overrides upstream `-rdynamic`; otherwise LLVM's static link retained a PT_DYNAMIC export table. `--strip-all` is passed to the target linker rather than a native strip program. No upstream source patch is needed. Build timestamps/toolchain differences can change the rebuilt hash; review and pin the hash of the actual artifact, rather than assuming bit-identical rebuilds.

## Validation and limits of the evidence

ELF header/program-header inspection confirmed ET_EXEC=2, machine=62, no PT_INTERP, no PT_DYNAMIC. The raw inspection is retained locally in `binary-build/elf-inspection.json`.

An ARM64 Linux container installed only the nonprivileged `qemu-user` package without recommends. `qemu-x86_64` was invoked explicitly as a normal userspace command; no privileged container, binfmt registration, host reboot or host systemd operation was used. The exact target binary successfully printed `GoAccess - 1.12.` and passed all 28 offline generator tests, including actual JSON request/IP/bytes/duration mapping. The test wrapper forwarded stdin to the explicit QEMU command. Local evidence: `binary-build/goaccess-version-qemu.txt` and `generator-qemu-tests.txt` (28/28, 2.022 seconds).

These are binary-format and emulated functional checks, not a claim that the production systemd/cgroup policy is satisfied. The operator must additionally verify the same manifest-pinned binary as the unprivileged `admin` user on the actual target. No binary was independently uploaded or installed by the build agent; any target validation is performed through the reviewed complete staging bundle.
