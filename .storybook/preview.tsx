import type { Preview } from 'storybook-react-rsbuild';
import '../src/client/styles/tokens.css';
import '../src/client/styles/base.css';
import '../src/client/styles/public.css';
import '../src/client/styles/admin.css';
import './preview.css';

const preview: Preview = {
  // The preview panel can run axe on demand. The browser lane owns its state-specific scans.
  initialGlobals: { a11y: { manual: true } },
  parameters: { layout: 'fullscreen', controls: { disable: true } },
  decorators: [
    (Story, { parameters, title }) => {
      const owner = parameters.scope === 'owner';
      return (
        <main className={owner ? 'admin-app' : 'public-app'}>
          <div className="story-preview">
            <h1>{title.split('/').at(-1)}</h1>
            <section className={`story-panel${owner ? ' admin-panel' : ''}`} aria-label="Example">
              <Story />
            </section>
          </div>
        </main>
      );
    },
  ],
};

export default preview;
