import { format } from 'prettier';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, rename } from 'node:fs/promises';
import {
  moduleSourceSchema,
  moduleInfoSchema,
  moduleFileUrl,
  moduleCoverUrl,
  catalogSchema,
  releasePackageUrl,
} from '../src/lib/modules.ts';

const directory = new URL('../src/data/modules/', import.meta.url);
const sources = moduleSourceSchema
  .array()
  .parse(
    JSON.parse(await readFile(new URL('sources.json', directory), 'utf8')),
  );
const repositories = new Set();

async function fetchSource(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'TARP-module-catalog' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`读取失败（${response.status}）：${url}`);
  return response;
}

const run = promisify(execFile);
const modules = [];
for (const source of sources) {
  if (repositories.has(source.repository.toLowerCase()))
    throw new Error(`重复收录：${source.repository}`);
  repositories.add(source.repository.toLowerCase());
  const tag = source.release && `v${source.release.version}`;
  if (source.release) {
    const url = `https://api.github.com/repos/${source.repository}/releases/tags/${tag}`;
    const release = await (await fetchSource(url)).json();
    const asset = release.assets?.find(
      (candidate) =>
        candidate.browser_download_url ===
          releasePackageUrl(source.repository, source.release.version) &&
        candidate.state === 'uploaded' &&
        candidate.digest === `sha256:${source.release.sha256}`,
    );
    if (
      release.draft ||
      !release.published_at ||
      release.tag_name !== tag ||
      !asset
    )
      throw new Error(
        `未找到已发布且校验值匹配的模组包：${source.repository} ${tag}`,
      );
  }
  const { stdout } = await run(
    'git',
    [
      'ls-remote',
      '--exit-code',
      `https://github.com/${source.repository}.git`,
      ...(tag ? [`refs/tags/${tag}`, `refs/tags/${tag}^{}`] : ['HEAD']),
    ],
    { timeout: 30_000 },
  );
  const refs = new Map(
    stdout
      .trim()
      .split('\n')
      .map((line) => {
        const [sha, ref] = line.split('\t');
        return [ref, sha];
      }),
  );
  const resolved = tag
    ? (refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`))
    : refs.get('HEAD');
  const revision = catalogSchema.element.shape.revision.parse(resolved);
  const content = await (
    await fetchSource(moduleFileUrl(source.repository, revision, source.file))
  ).text();
  const metadata = moduleInfoSchema.parse(
    source.file.endsWith('.toml')
      ? Bun.TOML.parse(content)
      : JSON.parse(content),
  );
  if (source.release && metadata.version !== source.release.version)
    throw new Error(`模组配置版本与 Release 不符：${source.repository} ${tag}`);
  moduleCoverUrl(source.repository, revision, metadata.cover);
  modules.push({ ...source, revision, metadata });
  console.log(`已读取：${metadata.name}（${revision.slice(0, 7)}）`);
}

// 全部来源成功后再替换快照，失败时保留已收录的数据。
const output = new URL('catalog.json', directory);
const temporary = new URL('catalog.json.tmp', directory);
await writeFile(
  temporary,
  await format(JSON.stringify(catalogSchema.parse(modules)), {
    parser: 'json',
  }),
);
await rename(temporary, output);
console.log(`已同步 ${modules.length} 个模组，请检查差异后提交。`);
