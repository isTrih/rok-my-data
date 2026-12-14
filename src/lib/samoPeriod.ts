const monthNames = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];

/** 活动名称可能省略年份，例如「万龙11月18期」。按北京时间判断紧接着的一个自然月。 */
export function isDataConfirmationMonth(period: string, now = Date.now()): boolean {
  const match = period.normalize("NFKC").match(/(?:^|[^0-9])(?:(20\d{2}|\d{2})\s*年\s*)?(0?[1-9]|1[0-2]|十[一二]?|[一二三四五六七八九])\s*月/);
  if (!match) return false;
  const month = Number(match[2]) || monthNames.indexOf(match[2]!) + 1;
  const beijing = new Date(now + 8 * 3600_000);
  if (beijing.getUTCMonth() !== month % 12) return false;
  if (!match[1]) return true;
  const year = Number(match[1]) + (match[1].length === 2 ? 2000 : 0);
  return beijing.getUTCFullYear() === year + (month === 12 ? 1 : 0);
}
