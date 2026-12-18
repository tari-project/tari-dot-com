import { describe, expect, it } from 'vitest';
import { getTextColorForBg, getValidHexColor, isColorDark, isValidImage } from './utils';

describe('getValidHexColor', () => {
    it('accepts valid 3-, 4-, 6-, and 8-digit hex colors', () => {
        expect(getValidHexColor('#abc')).toBe('#abc');
        expect(getValidHexColor('#abcd')).toBe('#abcd');
        expect(getValidHexColor('#1a2b3c')).toBe('#1a2b3c');
        expect(getValidHexColor('#1a2b3cff')).toBe('#1a2b3cff');
    });

    it('rejects 7-digit and other malformed hex strings', () => {
        expect(getValidHexColor('#1234567')).toBe('#595959');
        expect(getValidHexColor('#12345')).toBe('#595959');
        expect(getValidHexColor('#12')).toBe('#595959');
        expect(getValidHexColor('#123456789')).toBe('#595959');
        expect(getValidHexColor('#zzzzzz')).toBe('#595959');
        expect(getValidHexColor('123456', '#000000')).toBe('#000000');
    });
});

describe('isColorDark and getTextColorForBg', () => {
    it('evaluates 3- and 6-digit hex colors accurately', () => {
        expect(isColorDark('#000')).toBe(true);
        expect(isColorDark('#000000')).toBe(true);
        expect(isColorDark('#fff')).toBe(false);
        expect(isColorDark('#ffffff')).toBe(false);
        expect(getTextColorForBg('#111111')).toBe('#fff');
        expect(getTextColorForBg('#f5f5f5')).toBe('#161616');
    });

    it('supports 4-digit #RGBA and 8-digit #RRGGBBAA hex colors', () => {
        expect(isColorDark('#000f')).toBe(true);
        expect(isColorDark('#101010ff')).toBe(true);
        expect(getTextColorForBg('#000000cc')).toBe('#fff');
        expect(isColorDark('#ffff')).toBe(false);
        expect(isColorDark('#fefefeff')).toBe(false);
        expect(getTextColorForBg('#ffffffff')).toBe('#161616');
    });

    it('returns false for non-hex strings instead of coercing NaN to black', () => {
        expect(isColorDark('#zzzzzz')).toBe(false);
        expect(isColorDark('nothex')).toBe(false);
        expect(isColorDark('#1234567')).toBe(false);
        expect(isColorDark('##000000')).toBe(false);
        expect(getTextColorForBg('#zzzzzz')).toBe('#161616');
    });
});

describe('isValidImage', () => {
    it('accepts safe https/http and relative image URLs including query strings and fragments', () => {
        expect(isValidImage('https://cdn.tari.com/logo.png')).toBe(true);
        expect(isValidImage('https://cdn.tari.com/logo.svg?v=2#icon')).toBe(true);
        expect(isValidImage('http://example.com/banner.JPEG?w=400')).toBe(true);
        expect(isValidImage('/assets/exchanges/logo.jpg?cache=1')).toBe(true);
        expect(isValidImage('images/logo.png')).toBe(true);
    });

    it('rejects dangerous schemes, protocol-relative URLs, control chars, and extension spoofing in query strings', () => {
        expect(isValidImage('javascript:alert(1)//.png')).toBe(false);
        expect(isValidImage('  JAVASCRIPT:alert(1)//.svg')).toBe(false);
        expect(isValidImage('java\nscript:alert(1)//.png')).toBe(false);
        expect(isValidImage('data:image/svg+xml,<svg onload=alert(1)/>.svg')).toBe(false);
        expect(isValidImage('vbscript:msgbox(1).jpg')).toBe(false);
        expect(isValidImage('//evil.example/logo.png')).toBe(false);
        expect(isValidImage('https://evil.example/page.html?.png')).toBe(false);
        expect(isValidImage('https://evil.example/page.html#.svg')).toBe(false);
        expect(isValidImage('https://cdn.tari.com/logo.png.html')).toBe(false);
        expect(isValidImage('')).toBe(false);
        expect(isValidImage(undefined)).toBe(false);
    });
});
