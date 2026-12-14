// How many columns the kid view's cards use (ADR-57). The cards fill the screen, so the count
// depends on how many there are and the shape of the space: six go 2×3 on an upright iPad and
// 3×2 on its side, rather than a fixed card width leaving a half-empty last row.

/** Columns that give the biggest cards: each as large as fits, never narrower than `min`. */
export function kidColumns(count: number, width: number, height: number, min: number, gap: number): number {
	if (count <= 1 || width <= 0) return 1;
	let best = 1;
	let bestScore = -Infinity;
	for (let cols = 1; cols <= count; cols++) {
		const cardW = (width - gap * (cols - 1)) / cols;
		if (cols > 1 && cardW < min) break;
		const rows = Math.ceil(count / cols);
		// Not clamped to `min`: when the space is short (iPad Safari's toolbars) every layout would
		// clamp to the same height and one tall column would win; fewer rows must win instead.
		const cardH = (height - gap * (rows - 1)) / rows;
		// The smaller side is how big the card looks; empty cells in the last row cost a little,
		// and so does each row, so cards too many to fit scroll as little as they can.
		const score = Math.min(cardW, cardH) - (rows * cols - count) * 4 - rows / 2;
		if (score > bestScore) [best, bestScore] = [cols, score];
	}
	return best;
}
