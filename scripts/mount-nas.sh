#!/bin/bash
# macOS：从钥匙串读取 NAS SMB 密码并挂载共享。
# 使用前请确认已通过 security add-internet-password 写入与下方 NAS_IP / NAS_USER / 端口 445 一致的条目。

set -euo pipefail

MOUNT_POINT="${MOUNT_POINT:-$HOME/NAS}"
NAS_IP="${NAS_IP:-192.168.50.111}"
NAS_USER="${NAS_USER:-harveyclaw}"
SHARE="${SHARE:-Library}"
SMB_PORT="${SMB_PORT:-445}"

mkdir -p "$MOUNT_POINT"

if mount | grep -q " on ${MOUNT_POINT} "; then
  echo "NAS 已挂载：$MOUNT_POINT"
  exit 0
fi

PASSWORD="$(security find-internet-password -s "$NAS_IP" -a "$NAS_USER" -P "$SMB_PORT" -w 2>/dev/null || true)"
if [[ -z "${PASSWORD}" ]]; then
  echo "错误：无法从钥匙串读取密码。请检查是否与 add-internet-password 的 -s / -a / -P 一致。" >&2
  exit 1
fi

mount -t smbfs "//${NAS_USER}:${PASSWORD}@${NAS_IP}/${SHARE}" "$MOUNT_POINT"
echo "NAS 挂载成功：$MOUNT_POINT"
