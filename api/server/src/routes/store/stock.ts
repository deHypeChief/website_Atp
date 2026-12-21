import Product from "./product.model";

/**
 * Holding and returning stock. Every change is a single conditional update per order line,
 * so two buyers can never both take the last item: the second update finds no stock and
 * changes nothing, and the whole hold is undone.
 *
 * A product with sizes keeps its stock in `variants` (one row per size, or per size and
 * colour); its colour rows and total are kept equal to the sums of those rows.
 */
type Line = { product: any, quantity: number, size?: string, color?: string, name?: string };

const usesVariants = (product: any) => Array.isArray(product?.variants) && product.variants.length > 0;

function change(product: any, line: Line, sign: 1 | -1) {
  const q = line.quantity;
  const size = String(line.size || ""), color = String(line.color || "");
  const filter: any = { _id: product._id };
  const inc: any = { stock: sign * q };
  const arrayFilters: any[] = [];
  if (sign < 0) filter.stock = { $gte: q };
  if (usesVariants(product)) {
    const variantColor = product.colors?.length ? color : "";
    if (sign < 0) filter.variants = { $elemMatch: { size, color: variantColor, stock: { $gte: q } } };
    inc["variants.$[v].stock"] = sign * q;
    arrayFilters.push({ "v.size": size, "v.color": variantColor });
  }
  if (color && product.colors?.length) {
    if (sign < 0 && !usesVariants(product)) filter.colors = { $elemMatch: { name: color, stock: { $gte: q } } };
    inc["colors.$[c].stock"] = sign * q;
    arrayFilters.push({ "c.name": color });
  }
  return { filter, update: { $inc: inc }, options: arrayFilters.length ? { arrayFilters } : {} };
}

/** How many of this line's size and colour are left, for messages. */
export function availableFor(product: any, size = "", color = "") {
  if (usesVariants(product)) {
    const variantColor = product.colors?.length ? color : "";
    return product.variants.find((v: any) => v.size === size && (v.color || "") === variantColor)?.stock ?? 0;
  }
  if (color && product.colors?.length) return product.colors.find((c: any) => c.name === color)?.stock ?? 0;
  return product.stock ?? 0;
}

/**
 * Takes the stock for every line, or none of it. Returns the line that could not be
 * filled when it fails.
 */
export async function holdStock(lines: Line[]): Promise<{ ok: true } | { ok: false, line: Line }> {
  const products = await Product.find({ _id: { $in: lines.map(l => l.product) } });
  const done: Line[] = [];
  for (const line of lines) {
    const product = products.find(p => String(p._id) === String(line.product));
    if (!product) { await releaseStock(done); return { ok: false, line }; }
    const { filter, update, options } = change(product, line, -1);
    const result = await Product.updateOne(filter, update, options);
    if (!result.modifiedCount) { await releaseStock(done); return { ok: false, line }; }
    done.push(line);
  }
  return { ok: true };
}

/** Puts stock back, for an order that expired, was cancelled or was refunded. */
export async function releaseStock(lines: Line[]) {
  if (!lines.length) return;
  const products = await Product.find({ _id: { $in: lines.map(l => l.product) } });
  for (const line of lines) {
    const product = products.find(p => String(p._id) === String(line.product));
    if (!product) continue; // deleted products have nothing to return to
    const { filter, update, options } = change(product, line, 1);
    await Product.updateOne(filter, update, options);
  }
}

/**
 * Tidies what the admin sends: sizes, colours and per-size stock, with totals worked out
 * from the most detailed level given.
 */
export function readStock(data: any) {
  const sizes: string[] = Array.isArray(data.sizes) ? [...new Set(data.sizes.map((s: any) => String(s).trim()).filter(Boolean))] as string[] : [];
  const seen = new Set<string>();
  const colors = (Array.isArray(data.colors) ? data.colors : []).map((entry: any) => ({
    name: String(typeof entry === "string" ? entry : entry?.name ?? "").trim(),
    stock: Math.max(0, Math.floor(Number(typeof entry === "string" ? 0 : entry?.stock) || 0)),
  })).filter((c: any) => { const k = c.name.toLowerCase(); if (!c.name || seen.has(k)) return false; seen.add(k); return true; });
  // Per-size stock applies once the admin sends it; a product saved before sizes had stock
  // keeps its colour or total stock until then.
  if (sizes.length && Array.isArray(data.variants) && data.variants.length) {
    const given = data.variants;
    const stockOf = (size: string, color: string) => Math.max(0, Math.floor(Number(given.find((v: any) => String(v.size) === size && String(v.color || "") === color)?.stock) || 0));
    const variants = colors.length
      ? sizes.flatMap(size => colors.map((c: any) => ({ size, color: c.name, stock: stockOf(size, c.name) })))
      : sizes.map(size => ({ size, color: "", stock: stockOf(size, "") }));
    const colorTotals = colors.map((c: any) => ({ name: c.name, stock: variants.filter(v => v.color === c.name).reduce((s, v) => s + v.stock, 0) }));
    return { sizes, colors: colorTotals, variants, stock: variants.reduce((s, v) => s + v.stock, 0) };
  }
  const stock = colors.length ? colors.reduce((s: number, c: any) => s + c.stock, 0) : Math.max(0, Math.floor(Number(data.stock) || 0));
  return { sizes, colors, variants: [], stock };
}
