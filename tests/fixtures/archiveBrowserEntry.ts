import { data } from '../../src/client/public/siteData';
import type { SiteData } from '../../src/shared/types';

declare global {
  interface Window {
    archiveBrowserFixture?: Partial<SiteData>;
  }
}

Object.assign(data, window.archiveBrowserFixture);
void import('../../src/client/main');
