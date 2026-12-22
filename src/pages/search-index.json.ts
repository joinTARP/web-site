import type { APIRoute } from 'astro';
import { render } from 'astro:content';
import { desktopVersion, docsSections } from '../data/site';
import { docHref, getSortedDocs, sectionOf } from '../lib/docs';

interface SearchHeading {
  text: string;
  slug: string;
}

interface SearchIndexItem {
  title: string;
  description: string;
  section: string;
  href: string;
  headings: SearchHeading[];
  excerpt: string;
}

const MAX_EXCERPT_CHARS = 220;

function stripMarkdown(raw: string): string {
  return (
    raw
      .replaceAll('{{desktopVersion}}', desktopVersion)
      // 去掉 frontmatter
      .replace(/^---\r?\n[\s\S]*?\r?\n---\s*/, '')
      // 去掉围栏代码块
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      // 去掉 HTML 注释与标签
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      // 去掉图片链接
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/!\[[^\]]*\]\[[^\]]*\]/g, ' ')
      // 保留链接可见文本
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      // 去掉引用式链接定义
      .replace(/^\s*\[[^\]]+\]:\s*\S.*$/gm, ' ')
      // 去掉表格分隔线与竖线
      .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, ' ')
      .replace(/\|/g, ' ')
      // 去掉标题、引用、分隔线与列表前缀
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*([-*_])(?:\s*\1){2,}\s*$/gm, ' ')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')
      // 去掉行内代码与强调标记（保留下划线标识符）
      .replace(/`([^`]+)`/g, '$1')
      .replace(/(\*\*|~~)([\s\S]*?)\1/g, '$2')
      .replace(/(^|[^\w])(__|\*|_)(?=\S)([\s\S]*?\S)\2(?!\w)/g, '$1$3')
      // 合并多余空白
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function truncateExcerpt(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
}

export const GET: APIRoute = async () => {
  const docs = (await getSortedDocs()).filter(
    (entry) => entry.data.status === 'published',
  );
  const sectionTitles = new Map(
    docsSections.map((section) => [section.id, section.title]),
  );

  const items: SearchIndexItem[] = await Promise.all(
    docs.map(async (entry) => {
      const { headings } = await render(entry);
      return {
        title: entry.data.title,
        description: entry.data.description ?? '',
        section: sectionTitles.get(sectionOf(entry)) ?? '',
        href: docHref(entry),
        headings: headings
          .filter((heading) => heading.depth === 2 || heading.depth === 3)
          .map(({ text, slug }) => ({ text, slug })),
        excerpt: truncateExcerpt(
          stripMarkdown(entry.body ?? ''),
          MAX_EXCERPT_CHARS,
        ),
      };
    }),
  );

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
