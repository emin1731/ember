#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04/26.04 VPS (spec §11, README "Production runbook").
# Run as root from your computer, without copying anything to the server first:
#
#   ssh root@SERVER_IP 'DEPLOY_USER=ember bash -s' < deploy/setup-server.sh
#
# It is safe to run again. It:
#   1. creates DEPLOY_USER with sudo and the SSH keys root has (or SSH_PUBLIC_KEY),
#   2. turns off password and root logins over SSH (only once that user has a key),
#   3. enables the firewall for SSH, HTTP and HTTPS (TCP, and UDP 443 for HTTP/3),
#   4. turns on automatic security updates,
#   5. installs Docker Engine with the Compose plugin, git and rclone,
#   6. creates /opt/ember (the app) and /opt/backups (database dumps) for DEPLOY_USER.
set -euo pipefail

# Everything runs inside main, so bash has read the whole script before any command can read
# stdin (the script itself arrives on stdin through `bash -s`).
main() {

DEPLOY_USER="${DEPLOY_USER:-ember}"
SSH_PUBLIC_KEY="${SSH_PUBLIC_KEY:-}"

log() { echo "==> $*"; }
[[ $EUID -eq 0 ]] || { echo "Run this as root." >&2; exit 1; }
# shellcheck source=/dev/null
. /etc/os-release
[[ "$ID" == ubuntu ]] || { echo "This script is for Ubuntu (found $ID)." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

log "Updating packages"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl git ufw unattended-upgrades rclone

log "User $DEPLOY_USER"
if ! id "$DEPLOY_USER" &>/dev/null; then
  adduser --disabled-password --gecos '' "$DEPLOY_USER"
fi
usermod -aG sudo "$DEPLOY_USER"
# sudo without a password: the account has no password, logins are by SSH key only.
echo "$DEPLOY_USER ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$DEPLOY_USER"
chmod 440 "/etc/sudoers.d/90-$DEPLOY_USER"

HOME_DIR="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$HOME_DIR/.ssh"
KEYS="$HOME_DIR/.ssh/authorized_keys"
touch "$KEYS"
if [[ -n "$SSH_PUBLIC_KEY" ]]; then
  grep -qxF "$SSH_PUBLIC_KEY" "$KEYS" || echo "$SSH_PUBLIC_KEY" >> "$KEYS"
elif [[ -s /root/.ssh/authorized_keys ]]; then
  sort -u "$KEYS" /root/.ssh/authorized_keys -o "$KEYS"
fi
chown "$DEPLOY_USER:$DEPLOY_USER" "$KEYS"
chmod 600 "$KEYS"

log "SSH: keys only, no root login"
if grep -qE '^(ssh-|ecdsa-|sk-)' "$KEYS"; then
  cat > /etc/ssh/sshd_config.d/10-ember.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
  sshd -t
  systemctl reload ssh 2>/dev/null || systemctl restart ssh
else
  echo "WARNING: $DEPLOY_USER has no SSH key, so password and root logins stay ON." >&2
  echo "Rerun with SSH_PUBLIC_KEY='ssh-ed25519 AAAA… you@laptop' to lock SSH down." >&2
fi

log "Firewall"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

log "Automatic security updates"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable --now unattended-upgrades

log "Docker Engine and Compose"
if ! command -v docker &>/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker "$DEPLOY_USER"

log "Directories"
install -d -m 755 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /opt/ember
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /opt/backups

log "Done. In a NEW terminal (keep this one open), check: ssh $DEPLOY_USER@$(hostname -I | awk '{print $1}')"
docker --version
docker compose version
}

main "$@" < /dev/null
