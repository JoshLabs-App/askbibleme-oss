# 邮箱登录的等待与借寻到登录（共用，看到 O-63）

正本只在这里，分发方法同 `../bible-catalog/README.md`。接一个新软件：

1. 在页面 / App 级（不是登录窗口）调 `createEmailLoginWait(存储键)`，启动时 `pending()` 有值就 `watch`。
2. 发信成功 `save` 再 `watch`；换邮箱、主动取消 `clear`；窗口重开时用 `pending()` 恢复配对数字。
3. `poll` 里先把会话存好再回 `ok`；服务器 5xx、断网回 `network_error`，不能当成 `expired`。
4. 请求带本机固定的 `deviceId`：服务端只让同一台设备在 2 分钟内再领一次。
5. 安卓「用寻到登录」：打开 `askbibleHandoffUrl(app)`，回跳路由用 `readAuthReturn` 取票据兑换；新 App 还要加进 `lib/auth/app-handoff.ts` 和确认页的 `APPS`。
