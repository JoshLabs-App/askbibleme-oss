// 登录页：连不上登录服务器时不能一直转圈，要停下并给「重试」。来源：fix(登录) 连不上不再一直转圈。
// 不会真的发信：发信接口在这里被假回应，其他登录请求一律当断网。
export default [
  {
    id: 'login-offline',
    name: '登录：发信后服务器断线，停下给重试；点重试能恢复等待',
    async run({ page, ctx, h, step, go }) {
      let offline = true;
      await ctx.route(/\/v1\/auth\/(?!sso)/, (route) => {
        const u = route.request().url();
        if (u.includes('/v1/auth/otp/send')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, pendingId: 'flow-test', pick: 42 }) });
        if (offline) return route.abort('internetdisconnected');
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'pending' }) }); // 409 = 还在等用户点邮件
      });
      await go('/login');
      step('填邮箱并发送');
      await page.getByRole('textbox').first().fill('flow-test@example.com');
      await page.keyboard.press('Enter');
      step('服务器断线，等提示');
      await h.waitFor(async () => (await page.getByRole('alert').count()) > 0, '连不上服务器时没有停下给提示（一直转圈）', 20000);
      const retry = page.getByRole('button', { name: '重试', exact: true }).first();
      await h.waitFor(() => retry.isVisible(), '提示出来了但没有「重试」按钮', 4000);
      step('网络恢复，点重试');
      offline = false;
      await retry.click();
      await h.waitFor(async () => (await page.getByRole('alert').count()) === 0, '点重试后提示没消失（没恢复等待）');
    },
  },
];
