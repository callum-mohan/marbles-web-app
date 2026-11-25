/**
 * Points the local env files (.env and .dev.vars) at another Neon branch by swapping the compute endpoint id in the
 * database and Neon Auth hosts. Child branches keep the parent's roles and passwords, so nothing secret changes and
 * nothing secret is printed. Usage: `npm run neon:use -- ep-xxxx-xxxx-xxxxxxxx` (the branch's read-write compute).
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

const FILES = ['.env', '.dev.vars'];
const ENDPOINT = /\bep-[a-z]+-[a-z]+-[a-z0-9]{8}\b/g;

async function main() {
	const target = process.argv[2];
	if (!target || !new RegExp(`^${ENDPOINT.source}$`).test(target)) {
		throw new Error('Pass the endpoint id of the branch to use, e.g. `npm run neon:use -- ep-fancy-paper-zaghc4ko`.');
	}

	// Validate both files before writing either, so the CLI (.env) and the runtime (.dev.vars) never disagree.
	const changes: { file: string; original: string; from: string }[] = [];
	for (const file of FILES) {
		if (!existsSync(file)) throw new Error(`${file} is missing. Copy it from ${file}.example first.`);
		const original = await readFile(file, 'utf8');
		const current = [...new Set(original.match(ENDPOINT) ?? [])];
		if (current.length !== 1) {
			throw new Error(`${file} should mention exactly one Neon endpoint, but has ${current.length}: fix it by hand.`);
		}
		if (current[0] === target) console.log(`${file}: already on ${target}`);
		else changes.push({ file, original, from: current[0] });
	}

	const written: typeof changes = [];
	try {
		for (const change of changes) {
			await writeFile(change.file, change.original.replaceAll(change.from, target));
			written.push(change);
			console.log(`${change.file}: ${change.from} → ${target}`);
		}
	} catch (error) {
		for (const change of written) await writeFile(change.file, change.original);
		throw error;
	}
	if (changes.length > 0) {
		console.log('Restart the dev server (astro dev stop, then astro dev --background) to pick up the change.');
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});
