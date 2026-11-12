export const ownerProfile = {
  head: 'plusplus7',
  name: '我是加七',
  intro: '新的博客系统已上线',
  links: [
    { label: '文章', path: '/blog' },
    { label: '摄影', path: '/photos' },
    { label: '杂物间', path: '/lab' },
    { label: '关于我', path: '/about' },
  ],
};

export const publicNav = [
  { label: '留言', path: '/guestbook' },
  { label: '文章', path: '/blog' },
  { label: '摄影', path: '/photos' },
  { label: '杂物间', path: '/lab' },
  { label: '关于', path: '/about' },
];

export const headerAvatar = new URL('../assets/fox-header-avatar.webp', import.meta.url).href;
