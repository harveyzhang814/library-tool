# 将 QNAP NAS 通过 SMB 挂载到本地

## macOS

### 方法一：Finder 图形界面（临时挂载）

1. 打开 Finder，菜单栏选择 **前往 → 连接服务器**（或按 `⌘K`）
2. 输入地址：
   ```
   smb://192.168.x.x/共享文件夹名
   ```
3. 输入 NAS 用户名和密码，点击**连接**
4. 挂载成功后路径为 `/Volumes/共享文件夹名`

> 重启或注销后挂载会断开，需重新连接。

---

### 方法二：命令行手动挂载（临时）

```bash
# 创建挂载点
sudo mkdir -p /Volumes/NAS

# 挂载（替换 IP、用户名、密码、共享文件夹名）
sudo mount -t smbfs //用户名:密码@192.168.x.x/共享文件夹名 /Volumes/NAS
```

卸载：
```bash
sudo umount /Volumes/NAS
```

---

### 方法三：开机自动挂载（推荐）

#### 步骤 1：将密码存入 Keychain

避免在配置文件中明文存储密码：

```bash
security add-internet-password \
  -s "192.168.x.x" \
  -a "你的NAS用户名" \
  -w "你的NAS密码" \
  -D "network password" \
  -P 445
```

#### 步骤 2：创建挂载脚本

新建文件 `~/mount-nas.sh`：

```bash
#!/bin/bash
MOUNT_POINT="/Volumes/NAS"
NAS_IP="192.168.x.x"
NAS_USER="你的NAS用户名"
SHARE="共享文件夹名"

mkdir -p "$MOUNT_POINT"

if ! mount | grep -q "$MOUNT_POINT"; then
  PASSWORD=$(security find-internet-password -s "$NAS_IP" -a "$NAS_USER" -w 2>/dev/null)
  mount -t smbfs "//${NAS_USER}:${PASSWORD}@${NAS_IP}/${SHARE}" "$MOUNT_POINT"
  echo "NAS 挂载成功：$MOUNT_POINT"
else
  echo "NAS 已挂载"
fi
```

赋予执行权限：
```bash
chmod +x ~/mount-nas.sh
```

#### 步骤 3：设置登录时自动运行

1. 打开**系统设置 → 通用 → 登录项**
2. 点击 `+`，选择上面创建的 `mount-nas.sh`

或使用 launchd（更可靠）：

新建文件 `~/Library/LaunchAgents/com.librarian.nas-mount.plist`：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.librarian.nas-mount</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>/Users/你的用户名/mount-nas.sh</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>/tmp/nas-mount.log</string>
  <key>StandardErrorPath</key>
  <string>/tmp/nas-mount.log</string>
</dict>
</plist>
```

加载：
```bash
launchctl load ~/Library/LaunchAgents/com.librarian.nas-mount.plist
```

---

## Windows

### 方法一：文件资源管理器（图形界面）

1. 打开**文件资源管理器**，右键**此电脑 → 映射网络驱动器**
2. 选择驱动器盘符（如 `Z:`）
3. 文件夹填写：
   ```
   \\192.168.x.x\共享文件夹名
   ```
4. 勾选**登录时重新连接**，点击**完成**
5. 输入 NAS 用户名和密码

挂载后路径为 `Z:\`，在 `.env` 中设置：
```
NAS_ROOT=Z:\
```

### 方法二：命令行

```bat
net use Z: \\192.168.x.x\共享文件夹名 /user:用户名 密码 /persistent:yes
```

---

## Linux

### 临时挂载

```bash
sudo apt install cifs-utils   # Debian/Ubuntu
sudo dnf install cifs-utils   # Fedora/RHEL

sudo mkdir -p /mnt/nas
sudo mount -t cifs //192.168.x.x/共享文件夹名 /mnt/nas \
  -o username=用户名,password=密码,uid=$(id -u),gid=$(id -g)
```

### 开机自动挂载（/etc/fstab）

将密码存入凭据文件 `~/.nas-credentials`：
```
username=你的NAS用户名
password=你的NAS密码
```

设置权限：
```bash
chmod 600 ~/.nas-credentials
```

在 `/etc/fstab` 末尾添加：
```
//192.168.x.x/共享文件夹名  /mnt/nas  cifs  credentials=/home/你的用户名/.nas-credentials,uid=1000,gid=1000,_netdev  0  0
```

验证：
```bash
sudo mount -a
```

---

## 确认挂载成功

挂载完成后，验证路径可访问：

```bash
# macOS / Linux
ls /Volumes/NAS
ls /mnt/nas

# Windows
dir Z:\
```

然后更新 `backend/.env`：

```env
# macOS
NAS_ROOT=/Volumes/NAS

# Linux
NAS_ROOT=/mnt/nas

# Windows
NAS_ROOT=Z:\
```

---

## 常见问题

**挂载后访问很慢**

在挂载选项中加入 `nobrl`（禁用字节范围锁），可改善部分 NAS 的访问速度：

```bash
# Linux
sudo mount -t cifs ... -o ...,nobrl
```

**macOS 提示"连接失败"**

检查 QNAP 管理界面是否已启用 SMB 服务：**控制台 → 网络与文件服务 → Win/Mac/NFS → Microsoft 网络**，确认 SMB 已开启。

**Windows 无法连接，提示凭据错误**

进入**控制面板 → 凭据管理器 → Windows 凭据**，删除旧的 NAS 凭据后重新连接。

**重启后挂载断开（macOS）**

推荐使用 launchd 方案（见上方方法三），比登录项更可靠，支持网络就绪后再挂载。
