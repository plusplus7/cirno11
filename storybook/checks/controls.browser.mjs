import { createRequire } from 'node:module';
import { caseTitle, stories, widths } from './matrix.mjs';

const require = createRequire(new URL('../../.storybook/package.json', import.meta.url));
const { expect, test } = require('@playwright/test');
const axePath = require.resolve('axe-core/axe.min.js');
const description = 'Visible on the archive. Use at least two characters.';

async function style(locator) {
  return locator.evaluate((element) => {
    const {
      backgroundColor,
      borderTopColor,
      borderRadius,
      color,
      outlineColor,
      outlineStyle,
      outlineWidth,
    } = getComputedStyle(element);
    return {
      backgroundColor,
      borderTopColor,
      borderRadius,
      color,
      outlineColor,
      outlineStyle,
      outlineWidth,
    };
  });
}

function luminance(rgb) {
  const channels = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  expect(channels, `Opaque rendered RGB color: ${rgb}`).not.toBeNull();
  return channels
    .slice(1)
    .map((value) => Number(value) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(label, foreground, background, minimum) {
  const [dark, light] = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
  const ratio = (light + 0.05) / (dark + 0.05);
  expect(ratio, `${label}: ${foreground} against ${background}`).toBeGreaterThanOrEqual(minimum);
  return { foreground, background, ratio: Number(ratio.toFixed(2)) };
}

async function visibleFocus(locator) {
  await expect(locator).toBeFocused();
  await expect(locator).toHaveCSS('outline-style', 'solid');
  await expect(locator).toHaveCSS('outline-width', '2px');
  return style(locator);
}

async function verifyFieldAssociations(page, selector, count) {
  const fields = page.locator('.ui-field label');
  await expect(fields).toHaveCount(count);
  const associations = await fields.evaluateAll(
    (labels, tag) =>
      labels.map((label) => ({
        id: label.htmlFor,
        matches:
          label.control?.id === label.htmlFor &&
          (!tag || label.control?.localName === tag) &&
          document.querySelectorAll(`[id="${CSS.escape(label.htmlFor)}"]`).length === 1,
      })),
    selector,
  );
  expect(associations.every(({ id, matches }) => id && matches)).toBe(true);
  expect(new Set(associations.map(({ id }) => id)).size).toBe(count);
}

async function buttons(page, scan, { panel }) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const action = button('Run action');
  const submit = button('Submit form');
  const disabled = button('Disabled action');
  const toggle = button('Toggle filters');
  const secondary = page.getByRole('button', { name: /^ALongUnbroken/ });
  await scan('default');
  await page.keyboard.press('Tab');
  const focus = await visibleFocus(action);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await action.click();
  await expect(page.getByLabel('Action count')).toHaveText('3');
  await expect(page.getByLabel('Submit count')).toHaveText('0');
  await page.keyboard.press('Tab');
  await expect(submit).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Submit count')).toHaveText('1');

  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-controls', 'story-filters');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#story-filters')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#story-filters')).toBeHidden();

  await expect(disabled).toBeDisabled();
  await disabled.click({ force: true });
  await expect(page.getByLabel('Action count')).toHaveText('3');
  await button('Remove fixture').click();
  await expect(page.getByLabel('Action count')).toHaveText('4');
  await page.keyboard.press('Tab');
  await expect(secondary).toBeFocused();
  const secondaryBounds = await secondary.boundingBox();
  expect(secondaryBounds.x + secondaryBounds.width).toBeLessThanOrEqual(page.viewportSize().width);
  if (page.viewportSize().width === 320) expect(secondaryBounds.height).toBeGreaterThan(44);

  await button('Save draft').click();
  const pending = button('Saving draft…');
  await expect(pending).toBeDisabled();
  await expect(pending).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByText('Draft save in progress.')).toHaveAttribute('role', 'status');
  await pending.click({ force: true });
  await secondary.focus();
  await page.keyboard.press('Tab');
  await expect(button('Finish save')).toBeFocused();
  await expect(page.getByLabel('Save count')).toHaveText('1');
  await expect(page.getByLabel('Submit count')).toHaveText('1');
  await scan('busy', true);

  const busy = await style(pending);
  const primary = await style(submit);
  const danger = await style(button('Remove fixture'));
  const outline = await style(secondary);
  await page.keyboard.press('Enter');
  await expect(button('Save draft')).toBeEnabled();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  return {
    focus: contrast('button focus', focus.outlineColor, panel.backgroundColor, 3),
    primary: contrast('primary text', primary.color, primary.backgroundColor, 4.5),
    danger: contrast('destructive text', danger.color, danger.backgroundColor, 4.5),
    busy: contrast('busy text', busy.color, busy.backgroundColor, 4.5),
    secondary: contrast('secondary edge', outline.borderTopColor, panel.backgroundColor, 3),
  };
}

