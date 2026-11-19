import { data } from '../siteData';

import { PageHeader } from '../components/PageHeader';

export default function About() {
  const about = data.about;

  return (
    <section className="page page-about">
      <PageHeader eyebrow="About" title="关于我" description="个人简历和一些可公开的背景信息。" />
      <div className="about-card" aria-labelledby="about-profile-title">
        <h2 id="about-profile-title">{about.heading}</h2>
        <p>{about.intro}</p>
        <dl className="resume-list">
          {about.sections.map((section) => (
            <div key={section.term}>
              <dt>{section.term}</dt>
              <dd>{section.description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
