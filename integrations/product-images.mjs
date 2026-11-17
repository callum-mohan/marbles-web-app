// @ts-check
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SOURCE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

/**
 * Converts product photos in `src/assets/products/` to resized WebP files in `public/product-images/`
 * whenever dev or build starts. Pages rendered on demand on Cloudflare Workers can't optimise images
 * at request time without the Cloudflare Images binding, so they link to these prebuilt files instead.
 *
 * @param {{ width?: number }} [options]
 * @returns {import('astro').AstroIntegration}
 */
export default function productImages({ width = 800 } = {}) {
	return {
		name: 'product-images',
		hooks: {
			'astro:config:setup': async ({ config, logger }) => {
				const root = fileURLToPath(config.root);
				const sourceDir = path.join(root, 'src/assets/products');
				const outputDir = path.join(root, 'public/product-images');
				await mkdir(outputDir, { recursive: true });

				const sources = (await readdir(sourceDir).catch(() => [])).filter((file) =>
					SOURCE_EXTENSIONS.has(path.extname(file).toLowerCase()),
				);
				const outputs = new Map();
				for (const file of sources) {
					const output = `${path.parse(file).name}.webp`;
					if (outputs.has(output)) {
						throw new Error(`Product images "${outputs.get(output)}" and "${file}" would both become ${output}.`);
					}
					outputs.set(output, file);
				}

				let converted = 0;
				for (const [output, file] of outputs) {
					const input = path.join(sourceDir, file);
					const target = path.join(outputDir, output);
					const targetStat = await stat(target).catch(() => undefined);
					if (targetStat && targetStat.mtimeMs >= (await stat(input)).mtimeMs) continue;
					await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(target);
					converted++;
				}

				for (const file of await readdir(outputDir)) {
					if (!outputs.has(file)) await rm(path.join(outputDir, file));
				}

				if (converted) logger.info(`Converted ${converted} product image(s) to WebP.`);
			},
		},
	};
}