async function fields(page, scan, { panel, kind, scope }) {
  const multiline = kind === 'textarea';
  const name = multiline ? 'Notes' : 'Name';
  const field = page.getByRole('textbox', { name, exact: true });
  const second = page.getByRole('textbox', { name: `Secondary ${name.toLowerCase()}` });
  const readOnly = page.getByRole('textbox', { name: 'Read-only field' });
  const disabled = page.getByRole('textbox', { name: 'Disabled field' });
  const message = `${name} needs two characters.`;
  const resting = await style(field);
  expect(resting.borderRadius).toBe(scope === 'owner' ? '6px' : '4px');
  await verifyFieldAssociations(page, multiline ? 'textarea' : 'input', 4);
  await expect(second).toHaveAttribute('id', 'second-field');
  await expect(field).toHaveAttribute('required', '');
  expect(await field.evaluate((input) => input.validity.valueMissing)).toBe(true);
  await expect(field).toHaveAccessibleDescription(description);
  await expect(readOnly).toBeEnabled();
  await expect(readOnly).not.toBeEditable();
  await expect(readOnly).toHaveValue('Read-only value');
  await expect(disabled).toBeDisabled();
  await scan('default');

  await page.locator('label').getByText(name, { exact: true }).click();
  await expect(field).toBeFocused();
  await field.fill('x');
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(field).toHaveValue('x');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(`${description} ${message}`);
  const error = page.getByText(message, { exact: true });
  await expect(error).toBeVisible();
  const errorId = await error.getAttribute('id');
  expect((await field.getAttribute('aria-describedby')).split(/\s+/)).toContain(errorId);
  const invalid = await style(field);
  const errorStyle = await style(error);
  // Real keyboard traversal back from Validate skips the disabled field.
  await page.keyboard.press('Shift+Tab');
  await expect(readOnly).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(second).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  const focus = await visibleFocus(field);
  await scan('invalid', true);

  const corrected = multiline ? 'An example\nwith two lines' : 'Example';
  await field.fill(corrected);
  await expect(field).toHaveValue(corrected);
  await expect(second).toHaveValue('Independent value');
  await expect(error).toHaveCount(0);
  await expect(field).not.toHaveAttribute('aria-invalid');
  await expect(field).toHaveAccessibleDescription(description);
  expect((await field.getAttribute('aria-describedby')).split(/\s+/)).not.toContain(errorId);
  await scan('corrected');
  return {
    borderOnFill: contrast(
      'field edge on fill',
      resting.borderTopColor,
      resting.backgroundColor,
      3,
    ),
    borderOnPanel: contrast(
      'field edge on panel',
      resting.borderTopColor,
      panel.backgroundColor,
      3,
    ),
    invalidOnFill: contrast(
      'invalid edge on fill',
      invalid.borderTopColor,
      invalid.backgroundColor,
      3,
    ),
    invalidOnPanel: contrast(
      'invalid edge on panel',
      invalid.borderTopColor,
      panel.backgroundColor,
      3,
    ),
    focusOnFill: contrast('focus on fill', focus.outlineColor, focus.backgroundColor, 3),
    focusOnPanel: contrast('focus on panel', focus.outlineColor, panel.backgroundColor, 3),
    errorText: contrast('error text', errorStyle.color, panel.backgroundColor, 4.5),
  };
}

