import { enabledLabTools, labToolHref, labToolKindLabel } from '../lab';

import { data } from '../siteData';

import { PageHeader } from '../components/PageHeader';

import { EmptyState } from '../components/EmptyState';

import { SiteLink } from '../navigation';

export function Lab() {
  const tools = enabledLabTools;

  return (
    <section className="page">
      <PageHeader eyebrow="Lab" title="杂物间" description="小工具、外部项目和临时实验的入口。" />
      <p>
        <a href="/lab/carriage">旅行车厢 · 实验</a> — 文章、照片、卡带与沿途的记忆。
      </p>
      {tools.length > 0 ? (
        <div className="tool-grid">
          {tools.map((tool) => (
            <a className="tool-card" key={tool.id} href={labToolHref(tool)}>
              <img src={tool.imageUrl} alt="" />
              <span>{labToolKindLabel(tool)}</span>
              <strong>{tool.name}</strong>
              {tool.description && <p>{tool.description}</p>}
              <small>{labToolHref(tool)}</small>
            </a>
          ))}
        </div>
      ) : (
        <EmptyState title="杂物间还在整理" body="这里会放外部链接、内部工具和一些轻量实验。" />
      )}
    </section>
  );
}

export function LabDetail({ id, navigate }: { id: string; navigate: (path: string) => void }) {
  const tool = enabledLabTools.find((item) => item.kind === 'page' && item.id === id);

  if (!tool || tool.kind !== 'page') {
    return (
      <section className="page">
        <EmptyState
          title="页面不在杂物间"
          body="这个杂物间页面不存在，或者尚未公开。"
          actionLabel="返回杂物间"
          actionHref="/lab"
          navigate={navigate}
        />
      </section>
    );
  }

  return (
    <article className="article page lab-detail-page">
      <SiteLink className="back-link" href="/lab" navigate={navigate}>
        ← 返回杂物间
      </SiteLink>
      <header className="article-header">
        <p className="eyebrow">Lab Page</p>
        <h1>{tool.name}</h1>
        {tool.description && <p className="article-summary">{tool.description}</p>}
      </header>
      <img className="lab-detail-image" src={tool.imageUrl} alt="" />
      <div className="article-body" dangerouslySetInnerHTML={{ __html: tool.html }} />
    </article>
  );
}
