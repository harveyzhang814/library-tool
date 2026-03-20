#!/bin/bash
set -euo pipefail

BACKEND_PORT="${BACKEND_PORT:-3000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

kill_port() {
  local port="$1"

  if ! command -v lsof >/dev/null 2>&1; then
    echo "错误：缺少 lsof，无法检测端口占用（port=$port）。" >&2
    exit 1
  fi

  local pids
  pids="$(lsof -ti "tcp:${port}" 2>/dev/null || true)"
  if [[ -z "${pids}" ]]; then
    return 0
  fi

  echo "检测到端口 ${port} 被占用，准备关闭进程：${pids}"
  kill -TERM ${pids} 2>/dev/null || true

  local deadline=$((SECONDS + 3))
  while [[ -n "$(lsof -ti "tcp:${port}" 2>/dev/null || true)" && ${SECONDS} -lt ${deadline} ]]; do
    sleep 0.2
  done

  pids="$(lsof -ti "tcp:${port}" 2>/dev/null || true)"
  if [[ -n "${pids}" ]]; then
    echo "端口 ${port} 仍被占用，强制结束进程：${pids}"
    kill -KILL ${pids} 2>/dev/null || true
  fi
}

cleanup_children() {
  # 仅杀 npm 父进程可能无法结束其子进程（tsx/vite）。
  # 这里按端口清理，确保退出时端口被释放。
  kill_port "${BACKEND_PORT}" || true
  kill_port "${FRONTEND_PORT}" || true
}

trap cleanup_children EXIT INT TERM

if [[ "${1:-}" == "stop" ]]; then
  kill_port "${BACKEND_PORT}"
  kill_port "${FRONTEND_PORT}"
  echo "已停止（若存在）占用 ${BACKEND_PORT}/${FRONTEND_PORT} 的历史服务。"
  exit 0
fi

kill_port "${BACKEND_PORT}"
kill_port "${FRONTEND_PORT}"

echo "启动后端（port=${BACKEND_PORT}）..."
npm run dev -w backend &
BACKEND_PID="$!"

echo "启动前端（port=${FRONTEND_PORT}）..."
npm run dev -w frontend &
FRONTEND_PID="$!"

exit_code=0
while true; do
  if ! kill -0 "${BACKEND_PID}" 2>/dev/null; then
    wait "${BACKEND_PID}" || exit_code=$?
    break
  fi
  if ! kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    wait "${FRONTEND_PID}" || exit_code=$?
    break
  fi
  sleep 0.5
done

exit "${exit_code}"
