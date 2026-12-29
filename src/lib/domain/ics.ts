export interface ParsedIcsTask {
	uid: string | null;
	title: string;
	notes: string | null;
	scheduledDate: string;
	startMinute: number | null;
	durationMinutes: number | null;
	color: string | null;
}

const PRIORITY_COLOR_MAP: Record<string, string> = {
	critical: '#ef4444',
	high: '#f59e0b',
	medium: '#3b82f6',
	low: '#10b981'
};

export function unescapeIcsText(value: string): string {
	return value
		.replace(/\\n/gi, '\n')
		.replace(/\\,/g, ',')
		.replace(/\\;/g, ';')
		.replace(/\\\\/g, '\\')
		.trim();
}

function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

function toLocalDateKey(date: Date): string {
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseIcsProperty(line: string): { name: string; params: string; value: string } | null {
	const colonIndex = line.indexOf(':');
	if (colonIndex === -1) return null;
	const rawName = line.slice(0, colonIndex);
	const value = line.slice(colonIndex + 1);
	const semiIndex = rawName.indexOf(';');
	if (semiIndex === -1) {
		return { name: rawName.toUpperCase(), params: '', value };
	}
	return {
		name: rawName.slice(0, semiIndex).toUpperCase(),
		params: rawName.slice(semiIndex + 1).toUpperCase(),
		value
	};
}

function parseIcsDate(value: string, params: string): { date: Date; isAllDay: boolean } | null {
	const v = value.trim();
	// All-day date: YYYYMMDD
	if (params.includes('VALUE=DATE') || /^\d{8}$/.test(v)) {
		const m = /^(\d{4})(\d{2})(\d{2})/.exec(v);
		if (!m) return null;
		return {
			date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0),
			isAllDay: true
		};
	}

	// Date-time: YYYYMMDDTHHMMSS(Z?)
	const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
	if (!m) return null;

	const year = Number(m[1]);
	const month = Number(m[2]) - 1;
	const day = Number(m[3]);
	const hour = Number(m[4]);
	const minute = Number(m[5]);
	const second = Number(m[6]);

	if (m[7] === 'Z') {
		return {
			date: new Date(Date.UTC(year, month, day, hour, minute, second)),
			isAllDay: false
		};
	}
	return {
		date: new Date(year, month, day, hour, minute, second),
		isAllDay: false
	};
}

function detectPriorityColor(notes: string | null): string | null {
	if (!notes) return null;
	const match = /(?:prioritas|priority)\s*:\s*([^|\n,]+)/i.exec(notes);
	if (!match) return null;
	const key = match[1].trim().toLowerCase();
	return PRIORITY_COLOR_MAP[key] ?? null;
}

export function parseIcsTasks(rawIcs: string): ParsedIcsTask[] {
	const unfolded = rawIcs.replace(/\r?\n[ \t]/g, '');
	const lines = unfolded.split(/\r?\n/);

	const tasks: ParsedIcsTask[] = [];
	let inEvent = false;
	let uid: string | null = null;
	let summary = '';
	let description: string | null = null;
	let dtStart: { date: Date; isAllDay: boolean } | null = null;
	let dtEnd: { date: Date; isAllDay: boolean } | null = null;

	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed === 'BEGIN:VEVENT') {
			inEvent = true;
			uid = null;
			summary = '';
			description = null;
			dtStart = null;
			dtEnd = null;
			continue;
		}
		if (trimmed === 'END:VEVENT') {
			if (inEvent && summary && dtStart) {
				let startMinute: number | null = null;
				let durationMinutes: number | null = null;
				if (!dtStart.isAllDay) {
					startMinute = dtStart.date.getHours() * 60 + dtStart.date.getMinutes();
					if (dtEnd && !dtEnd.isAllDay) {
						const diffMin = Math.round((dtEnd.date.getTime() - dtStart.date.getTime()) / 60000);
						durationMinutes = diffMin > 0 ? diffMin : 60;
					} else {
						durationMinutes = 60;
					}
				}

				tasks.push({
					uid,
					title: summary,
					notes: description && description.length > 0 ? description : null,
					scheduledDate: toLocalDateKey(dtStart.date),
					startMinute,
					durationMinutes,
					color: detectPriorityColor(description)
				});
			}
			inEvent = false;
			continue;
		}
		if (!inEvent) continue;

		const prop = parseIcsProperty(line);
		if (!prop) continue;

		switch (prop.name) {
			case 'UID':
				uid = prop.value.trim() || null;
				break;
			case 'SUMMARY':
				summary = unescapeIcsText(prop.value);
				break;
			case 'DESCRIPTION':
				description = unescapeIcsText(prop.value);
				break;
			case 'DTSTART':
				dtStart = parseIcsDate(prop.value, prop.params);
				break;
			case 'DTEND':
				dtEnd = parseIcsDate(prop.value, prop.params);
				break;
		}
	}

	tasks.sort((a, b) => {
		const dateCmp = a.scheduledDate.localeCompare(b.scheduledDate);
		if (dateCmp !== 0) return dateCmp;
		return (a.startMinute ?? -1) - (b.startMinute ?? -1);
	});

	return tasks;
}
