# For an explicitly disposable, dedicated native Linux VM only. The resulting
# systemd tests need --privileged: a private cgroup namespace does NOT isolate
# all host kernel interfaces. Never run them on shared Docker Desktop/hosts.
#
# Provenance: the 2026-11-08 actual 11-test validation used python:3.11-slim,
# installed systemd/dbus/python3-minimal, added admin and the private directory,
# applied the first mask list below, then installed the full python3 package.
# That image was a5c45e9f403c; it was not built from a saved Dockerfile. This
# recipe preserves those dependency/setup steps. The second mask list hardens
# the image after an amd64 exec-format anomaly was observed on Docker Desktop.
# This hardened image has NOT been privileged-tested again on that host.
FROM python:3.11-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends systemd dbus python3-minimal
RUN useradd -u 1000 -m admin && mkdir -p /etc/cirno11 /usr/local/libexec/cirno11 /var/www/cirno11/owner/traffic && chown -R admin:admin /var/www/cirno11 && chmod 700 /var/www/cirno11/owner /var/www/cirno11/owner/traffic
RUN for unit in systemd-udevd.service systemd-udevd-control.socket systemd-udevd-kernel.socket systemd-journald-audit.socket systemd-sysctl.service systemd-modules-load.service sys-kernel-config.mount sys-kernel-debug.mount; do ln -s /dev/null /etc/systemd/system/$unit; done
RUN apt-get install -y -qq --no-install-recommends python3
# Disable global binfmt registration AND its mount/automount entry points.
# Further masks reduce unnecessary kernel/device setup. These are defense in
# depth, not a substitute for the dedicated disposable VM requirement.
RUN for unit in systemd-binfmt.service proc-sys-fs-binfmt_misc.mount proc-sys-fs-binfmt_misc.automount systemd-remount-fs.service sys-kernel-tracing.mount kmod-static-nodes.service; do ln -s /dev/null /etc/systemd/system/$unit; done
ENV container=docker
STOPSIGNAL SIGRTMIN+3
CMD ["/lib/systemd/systemd", "--unit=basic.target"]
