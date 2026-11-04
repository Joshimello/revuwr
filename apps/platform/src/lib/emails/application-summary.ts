import { getResponseRepresentation } from '$lib/response-repr';

const escapeHtml = (value: string): string =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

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
		normalizedHeaders[0] === 'name' &&
		['id', 'username', 'student / staff id'].includes(normalizedHeaders[1])
			? 2
			: headers.length > 4 && ['session', '場次'].includes(normalizedHeaders[0])
				? 1
				: 0;
	const columnGroups: number[][] = [];
	const firstGroupSize = Math.min(4, headers.length);
	columnGroups.push(Array.from({ length: firstGroupSize }, (_, index) => index));
	for (let offset = firstGroupSize; offset < headers.length; ) {
		const group = Array.from({ length: identityColumnCount }, (_, index) => index);
		const availableColumns = 4 - identityColumnCount;
		for (let index = offset; index < Math.min(offset + availableColumns, headers.length); index += 1) {
			group.push(index);
		}
		columnGroups.push(group);
		offset += availableColumns;
	}

	return columnGroups
		.map((columnIndexes, groupIndex) => {
			const columnWidth = `${(100 / columnIndexes.length).toFixed(2)}%`;
			let tableHtml = `
		<table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin: ${groupIndex === 0 ? '10px' : '16px'} 0 10px;">
			<thead>
				<tr style="background-color: #f8f9fa;">`;
			for (const columnIndex of columnIndexes) {
				tableHtml += `<th width="${columnWidth}" style="width: ${columnWidth}; border: 1px solid #dee2e6; padding: 8px; text-align: left; vertical-align: top; overflow-wrap: break-word; font-size: 13px; font-weight: 600;">${escapeHtml(headers[columnIndex] || '')}</th>`;
			}
			tableHtml += `</tr></thead><tbody>`;

			rows.forEach((record, rowIndex) => {
				const isGrandTotal = record[0] === 'Grand Total';
				const background = isGrandTotal
					? '#e3f2fd'
					: rowIndex % 2 === 0
						? '#ffffff'
						: '#f8f9fa';
				tableHtml += `<tr style="background-color: ${background}; ${isGrandTotal ? 'border-top: 2px solid #007bff;' : ''}">`;
				for (const columnIndex of columnIndexes) {
					tableHtml += `<td style="border: 1px solid #dee2e6; padding: 8px; vertical-align: top; overflow-wrap: break-word; white-space: pre-wrap; font-size: 14px; ${isGrandTotal ? 'font-weight: 700;' : ''}">${escapeHtml(record[columnIndex] || '')}</td>`;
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
					page?: number;
				};
			};
		}>;
	};
};

/**
 * Generate HTML email content for application submission confirmation
 */
export function generateApplicationSummaryEmail(application: ExpandedApplication): string {
	const eventName = application.expand?.event?.name || 'Unknown Event';

	// Strip HTML tags from question titles
	const stripHtml = (html: string): string => {
		if (!html) return '';
		return html.replace(/<[^>]*>/g, '').trim();
	};

	// Group responses by page and sort
	const responsesByPage = new Map<number, Array<unknown>>();

	application.expand?.response?.forEach((resp) => {
		if (resp.expand?.question) {
			const page = resp.expand.question.page || 0;
			if (!responsesByPage.has(page)) {
				responsesByPage.set(page, []);
			}
			responsesByPage.get(page)?.push(resp);
		}
	});

	// Sort pages
	const sortedPages = Array.from(responsesByPage.keys()).sort((a, b) => a - b);

	// Generate response HTML
	let responsesHtml = '';

	sortedPages.forEach((pageNum, pageIndex) => {
		if (pageIndex > 0) {
			responsesHtml += '<div style="margin: 20px 0; border-top: 1px solid #ddd;"></div>';
		}

		const responses = responsesByPage.get(pageNum) || [];

		responses.forEach((resp) => {
			const respTyped = resp as {
				expand?: {
					question?: {
						title?: string;
						type?: string;
					};
				};
			};
			const questionTitle = stripHtml(respTyped.expand?.question?.title || '');
			const questionType = respTyped.expand?.question?.type;
			const responseText = getResponseRepresentation(
				resp as import('$lib/response-repr').ExpandedAnswer
			);

			// Skip questions with no response
			if (questionTitle && responseText && responseText.trim() !== '') {
				let displayContent = '';

				// Check if this is a table-type response (member, activity, budget)
				if (['member', 'activity', 'budget'].includes(questionType || '') && responseText) {
					const tableHtml = parseCSVToTable(responseText);
					displayContent = tableHtml || '';
				} else {
					displayContent = escapeHtml(responseText);
				}

				// Only add to email if there's actual content
				if (displayContent) {
					responsesHtml += `
						<div style="margin-bottom: 20px;">
							<div style="font-weight: bold; color: #333; margin-bottom: 8px; padding: 8px; background-color: #f8f9fa; border-left: 3px solid #007bff;">
								${escapeHtml(questionTitle)}
							</div>
							<div style="padding: 8px; background-color: #fff; border: 1px solid #e9ecef; border-radius: 4px; overflow-x: auto;">
								${displayContent}
							</div>
						</div>
					`;
				}
			}
		});
	});

	return `
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Application Submitted</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">

	<div style="text-align: center; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px solid #007bff;">
		<h1 style="color: #007bff; margin-bottom: 10px;">Application Submitted Successfully</h1>
		<p style="color: #666; font-size: 16px;">Your application has been received and is now under review</p>
	</div>

	<div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px;">
		<h2 style="color: #333; margin-top: 0; margin-bottom: 15px;">Event</h2>
		<div style="font-size: 18px; font-weight: 600; color: #007bff;">${escapeHtml(eventName)}</div>
	</div>

	<div style="margin-bottom: 30px;">
		<h2 style="color: #333; margin-bottom: 20px;">Your Responses</h2>
		${responsesHtml || '<p style="color: #666; font-style: italic;">No responses recorded.</p>'}
	</div>



	<div style="margin-top: 40px; text-align: center; color: #666; font-size: 14px; border-top: 1px solid #e9ecef; padding-top: 20px;">
		<p>This is an automated message. Please do not reply to this email.</p>
		<p style="margin: 5px 0;">If you have any questions, please contact the event organizers.</p>
	</div>

</body>
</html>
	`.trim();
}
