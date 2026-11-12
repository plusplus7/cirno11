import type { BlogPost } from '../../../shared/types';

export function emptyPost(): BlogPost {
  return {
    path: '',
    frontmatter: {
      title: '',
      slug: '',
      date: new Date().toISOString().slice(0, 10),
      tags: [],
      summary: '',
      cover: '',
      published: false,
    },
    body: '',
  };
}

export function withMeta(post: BlogPost, frontmatter: Partial<BlogPost['frontmatter']>): BlogPost {
  return { ...post, frontmatter: { ...post.frontmatter, ...frontmatter } };
}
