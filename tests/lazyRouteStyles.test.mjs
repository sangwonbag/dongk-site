import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');
const skeletonCss = postcss.parse(read('../src/pages/Materials/MaterialsPageSkeleton.css'));

// Inspect only the fallback's own stylesheet: no asynchronously loaded route
// styles are available when React first displays this component.
function ownStyles(selector, viewportWidth) {
  const properties = {};
  skeletonCss.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
      if (parent.type === 'atrule' && parent.name === 'media') {
        const maximum = parent.params.match(/max-width:\s*(\d+)px/);
        if (maximum && viewportWidth > Number(maximum[1])) return;
      }
    }
    rule.walkDecls(declaration => { properties[declaration.prop] = declaration.value; });
  });
  return properties;
}

test('cold lazy routes receive a responsive skeleton grid without loading Materials.css', () => {
  const source = read('../src/pages/Materials/MaterialsPageSkeleton.jsx');
  const compiled = transformSync(source, { loader: 'jsx', format: 'cjs' }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(id => {
    if (id === 'react') return React;
    if (id === '../../components/layout/MainLayout') return { default: ({ children }) => children, __esModule: true };
    assert.equal(id, './MaterialsPageSkeleton.css', 'fallback must not import the full route stylesheet');
    return {};
  }, module, module.exports);
  const html = renderToStaticMarkup(React.createElement(module.exports.default));
  assert.match(html, /class="[^"]*skeleton-pulse-active[^"]*"/);
  assert.equal((html.match(/class="material-card-skeleton"/g) || []).length, 8);
  for (const [width, columns] of [[320, 2], [390, 2], [850, 3], [1100, 4], [1440, 5]]) {
    const grid = ownStyles('.skeleton-pulse-active .materials-grid', width);
    assert.equal(grid.display, 'grid', `${width}px cold-route layout`);
    assert.equal(grid['grid-template-columns'], `repeat(${columns}, minmax(0, 1fr))`);
    assert.equal(grid['min-width'], '0');
    assert(ownStyles('.materials-container.skeleton-pulse-active', width).padding,
      `${width}px fallback has its own vertical clearance`);
  }
  skeletonCss.walkRules(rule => {
    for (const selector of rule.selectors) {
      if (/\.materials-(?:grid|container|content)\b/.test(selector)) {
        assert(selector.includes('.skeleton-pulse-active'), `route layout must stay scoped: ${selector}`);
      }
    }
  });
});

test('shared product and checkout colors exist before the detail-route stylesheet loads', () => {
  const globalCss = postcss.parse(read('../src/styles/index.css'));
  const detailCss = postcss.parse(read('../src/pages/MaterialDetail/MaterialDetail.css'));
  const tokens = {};
  globalCss.walkRules(':root', rule => {
    rule.walkDecls(declaration => { tokens[declaration.prop] = declaration.value; });
  });
  const aliases = { '--text-light-gray': '--text-light', '--accent-showroom-green': '--point-gold' };
  for (const [alias, target] of Object.entries(aliases)) {
    assert.equal(tokens[alias], `var(${target})`, `${alias} preserves the existing color relationship`);
    assert(tokens[target], `${alias} resolves in the shared stylesheet`);
    detailCss.walkDecls(alias, () => assert.fail(`${alias} must have a single shared owner`));
  }
  assert.match(read('../src/components/material/MaterialCard.jsx'), /var\(--text-light-gray\)/);
  assert.match(read('../src/pages/Cart/Checkout.jsx'), /var\(--accent-showroom-green\)/);
});
