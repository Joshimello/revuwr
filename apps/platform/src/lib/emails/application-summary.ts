import {
	getResponseRepresentation,
	grandTotalLabels,
	type ExpandedAnswer
} from '$lib/response-repr';

const escapeHtml = (value: string): string =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

const copy = {
	zh: {
		subject: (event: string) => `申請已提交 - ${event}`,
		event: '活動',
		greeting: (name: string) => `${name} 您好：`,
		intro: '我們已收到您的申請，目前等待審查。以下是您填寫的內容：',
		empty: '沒有填寫任何內容。',
		footer: '此信為系統自動寄出，請勿直接回覆。如有疑問，請聯絡主辦單位。'
	},
	en: {
		subject: (event: string) => `Application submitted - ${event}`,
		event: 'Event',
		greeting: (name: string) => `Hello ${name},`,
		intro:
			'We have received your application and it is now waiting for review. Here is what you submitted:',
		empty: 'No responses recorded.',
		footer: 'This is an automated message. Please contact the organizers with any questions.'
	}
};

/**
 * Parse CSV string into HTML table
 */
function parseCSVToTable(csvString: string): string {
	if (!csvString.trim()) return '';

	const records: string[][] = [];
	let row: string[] = [];
	let current = '';
	let inQuotes = false;
	const csv = csvString.trim();

	for (let index = 0; index < csv.length; index += 1) {
		const character = csv[index];
		if (character === '"') {
			if (inQuotes && csv[index + 1] === '"') {
				current += '"';
				index += 1;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (character === ',' && !inQuotes) {
			row.push(current.trim());
			current = '';
		} else if ((character === '\n' || character === '\r') && !inQuotes) {
			if (character === '\r' && csv[index + 1] === '\n') index += 1;
			row.push(current.trim());
			records.push(row);
			row = [];
			current = '';
		} else {
			current += character;
		}
	}
	row.push(current.trim());
	records.push(row);

	if (records.length < 2) return '';
	const [headers, ...rows] = records;
	const normalizedHeaders = headers.map((header) => header.trim().toLowerCase());
	const identityColumnCount =
		headers.length > 4 &&
		['name', '姓名'].includes(normalizedHeaders[0]) &&
		[
			'id',
			'student id',
			'username',
			'student / staff id',
			'編號',
			'學號',
			'學號 / 員工編號'
		].includes(normalizedHeaders[1])
			? 2
			: headers.length > 4 && ['session', '場次'].includes(normalizedHeaders[0])
				? 1
				: 0;
	const columnGroups: number[][] = [];
	const firstGroupSize = Math.min(4, headers.length);
	columnGroups.push(Array.from({ length: firstGroupSize }, (_, index) => index));
	for (let offset = firstGroupSize; offset < headers.length;) {
		const group = Array.from({ length: identityColumnCount }, (_, index) => index);
		const availableColumns = 4 - identityColumnCount;
		for (
			let index = offset;
			index < Math.min(offset + availableColumns, headers.length);
			index += 1
		) {
			group.push(index);
		}
		columnGroups.push(group);
		offset += availableColumns;
	}

	return columnGroups
		.map((columnIndexes, groupIndex) => {
			const columnWidth = `${(100 / columnIndexes.length).toFixed(2)}%`;
			let tableHtml = `
		<table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin: ${groupIndex === 0 ? '0' : '12px'} 0 0;">
			<thead>
				<tr style="background-color: #fafafa;">`;
			for (const columnIndex of columnIndexes) {
				tableHtml += `<th width="${columnWidth}" style="width: ${columnWidth}; border: 1px solid #e5e5e5; padding: 8px; text-align: left; vertical-align: top; overflow-wrap: break-word; font-size: 13px; font-weight: 600;">${escapeHtml(headers[columnIndex] || '')}</th>`;
			}
			tableHtml += `</tr></thead><tbody>`;

			rows.forEach((record, rowIndex) => {
				const isGrandTotal =
					rowIndex === rows.length - 1 && Object.values(grandTotalLabels).includes(record[0]);
				tableHtml += `<tr${isGrandTotal ? ' style="background-color: #fafafa;"' : ''}>`;
				for (const columnIndex of columnIndexes) {
					tableHtml += `<td style="border: 1px solid #e5e5e5; padding: 8px; vertical-align: top; overflow-wrap: break-word; white-space: pre-wrap; font-size: 14px; ${isGrandTotal ? 'font-weight: 700;' : ''}">${escapeHtml(record[columnIndex] || '')}</td>`;
				}
				tableHtml += `</tr>`;
			});

			return `${tableHtml}</tbody></table>`;
		})
		.join('');
}

type ExpandedApplication = {
	id: string;
	serial?: number;
	expand?: {
		event?: {
			name?: string;
			responsePrefix?: string;
		};
		responder?: {
			name?: string;
			email?: string;
		};
		response?: Array<{
			expand?: {
				question?: {
					title?: string;
					type?: string;
					page?: number;
				};
			};
		}>;
	};
};

/**
 * Generate the email that confirms a submission and repeats the submitted answers
 */
export function generateApplicationSummaryEmail(
	application: ExpandedApplication,
	name: string,
	language: 'en' | 'zh'
) {
	const text = copy[language];
	const eventName = application.expand?.event?.name || text.event;
	const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').trim();

	const answers = (application.expand?.response ?? [])
		.filter((answer) => answer.expand?.question)
		.sort((a, b) => (a.expand?.question?.page || 0) - (b.expand?.question?.page || 0));

	const answersHtml = answers
		.map((answer) => {
			const question = answer.expand?.question;
			const title = stripHtml(question?.title || '');
			const response = getResponseRepresentation(answer as unknown as ExpandedAnswer, language);
			if (!title || !response.trim()) return '';

			const isTable = ['member', 'activity', 'budget'].includes(question?.type || '');
			const content = isTable
				? parseCSVToTable(response)
				: `<div style="white-space: pre-wrap; overflow-wrap: break-word;">${escapeHtml(response)}</div>`;
			if (!content) return '';

			return `
	<div style="margin: 0 0 24px;">
		<div style="margin: 0 0 6px; font-weight: 600;">${escapeHtml(title)}</div>
		${content}
	</div>`;
		})
		.join('');

	return {
		subject: text.subject(eventName),
		html: `<!DOCTYPE html>
<html lang="${language === 'zh' ? 'zh-Hant' : 'en'}">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
	<h1 style="font-size: 20px;">${escapeHtml(eventName)}</h1>
	<p>${escapeHtml(text.greeting(name))}</p>
	<p style="margin-bottom: 28px;">${text.intro}</p>
	${answersHtml || `<p>${text.empty}</p>`}
	<p style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e5e5; color: #666; font-size: 13px;">${text.footer}</p>
</body>
</html>`
	};
}
