export const truncateMiddle = (str: string, num: number, startNum?: number): string => {
    const endLen = Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
    const startLen =
        startNum === undefined ? endLen : Number.isFinite(startNum) ? Math.max(0, Math.floor(startNum)) : 0;

    if (str.length <= startLen + endLen + 3) {
        return str;
    }

    const start = str.slice(0, startLen);
    const end = endLen > 0 ? str.slice(str.length - endLen) : '';
    return `${start}...${end}`;
};
