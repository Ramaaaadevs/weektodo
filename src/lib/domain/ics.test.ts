import { describe, expect, it } from 'vitest';
import { parseIcsTasks, unescapeIcsText } from './ics';

describe('parseIcsTasks', () => {
	it('unescapes RFC 5545 text sequences', () => {
		expect(unescapeIcsText('Line 1\\nLine 2\\, a\\; b\\\\c')).toBe('Line 1\nLine 2, a; b\\c');
	});

	it('parses folded VEVENT blocks, durations, and priority colors', () => {
		const sample = [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'BEGIN:VEVENT',
			'UID:test-1@example.com',
			'DTSTART:20261230T020000Z',
			'DTEND:20261230T043000Z',
			'SUMMARY:[OBE-045] Validasi Batas Input',
			'DESCRIPTION:Fase AUP: Construction 3 | Prioritas: Critical | Ukuran: Ringan\\n',
			' Detail lanjutan\\, penting',
			'END:VEVENT',
			'BEGIN:VEVENT',
			'DTSTART;VALUE=DATE:20261231',
			'SUMMARY:All-day review',
			'DESCRIPTION:Priority: Low',
			'END:VEVENT',
			'END:VCALENDAR'
		].join('\r\n');

		const tasks = parseIcsTasks(sample);
		expect(tasks).toHaveLength(2);
		expect(tasks[0].title).toBe('[OBE-045] Validasi Batas Input');
		expect(tasks[0].durationMinutes).toBe(150);
		expect(tasks[0].color).toBe('#ef4444');
		expect(tasks[0].notes).toContain('Detail lanjutan, penting');

		expect(tasks[1].scheduledDate).toBe('2026-12-31');
		expect(tasks[1].startMinute).toBeNull();
		expect(tasks[1].durationMinutes).toBeNull();
		expect(tasks[1].color).toBe('#10b981');
	});
});
