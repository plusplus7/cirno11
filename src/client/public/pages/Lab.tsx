import '../../styles/lab.css';
import { useLayoutEffect } from 'react';
import type { PublicLabTool } from '../../../shared/types';
import { data } from '../siteData';
import { findLabPage, labToolHref } from '../lab';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { SiteLink, type Navigate } from '../navigation';

const enabledLabTools = data.labTools.filter((tool) => tool.enabled);

const experiments = [
  {
    href: '/lab/reading-radio',
    name: '沿途阅读电台',
    description: '选个主题，调出一段有文章和照片的阅读旅程。',
    image: new URL('../../assets/lab-radio-preview.webp', import.meta.url).href,
  },
  {
    href: '/lab/carriage',
    name: '旅行车厢',
    description: '点开车厢里的书和相片，翻看沿途的记忆。',
    image: new URL('../../assets/lab-carriage-preview.webp', import.meta.url).href,
    hint: '更适合在电脑上体验',
  },
];

export default function LabRoute({ id, navigate }: { id?: string; navigate: Navigate }) {
  useLayoutEffect(() => {
    const scroll = window.history.state?.labScrollY;
    if (typeof scroll === 'number') window.scrollTo({ top: scroll, behavior: 'instant' });
  }, [id]);

  function open(path: string) {
    window.history.replaceState({ ...window.history.state, labScrollY: window.scrollY }, '');
    navigate(path);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  if (id !== undefined) return <LabDetail id={id} navigate={open} />;
  return (
    <section className="page lab-page">
      <PageHeader eyebrow="Lab" title="杂物间" description="小工具、外部项目和临时实验的入口。" />
      <section className="lab-experiments" aria-label="互动实验">
        {experiments.map((experiment) => (
          <SiteLink
            className="lab-experiment"
            href={experiment.href}
            key={experiment.href}
            navigate={open}
          >
            <img src={experiment.image} width={576} height={324} alt="" />
            <h2>
              <span>
                {experiment.name} <small>· 实验</small>
              </span>{' '}
              <span className="lab-direction" aria-hidden="true">
                →
              </span>
            </h2>
            <p>{experiment.description}</p>
            {experiment.hint && <small className="lab-device-hint">{experiment.hint}</small>}
          </SiteLink>
        ))}
        <a className="lab-experiment" href="/lab/caeloris/">
          <img
            src={new URL('../../assets/lab-caeloris-preview.webp', import.meta.url).href}
            alt=""
            width={576}
            height={324}
          />
          <h2>
            Caeloris <span aria-hidden="true">→</span>
          </h2>
          <p>沿着公开轨迹浏览地形、海拔与沿途星空。</p>
        </a>
      </section>
      <section className="lab-projects" aria-labelledby="lab-projects-heading">
        <h2 id="lab-projects-heading">其他项目</h2>
        {enabledLabTools.length > 0 ? (
          <div className="tool-grid">
            {enabledLabTools.map((tool) => (
              <LabProject key={tool.id} tool={tool} navigate={open} />
            ))}
          </div>
        ) : (
          <p>还没有其他项目。</p>
        )}
      </section>
    </section>
  );
}

function LabProject({ tool, navigate }: { tool: PublicLabTool; navigate: Navigate }) {
  const href = labToolHref(tool);
  const content = (
    <>
      <img src={tool.imageUrl} alt="" loading="lazy" />
      <strong>{tool.name}</strong>
      {tool.description && <p>{tool.description}</p>}
      <small className="lab-project-action">
        {labToolAction(tool)} <span aria-hidden="true">→</span>
      </small>
    </>
  );
  return tool.kind === 'page' ? (
    <SiteLink className="tool-card" href={href} navigate={navigate}>
      {content}
    </SiteLink>
  ) : (
    <a className="tool-card" href={href}>
      {content}
    </a>
  );
}

function labToolAction(tool: PublicLabTool): string {
  if (tool.kind === 'page') return '了解项目';
  if (tool.kind === 'internal') {
    return /^\/lab\/mysterious_space(?:\/|$)/.test(tool.route) ? '玩游戏' : '打开工具';
  }
  return tool.id === 'ctf' ? '查看题库' : '访问项目';
}

function LabDetail({ id, navigate }: { id: string; navigate: Navigate }) {
  const tool = findLabPage(data.labTools, id);

  if (!tool) {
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