async function textField(page, scan) {
  await expect(page.getByText('TextField preview fixture', { exact: true })).toBeVisible();
  const title = page.getByRole('textbox', { name: 'Post title' });
  const summary = page.getByRole('textbox', { name: 'Post summary' });
  await verifyFieldAssociations(page, null, 2);
  await expect(title).toHaveJSProperty('localName', 'input');
  await expect(summary).toHaveJSProperty('localName', 'textarea');
  await expect(title).toHaveClass(/\bpost-title\b/);
  await expect(title).toHaveAttribute('placeholder', 'Title');
  await scan('default', true);
  await page.locator('label').getByText('Post title').click();
  await expect(title).toBeFocused();
  await title.fill('Updated title');
  await expect(page.locator('dd').first()).toHaveText('Updated title');
  await page.keyboard.press('Tab');
  await visibleFocus(summary);
  await summary.fill('Updated\nsummary');
  await expect(summary).toHaveValue('Updated\nsummary');
  await expect(page.locator('dd').last()).toHaveText('Updated summary');
  await expect(title).toHaveValue('Updated title');
}

async function modal(page, scan, { panel, kind }) {
  const direct = kind === 'direct';
  const trigger = page.getByRole('button', { name: 'Open dialog' });
  const dialog = page.getByRole('dialog', { name: 'Review draft' });
  const close = dialog.getByRole('button', { name: 'Close review' });
  const note = dialog.getByRole('textbox', { name: 'Review note' });
  const remove = dialog.getByRole('button', { name: 'Remove trigger and close' });
  const fallback = page.getByRole('heading', { name: 'Draft actions' });
  const history = page.getByLabel('Close history');
  const background = page.locator('button', { hasText: 'Background action' });

  if (!direct) {
    await expect(dialog).toHaveCount(0);
    await scan('default');
    await page.keyboard.press('Tab');
    await expect(background).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await visibleFocus(trigger);
    await page.keyboard.press('Enter');
  }

  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
  await expect(dialog).toHaveCSS('background-color', panel.backgroundColor);
  const bounds = await dialog.boundingBox();
  expect(bounds.x).toBeGreaterThan(0);
  expect(bounds.x + bounds.width).toBeLessThan(page.viewportSize().width);
  await expect(direct ? close : note).toBeFocused();
  await scan('open', true);

  if (direct) {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(fallback).toBeFocused();
    await expect(history).toHaveText('escape');
    await scan('closed');
    return;
  }

  await background.evaluate((element) => element.focus());
  await expect(note).toBeFocused();
  await page.keyboard.press('Tab');
  await visibleFocus(remove);
  await page.keyboard.press('Tab');
  await visibleFocus(close);
  await page.keyboard.press('Shift+Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(note).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();
  await note.click();

  const buttonBox = await background.boundingBox();
  const backgroundX = buttonBox.x + buttonBox.width / 2;
  const backgroundY = buttonBox.y + buttonBox.height / 2;
  expect(backgroundY).toBeLessThan(bounds.y);
  await page.mouse.click(backgroundX, backgroundY);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel('Background action count')).toHaveText('0');
  await expect(history).toHaveText('escape');

  await trigger.click();
  await expect(note).toBeFocused();
  await close.click();
  await expect(trigger).toBeFocused();
  await expect(history).toHaveText('escape,close-button');

  await page.getByRole('button', { name: 'Allow backdrop dismissal' }).click();
  await trigger.click();
  const inside = await note.boundingBox();
  await page.mouse.move(inside.x + 8, inside.y + 8);
  await page.mouse.down();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.move(2, 2);
  await page.mouse.down();
  await page.mouse.move(inside.x + 8, inside.y + 8);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(history).toHaveText('escape,close-button,backdrop');

  await trigger.click();
  await remove.click();
  await expect(trigger).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(fallback).toBeFocused();
  await expect(history).toHaveText('escape,close-button,backdrop,close-button');
}

