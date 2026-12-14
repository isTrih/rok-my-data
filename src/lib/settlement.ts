/** 金额只读取作者可见字段。明确标注不含手续费的同名列优先，含费版本不能用来推算。 */
export function numeric(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim().replace(/[,，¥￥]/g, "");
  return text && Number.isFinite(Number(text)) ? Number(text) : null;
}

const currency = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function money(value: unknown) {
  const amount = numeric(value);
  return amount === null ? "—" : "¥" + currency.format(amount);
}

export function authorAmounts(fields: Record<string,unknown>) {
  const amounts = new Map<string, { value: number | null; priority: number }>();
  for (const [source, raw] of Object.entries(fields)) {
    const compact = source.replace(/[()（）【】\s_-]/g, "");
    const label = compact.replace(/(?:不含|不带|无|未含|不计|不包含)(?:手续费|服务费)/g, "");
    if (/手续费|服务费|<x>|含费|含税|税后|税前/i.test(label)) continue;
    if (label !== "合计" && !/^(视频|直播|权益).*(激励|奖金|奖励)$/.test(label)) continue;
    const priority = label === compact ? 0 : 1;
    if ((amounts.get(label)?.priority ?? -1) < priority) amounts.set(label, {value:numeric(raw), priority});
  }
  const items = Array.from(amounts, ([name, {value}]) => ({name,value}))
    .filter(item => item.name !== "合计" && item.value !== null && item.value !== 0)
    .sort((a,b) => "视直权".indexOf(a.name[0]!) - "视直权".indexOf(b.name[0]!));
  return { total: amounts.get("合计")?.value ?? null, items };
}
