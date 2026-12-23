const escapeHtml = (value: string): string =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

const copy = {
	zh: {
		subject: (event: string) => `申請連結 - ${event}`,
		intro: '請點選下方按鈕，開始或繼續您的申請：',
		button: '開始申請',
		expiry: '此連結 24 小時內有效，且只能使用一次。',
		later: '之後若要繼續填寫，請至以下頁面重新寄送連結：',
		ignore: '若您沒有提出申請，請忽略這封信。此信為系統自動寄出，請勿直接回覆。'
	},
	en: {
		subject: (event: string) => `Your application link - ${event}`,
		intro: 'Use the button below to start or continue your application:',
		button: 'Open my application',
		expiry: 'This link works once and expires in 24 hours.',
		later: 'To come back later, request a new link here:',
		ignore: 'If you did not request this, you can ignore this email. Please do not reply to it.'
	}
};

/** Nothing the visitor typed appears here, because the address is not verified yet. */
export function generateGuestLinkEmail(
	eventName: string,
	link: string,
	returnUrl: string,
	language: 'en' | 'zh'
) {
	const text = copy[language];
	return {
		subject: text.subject(eventName),
		html: `<!DOCTYPE html>
<html lang="${language === 'zh' ? 'zh-Hant' : 'en'}">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
	<h1 style="font-size: 20px;">${escapeHtml(eventName)}</h1>
	<p>${text.intro}</p>
	<p style="margin: 28px 0;"><a href="${escapeHtml(link)}" style="display: inline-block; background: #18181b; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600;">${text.button}</a></p>
	<p>${text.expiry}</p>
	<p>${text.later}<br><a href="${escapeHtml(returnUrl)}">${escapeHtml(returnUrl)}</a></p>
	<p style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e5e5; color: #666; font-size: 13px;">${text.ignore}</p>
</body>
</html>`
	};
}
