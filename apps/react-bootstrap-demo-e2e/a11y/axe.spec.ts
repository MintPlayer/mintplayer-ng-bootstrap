import { test, expect } from '@playwright/test';
import { axeAuditSuite } from '../../../tools/e2e-shared/axe-suites';

// Explicit list, not route discovery: the gate only covers what is listed.
axeAuditSuite(test, expect, [
  { path: '/' },
  { path: '/basic/calendar' },
  { path: '/basic/card' },
  { path: '/basic/carousel' },
  { path: '/basic/checkbox' },
  { path: '/basic/code-snippet' },
  { path: '/overlay/dropdown' },
  { path: '/overlay/context-menu' },
  { path: '/basic/forms/datepicker' },
  { path: '/basic/forms/datetime-picker' },
  { path: '/basic/forms/multi-range' },
  {
    path: '/basic/forms/phone-input',
    // Open the picker: the closed control and the 244-option listbox are
    // different DOM, and only the second exercises the rich-option markup.
    interact: async (page) => {
      await page.locator('.phone-input select').first().click();
    },
  },
  { path: '/basic/forms/select' },
  { path: '/basic/forms/timepicker' },
  { path: '/basic/navbar' },
  { path: '/basic/pagination' },
  {
    path: '/basic/radio',
    interact: async (page) => {
      await page.locator('input[type="radio"][name="color"]').first().click();
    },
  },
  {
    path: '/basic/tab-control',
    interact: async (page) => {
      await page.locator('.tab-control[data-mps="tab-control"]').first().locator('[role="tab"]').nth(1).click();
    },
  },
  { path: '/basic/toggle-button' },
  { path: '/basic/tree-select' },
  { path: '/basic/typeahead' },
  { path: '/basic/treeview' },
  {
    path: '/enterprise/accordion',
    interact: async (page) => {
      await page.locator('[data-mps="accordion"]').first().locator('summary').first().click();
    },
  },
  { path: '/enterprise/datatables' },
  {
    path: '/advanced/button-bar',
    ready: async (page) => {
      await page.waitForSelector('.dock[data-mp-hydrated]');
    },
    // Customize mode with "Add a command" open: handles, the groups' own buttons, and the notes in the catalog (#485).
    interact: async (page) => {
      await page.getByTestId('customize-docked').click();
      await page.getByRole('button', { name: 'Add a command to Shapes', exact: true }).first().click();
      await page.locator('.button-bar-note').first().waitFor();
    },
    allow: [{ rule: 'aria-required-attr', reason: '#488: the handles of the resizable box on this page have no aria-valuenow' }],
  },
  {
    path: '/enterprise/dock',
    ready: async (page) => {
      await page.waitForSelector('.dock[data-mp-hydrated]');
    },
  },
  {
    path: '/enterprise/file-manager',
    ready: async (page) => {
      await page.waitForSelector('.file-manager[data-mp-hydrated]');
    },
  },
  { path: '/enterprise/query-builder' },
  {
    path: '/enterprise/charts',
    ready: async (page) => {
      await page.waitForSelector('.hierarchy-chart [role="tree"]');
    },
    // The three hierarchy layouts are different DOM (svg paths vs positioned
    // divs) and the zoomed-in state adds the enabled zoom-out control, so the
    // audit walks all of it rather than only the default sunburst at root.
    // Re-rooting is driven from the ICICLE layout on purpose: a ring arc's
    // bounding box is centred on the donut hole, so a default-position click
    // lands on the <svg> rather than the arc.
    interact: async (page) => {
      await page.getByRole('button', { name: 'icicle' }).click();
      await page.waitForSelector('.hierarchy-chart .icicle');
      await page
        .locator('.hierarchy-chart div[role="treeitem"][aria-expanded="true"]:not(.focus-cell)')
        .first()
        .click();
      await page.getByRole('button', { name: 'treemap' }).click();
      await page.waitForSelector('.hierarchy-chart .treemap');
      // Back to the sunburst, now zoomed in: this is the state with an enabled
      // zoom-out control, which the root state never shows.
      await page.getByRole('button', { name: 'sunburst' }).click();
      await page.waitForSelector('.hierarchy-chart .center-control:not([disabled])');
    },
  },
  {
    path: '/enterprise/scheduler',
    ready: async (page) => {
      await page.waitForSelector('.scheduler[data-mp-hydrated]');
    },
    // Select an event so the audit sees the SELECTED state — the revealed
    // resize glyphs/strips are gated on it (wcag22aa target-size applies).
    // This demo seeds its events at load, so there's no "Load Sample Data"
    // button to click first (unlike the Angular demo).
    interact: async (page) => {
      await page.getByRole('button', { name: /Lunch/ }).click();
    },
  },
  { path: '/enterprise/shell' },
  {
    path: '/enterprise/tile-manager',
    // Measured (a tile is in the tab order), then the projected state of move mode.
    ready: async (page) => {
      await page.waitForSelector('[data-tile-id][tabindex="0"]');
    },
    interact: async (page) => {
      await page.focus('[data-tile-id][tabindex="0"]');
      await page.keyboard.press('m');
    },
  },
  { path: '/enterprise/timeline' },
  { path: '/advanced/otp-input' },
  { path: '/advanced/signature-pad' },
  { path: '/advanced/splitter' },
]);
