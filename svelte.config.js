import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// Every route is prerendered into plain HTML and served by nginx; there is
		// no Workers/Node server at runtime. Data comes from the build-time SQLite
		// snapshot (see src/lib/server/static-db.ts).
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			precompress: false,
			strict: false
		})
	}
};

export default config;
