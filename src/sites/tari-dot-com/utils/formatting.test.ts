import { describe, expect, it, vi, afterEach } from 'vitest';
import { formatBlockNumber, formatReward, parseBlockTimestampMs, timeAgo } from './formatting';

describe('formatting utilities', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    describe('parseBlockTimestampMs', () => {
        it('parses ISO-8601 timestamps with Z or explicit offsets without NaN', () => {
            expect(parseBlockTimestampMs('2026-12-15T06:50:00Z')).toBe(Date.parse('2026-12-15T06:50:00Z'));
            expect(parseBlockTimestampMs('2026-12-15T08:50:00+02:00')).toBe(Date.parse('2026-12-15T06:50:00Z'));
            expect(parseBlockTimestampMs('2026-12-15 06:50:00 UTC')).toBe(Date.parse('2026-12-15T06:50:00Z'));
        });

        it('parses bare UTC timestamps and Unix epoch seconds/milliseconds', () => {
            expect(parseBlockTimestampMs('2026-12-15 06:50:00')).toBe(Date.parse('2026-12-15T06:50:00Z'));
            expect(parseBlockTimestampMs('1765781400')).toBe(1765781400 * 1000);
            expect(parseBlockTimestampMs('1765781400123')).toBe(1765781400123);
            expect(parseBlockTimestampMs(1765781400)).toBe(1765781400 * 1000);
        });

        it('returns null on empty or invalid timestamp strings', () => {
            expect(parseBlockTimestampMs('')).toBeNull();
            expect(parseBlockTimestampMs('   ')).toBeNull();
            expect(parseBlockTimestampMs('not-a-timestamp')).toBeNull();
            expect(parseBlockTimestampMs(-1)).toBeNull();
        });
    });

    describe('timeAgo', () => {
        it('formats elapsed seconds, minutes, hours, and days across ISO and bare UTC timestamps', () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-12-15T07:00:00Z'));

            expect(timeAgo('2026-12-15T06:59:45Z')).toBe('15 secs');
            expect(timeAgo('2026-12-15 06:59:59')).toBe('1 sec');
            expect(timeAgo('2026-12-15T06:55:00Z')).toBe('5 mins');
            expect(timeAgo('2026-12-15T05:00:00Z')).toBe('2 hours');
            expect(timeAgo('2026-12-12T07:00:00Z')).toBe('3 days');
        });

        it('clamps future timestamps caused by clock skew and handles invalid timestamps safely', () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-12-15T07:00:00Z'));

            expect(timeAgo('2026-12-15T07:00:05Z')).toBe('0 sec');
            expect(timeAgo('invalid-date')).toBe('0 sec');
        });
    });

    describe('formatReward and formatBlockNumber', () => {
        it('formats rewards and block heights accurately', () => {
            expect(formatReward(950)).toBe('950');
            expect(formatReward(250_000)).toBe('250.0K');
            expect(formatReward(2_500_000)).toBe('2.5M');
            expect(formatReward(3_000_000_000)).toBe('3.0B');
            expect(formatBlockNumber('1234567')).toBe('1,234,567');
        });
    });
});