const checkers = {
  button: buttons,
  input: fields,
  textarea: fields,
  textField,
  modal,
  direct: modal,
};

for (const story of stories) {
  for (const width of widths) {
    test(caseTitle(story, width), async ({ page, context, browser, baseURL }, testInfo) => {
      const errors = [];
      const errorsFrom = (request) => new URL(request.url()).pathname;
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`);
      });
      page.on('requestfailed', (request) => errors.push(`request failed: ${errorsFrom(request)}`));
      page.on('response', (response) => {
        if (!response.ok() && response.status() !== 304) {
          errors.push(`HTTP ${response.status()}: ${errorsFrom(response)}`);
        }
      });
      let measurements;
      try {
        const index = await context.request.get('/index.json');
        expect(index.ok(), 'Published story index').toBe(true);
        expect((await index.json()).entries[story.id]?.type, story.id).toBe('story');
        await context.route('**/*', (route) =>
          new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
        );
        await page.setViewportSize({ width, height: 844 });
        const response = await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
        expect(response?.ok(), 'Story iframe HTTP status').toBe(true);
        const scope = story.scope === 'owner' ? '.admin-app' : '.public-app';
        const root = page.locator(`#storybook-root main${scope}`);
        await expect(root).toBeVisible();
        await expect(page.locator('#storybook-root main')).toHaveCount(1);
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(root).toHaveCSS('min-height', '844px');
        await page.addScriptTag({ path: axePath });

        if (story.id === 'shared-controls-button--public' && width === 1440) {
          if (process.env.STORYBOOK_QA_PROOF === 'axe') {
            await page.getByRole('button', { name: 'Toggle filters' }).evaluate((element) => {
              element.removeAttribute('aria-label');
            });
          }
          if (process.env.STORYBOOK_QA_PROOF === 'runtime') {
            await page.evaluate(() =>
              setTimeout(() => {
                throw new Error('UI-12 deliberate story exception');
              }),
            );
          }
        }

        async function scan(state, screenshot = false) {
          await test.step(`axe: ${state}`, async () => {
            const raw = await page.evaluate(() => axe.run('#storybook-root'));
            await testInfo.attach(`scan-${state}-raw`, {
              body: JSON.stringify(raw),
              contentType: 'application/json',
            });
            const { violations, incomplete, passes, testEngine } = raw;
            const rules = (results) =>
              results.map(({ id, impact, nodes, helpUrl }) => ({
                id,
                impact,
                helpUrl,
                nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
              }));
            const report = {
              violations: rules(violations),
              incomplete: rules(incomplete),
              rulesPassed: passes.length,
              axe: testEngine.version,
            };
            await testInfo.attach(`axe-${state}`, {
              body: JSON.stringify({ state, ...report }, null, 2),
              contentType: 'application/json',
            });
            expect(report.rulesPassed, 'axe evaluated applicable rules').toBeGreaterThan(0);
            expect(report.violations, state).toEqual([]);
            if (screenshot) {
              await testInfo.attach(state, {
                body: await page.screenshot(),
                contentType: 'image/png',
              });
            }
          });
        }

        const panel = await style(
          root.getByRole('region', { name: 'Example', includeHidden: true }),
        );
        expect(panel.backgroundColor).toBe(
          story.scope === 'owner' ? 'rgb(255, 250, 242)' : 'rgb(251, 250, 245)',
        );
        measurements = await checkers[story.kind](page, scan, { ...story, panel });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      } finally {
        await testInfo.attach('coverage', {
          body: JSON.stringify(
            {
              story: story.id,
              scope: story.scope,
              width,
              browser: browser.version(),
              errors,
              measurements,
            },
            null,
            2,
          ),
          contentType: 'application/json',
        });
        if (errors.length) expect(errors, 'Story runtime and resource errors').toEqual([]);
      }
    });
  }
}
