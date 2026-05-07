import * as esbuild from 'esbuild';
import * as path from 'path';
async function bundleImport() {
    let options: esbuild.BuildOptions = {
        platform: 'node',
        sourcemap: 'linked',
        bundle: true,
        entryPoints: [{ in: './src/index.ts', out: './index' }],
        splitting: false,
        outdir: path.join(process.cwd(), './test-dist'),
        outExtension: {
            '.js': '.mjs',
        },
        format: 'esm',
        minify: false,
        tsconfig: 'tsconfig.main.json',
        charset: 'utf8',
        packages: 'external',
    };
    await esbuild.build({ ...options, outdir: './dist' });
    await esbuild.build({
        ...options,
        outdir: './dist',
        format: 'cjs',
        outExtension: {},
    });
}

bundleImport();
