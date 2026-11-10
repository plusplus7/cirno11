# Offline traffic geography native boundary

The only production entry is `traffic-geo-lookup.c`. It adapts the official C99
reader at commit `6a276cc7c4f9f2d7ff1d8ace14b91af59752f943`:

```
traffic-geo-lookup --ipv4 /captured/version/ipv4.xdb --ipv6 /captured/version/ipv6.xdb --cache vector
```

`--cache file` omits persistent vector caches; default is `vector` (512KiB per
family). No mode loads the complete database into heap. Each stdin line is one
valid IP, at most 45 bytes plus LF. The parent supplies canonical IPs. Each
response is exactly one flushed JSON line containing `ip` (the identical input)
and `region` (the raw UTF-8 provider field, or an empty string for no match).
Retaining input spelling also avoids platform-specific IPv4-mapped IPv6
`inet_ntop` spellings breaking response binding. Noncanonical spellings accepted
by the OS parser are not normalized here. The parent performs canonicalization,
public/reserved classification and shared country/province/city/precision parsing.
Do not interpret placeholder `0` fields as cities.

Raw region size is at most 4096 bytes; the entire escaped response including LF
is at most 8192 bytes. Embedded NUL/invalid UTF-8, oversized input/output,
nonregular/symlink/hardlink databases, incompatible headers, malformed index or
region references and short reads fail closed. The helper validates vector and
segment references at startup with constant memory, not a database-sized heap.
Final FD metadata checking detects mutation even after a successful lookup;
therefore the parent must always wait for successful exit before publishing.
Earlier flushed responses are not a partial successful report. SIGPIPE is
converted into a fixed output error. All helper error messages are fixed short
tokens, without IPs, region bodies or paths; the parent must discard stderr.

## Pinned provenance and local patches

`config/traffic-geo-dataset.json` is the complete immutable source/data manifest.
It records URLs, upstream commit, upstream/local source hashes, both xdb hashes,
exact sizes, parsed header build times and data-rights limitations. Runtime uses
`manifest.json` with the same `id`, `ipv4` and `ipv6` keys; supplementary fields
are informational. The paired data is 48,400,527 bytes, below 64MiB. The two
build times are distinct because the pinned repository supplies differently aged
IPv4 and IPv6 data. Neither a current checkout date nor a new build makes the
older data fresh. No runtime network lookup or auto-update exists.

Vendored reader files retain upstream copyright. `vendor/HARDENING.patch` records
two narrow local changes:

1. Decode little-endian fields using unsigned-byte/unsigned-integer operations.
   The upstream signed-character shifts triggered UBSan on corrupt high-bit
   pointers. Native sanitizer regression tests verify safe fixed-token failure.
2. When the adapter supplies its validated header, clamp the terminal vector
   upper bound to the final segment. The actual pinned xdb pair's final bucket
   stores exclusive EOF rather than the final segment start. Only that exact
   terminal EOF layout is accepted by adapter validation; arbitrary out-of-range
   pointers still fail. File and vector modes share the same corrected search.

Include `vendor/LICENSE.md` and `THIRD_PARTY_NOTICES.txt` with any binary/data
operator delivery. The root project currently offers Apache-2.0 or MIT; the C
source headers specify Apache-style terms, so this delivery selects Apache-2.0.
The manifest records that no separate bundled-data license was found in its data
README files; this is provenance, not a warranty of contributor rights. Paid
commercial databases are not covered by this distribution statement.

## Local builds and tests

Download only the two **manifest-pinned** HTTPS source URLs into the ignored
`output/traffic-geolocation/dataset/ipv4.xdb` and `ipv6.xdb` files. Do not fetch
floating master or download/compile on the VPS. The builder verifies all source
and data hashes, sizes and headers before and after building. It writes the
runtime `manifest.json` beside the verified data and an artifact JSON beside the
binary. Compiler execution uses an argument list, never a shell.

```
python3 scripts/ops/build-traffic-geo.py --dataset-dir output/traffic-geolocation/dataset --target native
python3 scripts/ops/build-traffic-geo.py --dataset-dir output/traffic-geolocation/dataset --target linux-x86_64 --zig /tmp/cirno11-goaccess-x86/zig-macos-aarch64-0.13.0/zig
python3 -m unittest discover -s scripts/ops/geoip -p 'test_*.py'
```

The pinned cross compiler is Zig 0.13.0 macOS ARM64, official archive
`https://ziglang.org/download/0.13.0/zig-macos-aarch64-0.13.0.tar.xz`, SHA256
`46fae219656545dfaf4dce12fb4e8685cec5b51d721beee9389ab4194d43394c`.
It was already verified for the preceding offline GoAccess build; no new tool
installation is required. This task does not rebuild GoAccess. Native builds
use the local C compiler; the native SHA depends on that compiler/platform.
The Linux target uses `x86_64-linux-musl`, static/no-PIE, stripped, no build ID.
The builder rejects a helper above 4MiB and rejects ELF32, another architecture,
non-ET_EXEC, a dynamic segment or an interpreter. Those ELF checks do not replace
running the actual target binary and later bounded-unit acceptance.

For sanitizer tests compile the adapter and two vendor C files with
`-fsanitize=address,undefined -fno-sanitize-recover=all`, then set
`TRAFFIC_GEO_TEST_BINARY` to the result. The real public dataset test runs when
`output/traffic-geolocation/dataset` exists, or when
`TRAFFIC_GEO_DATASET_DIR` points to it; no test downloads data. All other xdb
fixtures are generated in temporary directories from invented regions.

Linux functional validation can run explicit user-mode `qemu-x86_64` in a
nonprivileged native ARM64 container with network disabled. It must not use
privileged containers, binfmt registration or shared-host systemd changes.
Native/ELF functional tests prove protocol compatibility, not the 128MiB cgroup,
CPU25%, actual 20-second phase, file-cache accounting or 32MiB SQLite/workspace
budget. Those still require the separate enriched-job acceptance task.
