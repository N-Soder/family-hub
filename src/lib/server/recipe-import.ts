import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { maxServings } from '../recipes';

export const importUrl = z.string().trim().max(2000).url().refine((s) => {
	if (!URL.canParse(s)) return false;
	const u = new URL(s);
	return u.protocol === 'https:' && !u.username && !u.password && !u.port && !!u.hostname &&
		!isIP(u.hostname) && !u.hostname.includes(':') && u.hostname.includes('.');
});

// Only public IPv4 destinations. Resolve every redirect independently and connect to
// the checked address, retaining the original hostname for TLS and the Host header.
export const publicAddress = (address: string) =>
	isIP(address) === 4 && ipaddr.parse(address).range() === 'unicast';

async function readPage(source: string, signal: AbortSignal) {
	const url = new URL(importUrl.parse(source));
	const addresses = await lookup(url.hostname, { family: 4, all: true });
	if (!addresses.length || !addresses.every((a) => publicAddress(a.address))) throw new Error('Unavailable address');
	return new Promise<{ redirect?: string; html?: string }>((resolve, reject) => {
		const request = get(url, {
			signal, agent: false, family: 4,
			lookup: (_host, _options, callback) => callback(null, addresses[0].address, 4),
			headers: { Accept: 'text/html', 'Accept-Encoding': 'identity', 'User-Agent': 'FamilyHub/1.0 recipe import' }
		}, (res) => {
			res.on('error', reject);
			const status = res.statusCode ?? 0;
			if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
				resolve({ redirect: res.headers.location });
				res.destroy();
				return;
			}
			if (status !== 200 || !res.headers['content-type']?.toLowerCase().startsWith('text/html')) {
				reject(new Error('No HTML'));
				res.destroy();
				return;
			}
			const chunks: Buffer[] = [];
			let size = 0;
			res.on('data', (chunk: Buffer) => {
				size += chunk.length;
				if (size > 3_000_000) res.destroy(new Error('Page too large'));
				else chunks.push(chunk);
			});
			res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8') }));
		});
		request.on('error', reject);
	});
}

function plain(text: string) {
	let result = '';
	new Parser({ ontext: (s) => { result += s; } }).end(text);
	return result.replace(/\s+/g, ' ').trim();
}

function steps(value: unknown, depth = 0): string[] {
	if (depth > 8 || !value) return [];
	if (typeof value === 'string') return value.split(/\r?\n/).map(plain).filter(Boolean);
	if (Array.isArray(value)) return value.flatMap((v) => steps(v, depth + 1));
	const obj = z.object({ text: z.string().optional(), itemListElement: z.unknown().optional() }).safeParse(value);
	return obj.success ? steps(obj.data.itemListElement ?? obj.data.text, depth + 1) : [];
}

const structured = z.object({
	'@type': z.union([z.string(), z.array(z.string())]).refine((t) => [t].flat().some((name) => name.split('/').pop() === 'Recipe')),
	name: z.string(), recipeIngredient: z.array(z.string()).min(1),
	recipeInstructions: z.unknown().optional(), recipeYield: z.unknown().optional(),
	totalTime: z.string().nullish()
});

export function extractRecipe(html: string) {
	const blocks: string[] = [];
	let script: string | null = null;
	new Parser({
		onopentag(name, attrs) {
			if (name === 'script' && attrs.type?.toLowerCase().split(';')[0].trim() === 'application/ld+json') script = '';
		},
		ontext(text) { if (script !== null) script += text; },
		onclosetag(name) {
			if (name === 'script' && script !== null) { blocks.push(script); script = null; }
		}
	}).end(html);
	for (const raw of blocks) {
		let root: unknown;
		try { root = JSON.parse(raw); } catch { continue; }
		const queue: unknown[] = [root];
		for (let i = 0; i < queue.length && i < 5000; i++) {
			const node = queue[i];
			if (!node || typeof node !== 'object') continue;
			const result = structured.safeParse(node);
			if (!result.success) {
				for (const child of Object.values(node)) if (child && typeof child === 'object') queue.push(child);
				continue;
			}
			const r = result.data;
			const yieldText = Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield;
			const serves = typeof yieldText === 'number' ? yieldText : Number(typeof yieldText === 'string' && yieldText.match(/\d+/)?.[0]);
			const time = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(r.totalTime ?? '');
			return {
				title: plain(r.name), ingredients: r.recipeIngredient.map(plain).join('\n'),
				method: steps(r.recipeInstructions).join('\n'),
				servings: Number.isInteger(serves) && serves >= 1 && serves <= maxServings ? serves : null,
				minutes: time ? Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0) || null : null
			};
		}
	}
	return null;
}

export async function importRecipe(source: string) {
	const signal = AbortSignal.timeout(10_000);
	for (let hop = 0; hop < 4; hop++) {
		const { redirect, html } = await readPage(source, signal);
		if (html) {
			const draft = extractRecipe(html);
			return draft ? { ...draft, source } : null;
		}
		if (!redirect) break;
		source = new URL(redirect, source).href;
	}
	return null;
}
