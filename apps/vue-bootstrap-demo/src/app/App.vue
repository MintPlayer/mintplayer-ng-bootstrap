<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
import { BsShell } from '@mintplayer/vue-bootstrap/shell';
import FrameworkLinks from './FrameworkLinks.vue';
import { BsThemeToggle } from '@mintplayer/vue-bootstrap/theming';
import pkg from '@mintplayer/vue-bootstrap/package.json';

// Read the version from the wrapper package so the navbar tracks
// @mintplayer/vue-bootstrap rather than a hardcoded string, mirroring the
// Angular demo's GitHub link. CI's versioning plan stamps it before the demo
// build; an unstamped build (local, pull request) still holds the placeholder
// and shows `dev`.
const version = pkg.version === '0.0.0-PLACEHOLDER' ? 'dev' : pkg.version;
const repoUrl = 'https://github.com/MintPlayer/mintplayer-ng-bootstrap';

const SECTIONS = [
  {
    title: 'Basic',
    routes: [
      { path: '/basic/badge', label: 'Badge' },
      { path: '/basic/button-group', label: 'Button group' },
      { path: '/basic/card', label: 'Card' },
      { path: '/basic/close', label: 'Close button' },
      { path: '/basic/alert', label: 'Alert' },
      { path: '/basic/breadcrumb', label: 'Breadcrumb' },
      { path: '/basic/list-group', label: 'List group' },
      { path: '/basic/progress-bar', label: 'Progress' },
      { path: '/basic/placeholder', label: 'Placeholders' },
      { path: '/basic/table', label: 'Table' },
      { path: '/basic/marquee', label: 'Marquee' },
      { path: '/basic/carousel', label: 'Carousel' },
      { path: '/basic/calendar', label: 'Calendar' },
      { path: '/basic/forms/datepicker', label: 'Datepicker' },
      { path: '/basic/forms/datetime-picker', label: 'Datetime picker' },
      { path: '/basic/forms/timepicker', label: 'Timepicker' },
      { path: '/basic/forms/multi-range', label: 'Multi-range' },
      { path: '/basic/forms/floating-labels', label: 'Floating labels' },
      { path: '/basic/forms/range', label: 'Range' },
      { path: '/basic/forms/phone-input', label: 'Phone input' },
      { path: '/basic/forms/select', label: 'Select' },
      { path: '/basic/checkbox', label: 'Checkbox' },
      { path: '/basic/radio', label: 'Radio' },
      { path: '/basic/rating', label: 'Rating' },
      { path: '/basic/color-picker', label: 'Color picker' },
      { path: '/basic/toggle-button', label: 'Toggle button' },
      { path: '/basic/pagination', label: 'Pagination' },
      { path: '/basic/treeview', label: 'Treeview' },
      { path: '/basic/tree-select', label: 'Tree select' },
      { path: '/basic/typeahead', label: 'Typeahead' },
      { path: '/basic/navbar', label: 'Navbar' },
      { path: '/basic/tab-control', label: 'Tab control' },
      { path: '/basic/code-snippet', label: 'Code snippet' },
    ],
  },
  {
    title: 'Overlay',
    routes: [
      { path: '/overlay/modal', label: 'Modal' },
      { path: '/overlay/offcanvas', label: 'Offcanvas' },
      { path: '/overlay/popover', label: 'Popover' },
      { path: '/overlay/tooltip', label: 'Tooltip' },
      { path: '/overlay/toast', label: 'Toast' },
      { path: '/overlay/dropdown', label: 'Dropdown' },
      { path: '/overlay/context-menu', label: 'Context menu' },
    ],
  },
  {
    title: 'Advanced',
    routes: [
      { path: '/advanced/splitter', label: 'Splitter' },
      { path: '/advanced/toggle-buttons', label: 'Toggle buttons' },
      { path: '/advanced/parallax', label: 'Parallax' },
      { path: '/advanced/sticky-footer', label: 'Sticky footer' },
      { path: '/advanced/scrollspy', label: 'Scrollspy' },
      { path: '/advanced/resizable', label: 'Resizable' },
      { path: '/advanced/file-upload', label: 'File upload' },
      { path: '/advanced/priority-nav', label: 'Priority nav' },
      { path: '/advanced/sortable', label: 'Sortable' },
      { path: '/advanced/button-bar', label: 'Button bar' },
      { path: '/advanced/flowchart', label: 'Flowchart' },
      { path: '/advanced/otp-input', label: 'OTP input' },
      { path: '/advanced/signature-pad', label: 'Signature pad' },
    ],
  },
  {
    title: 'Enterprise',
    routes: [
      { path: '/enterprise/scheduler', label: 'Scheduler' },
      { path: '/enterprise/timeline', label: 'Timeline' },
      { path: '/enterprise/dock', label: 'Dock manager' },
      { path: '/enterprise/ribbon', label: 'Ribbon' },
      { path: '/enterprise/tile-manager', label: 'Tile manager' },
      { path: '/enterprise/query-builder', label: 'Query builder' },
      { path: '/enterprise/datatables', label: 'Datatable' },
      { path: '/enterprise/file-manager', label: 'File manager' },
      { path: '/enterprise/shell', label: 'Shell' },
      { path: '/enterprise/accordion', label: 'Accordion' },
      { path: '/enterprise/charts', label: 'Charts' },
    ],
  },
  {
    title: 'Additional samples',
    routes: [
      { path: '/additional-samples/theming', label: 'Theming & dark mode' },
    ],
  },
];
</script>

<template>
  <BsShell breakpoint="md" size="14rem" class="app-shell" dismiss-on-navigate>
    <!-- Top bar: the shell renders the hamburger toggle at its left; this slot
         fills the rest with the brand + framework links. -->
    <template #topbar>
      <div class="d-flex align-items-center px-3 py-2 app-shell-header flex-grow-1">
        <RouterLink to="/" class="text-decoration-none fw-semibold text-body fs-5">
          @mintplayer/vue-bootstrap
        </RouterLink>
        <span class="text-body-secondary small">demo</span>
        <div class="flex-grow-1" />
        <FrameworkLinks />
        <!-- Cycles auto / light / dark and persists the choice in the bs-theme-mode cookie. -->
        <BsThemeToggle class="mx-2" />
        <a
          class="github-link"
          :href="repoUrl"
          target="_blank"
          rel="noreferrer"
          title="@mintplayer/vue-bootstrap on GitHub"
        >
          <span class="github-link-version">{{ version }}</span>
          <svg class="github-link-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
            />
          </svg>
        </a>
      </div>
    </template>
    <template #sidebar>
      <nav class="border-end bg-body-tertiary p-3 app-shell-sidebar">
        <div v-for="section in SECTIONS" :key="section.title" class="mb-3">
          <div class="text-uppercase small text-body-secondary fw-semibold mb-2">{{ section.title }}</div>
          <ul class="list-unstyled mb-0">
            <li v-for="r in section.routes" :key="r.path">
              <RouterLink
                :to="r.path"
                class="d-block px-2 py-1 rounded text-decoration-none text-body"
                active-class="bg-primary-subtle text-primary fw-semibold"
              >
                {{ r.label }}
              </RouterLink>
            </li>
          </ul>
        </div>
      </nav>
    </template>
    <main class="app-shell-main flex-grow-1">
      <RouterView />
    </main>
  </BsShell>
</template>
