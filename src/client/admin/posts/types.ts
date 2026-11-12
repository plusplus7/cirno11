import type { BlogPost } from '../../../shared/types';
import type { PreviewState } from '../types';
export type PostEditor = {
  draft: BlogPost;
  preview: string;
  previewState: PreviewState;
  postLibraryVisible: boolean;
  toggleLibrary: () => void;
  editMeta: (patch: Partial<BlogPost['frontmatter']>) => void;
  editBody: (body: string) => void;
  loadDraft: (post: BlogPost) => void;
  deletePost: (slug: string) => Promise<void>;
  saveDraft: (published: boolean) => Promise<void>;
};
