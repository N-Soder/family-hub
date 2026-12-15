export const maxServings = 48;
export const lines = (text: string) => text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

const fractions: Record<string, number> = {
	'½': 1/2, '¼': 1/4, '¾': 3/4, '⅓': 1/3, '⅔': 2/3, '⅛': 1/8, '⅜': 3/8, '⅝': 5/8, '⅞': 7/8
};

export type Ingredient = { raw: string; quantity: number | null; unit: string; name: string };
const units = /^(kg|g|mg|ml|l|lbs?|oz|cups?|tbsps?|tsps?|teaspoons?|tablespoons?|grams?|kilograms?|litres?|liters?|ounces?|pounds?|cloves?|cans?|tins?|bunch(?:es)?|slices?|pinch(?:es)?|stalks?)\b\.?\s*/i;

export function parseIngredient(raw: string): Ingredient {
	const fallback = { raw, quantity: null, unit: '', name: raw };
	const line = raw.replace(/^[-•*]\s+/, '');
	const match = /^(?:(\d+)\s+(?=\d+\/))?(\d+\/\d+|(?:\d+\s*)?[½¼¾⅓⅔⅛⅜⅝⅞]|\d*\.\d+|\d+)(.*)$/.exec(line);
	if (!match) return fallback;
	const [, whole, part, rest] = match;
	if (/^\s*(?:[-–—/.,+]|to\b|\d|[½¼¾⅓⅔⅛⅜⅝⅞])/i.test(rest)) return fallback;
	const [a, b] = part.split('/');
	const glyph = fractions[part.slice(-1)];
	const quantity = Number(whole ?? 0) + (glyph ? Number(part.slice(0, -1)) + glyph : Number(a) / Number(b ?? 1));
	if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e7) return fallback;
	const tail = rest.trim();
	if (/^(?:kg|g|oz|ml|l|lb)\s*(?:[-–—/]|to\s)\s*\d/i.test(tail)) return fallback;
	const unit = units.exec(tail)?.[1] ?? '';
	const name = tail.replace(units, '').replace(/^of\s+/i, '').trim();
	return name ? { raw, quantity, unit, name } : fallback;
}

export function ingredientName(name: string) {
	return name.replace(/^(lemon|lime|egg|onion|apple|orange|carrot|banana|pepper|avocado|clove)s\b/i, '$1')
		.replace(/^(tomato|potato)es\b/i, '$1');
}

export function scaleIngredient(item: Ingredient, base: number, servings: number) {
	if (base === servings || item.quantity === null) return item.raw;
	const scaled = item.quantity * servings / base;
	const integer = Math.floor(scaled);
	const fraction = Object.entries(fractions).find(([, value]) => Math.abs(scaled - integer - value) < 1e-8);
	const label = fraction ? (integer || '') + fraction[0] : String(Number(scaled.toPrecision(4)));
	const name = scaled === 1 && !item.unit ? ingredientName(item.name) : item.name;
	const unit = scaled === 1 ? item.unit.replace(/^(cup|clove|slice|can|tin|tablespoon|teaspoon)s$/i, '$1') : item.unit;
	return [label, unit, name].filter(Boolean).join(' ');
}

export function matchesIngredients(items: Ingredient[], selected: string[]) {
	return selected.every((term) => items.some((item) => ingredientName(item.name.toLowerCase()).includes(ingredientName(term.trim().toLowerCase()))));
}
