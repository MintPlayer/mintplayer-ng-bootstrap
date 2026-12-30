import { BsInputGroup } from '@mintplayer/react-bootstrap/input-group';
import { BsPhoneInput } from '@mintplayer/react-bootstrap/phone-input';
import * as React from 'react';

import { BsAccordion, BsAccordionTab } from '@mintplayer/react-bootstrap/accordion';
import { BsCarousel } from '@mintplayer/react-bootstrap/carousel';
import { BsHierarchyChart } from '@mintplayer/react-bootstrap/charts/hierarchy';
import { BsSparkline } from '@mintplayer/react-bootstrap/charts/sparkline';
import { BsTrendChart } from '@mintplayer/react-bootstrap/charts/trend';
import { BsNavbar, BsNavbarItem, BsNavbarNav } from '@mintplayer/react-bootstrap/navbar';
import { BsShell } from '@mintplayer/react-bootstrap/shell';
import { BsThemeToggle } from '@mintplayer/react-bootstrap/theming';
import { BsTimeline, BsTimelineItem } from '@mintplayer/react-bootstrap/timeline';
import { BsCalendar } from '@mintplayer/react-bootstrap/calendar';
import { BsAlert } from '@mintplayer/react-bootstrap/alert';
import { BsBadge } from '@mintplayer/react-bootstrap/badge';
import { BsPlaceholder } from '@mintplayer/react-bootstrap/placeholder';
import { BsTable } from '@mintplayer/react-bootstrap/table';
import { BsGrid } from '@mintplayer/react-bootstrap/grid';
import { BsNavbarToggler } from '@mintplayer/react-bootstrap/navbar-toggler';
import { BsPlaylistToggler } from '@mintplayer/react-bootstrap/playlist-toggler';
import { BsMarquee } from '@mintplayer/react-bootstrap/marquee';
import { BsScrollspy } from '@mintplayer/react-bootstrap/scrollspy';
import { BsRating } from '@mintplayer/react-bootstrap/rating';
import { BsResizable } from '@mintplayer/react-bootstrap/resizable';
import { BsFileUpload } from '@mintplayer/react-bootstrap/file-upload';
import { BsColorPicker } from '@mintplayer/react-bootstrap/color-picker';
import { BsPriorityNav } from '@mintplayer/react-bootstrap/priority-nav';
import { BsButtonBar } from '@mintplayer/react-bootstrap/button-bar';
import { BsFlowchart, BsFlowchartMinimap, BsFlowchartOutline, BsFlowchartPalette } from '@mintplayer/react-bootstrap/flowchart';
import { BsSortableList } from '@mintplayer/react-bootstrap/sortable';
import { BsModal } from '@mintplayer/react-bootstrap/modal';
import { BsOffcanvas } from '@mintplayer/react-bootstrap/offcanvas';
import { BsParallax } from '@mintplayer/react-bootstrap/parallax';
import { BsStickyFooter } from '@mintplayer/react-bootstrap/sticky-footer';
import { BsForm } from '@mintplayer/react-bootstrap/form';
import { BsFloatingLabel } from '@mintplayer/react-bootstrap/floating-labels';
import { BsRange } from '@mintplayer/react-bootstrap/range';
import { BsListGroup, BsListGroupItem } from '@mintplayer/react-bootstrap/list-group';
import { BsProgress, BsProgressBar } from '@mintplayer/react-bootstrap/progress-bar';
import { BsBreadcrumb, BsBreadcrumbItem } from '@mintplayer/react-bootstrap/breadcrumb';
import { BsButtonGroup } from '@mintplayer/react-bootstrap/button-group';
import { BsClose } from '@mintplayer/react-bootstrap/close';
import {
  BsCard, BsCardBody, BsCardFooter, BsCardGroup, BsCardHeader, BsCardImg, BsCardLink, BsCardSubtitle,
  BsCardText, BsCardTitle,
} from '@mintplayer/react-bootstrap/card';
import { BsCheckbox, BsCheckboxGroup, BsToggleButton } from '@mintplayer/react-bootstrap/checkbox';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsDatatable } from '@mintplayer/react-bootstrap/datatable';
import { BsDatepicker } from '@mintplayer/react-bootstrap/datepicker';
import { BsDatetimePicker } from '@mintplayer/react-bootstrap/datetime-picker';
import { BsDockManager } from '@mintplayer/react-bootstrap/dock';
import { BsDropdownDivider, BsDropdownHeader, BsDropdownItem, BsDropdownMenu } from '@mintplayer/react-bootstrap/dropdown';
import { BsFileManager } from '@mintplayer/react-bootstrap/file-manager';
import { BsMultiRange } from '@mintplayer/react-bootstrap/multi-range';
import { BsOtpInput } from '@mintplayer/react-bootstrap/otp-input';
import { BsPagination } from '@mintplayer/react-bootstrap/pagination';
import { BsQueryBuilder } from '@mintplayer/react-bootstrap/query-builder';
import { BsRadio, BsRadioGroup } from '@mintplayer/react-bootstrap/radio';
import {
  BsQuickAccessToolbar, BsRibbon, BsRibbonButton, BsRibbonCheckBox, BsRibbonColorPicker, BsRibbonComboBox,
  BsRibbonContextualTabSet, BsRibbonDropdownButton, BsRibbonGallery, BsRibbonGalleryItem, BsRibbonGroup,
  BsRibbonGroupButton, BsRibbonMenuItem, BsRibbonMenuSeparator, BsRibbonSplitButton, BsRibbonTab,
  BsRibbonTemplateItem, BsRibbonToggleButton,
} from '@mintplayer/react-bootstrap/ribbon';
import { BsScheduler } from '@mintplayer/react-bootstrap/scheduler';
import { BsSelect } from '@mintplayer/react-bootstrap/select';
import { BsSignaturePad } from '@mintplayer/react-bootstrap/signature-pad';
import { BsSplitter } from '@mintplayer/react-bootstrap/splitter';
import { BsTabControl } from '@mintplayer/react-bootstrap/tab-control';
import { BsTileManager } from '@mintplayer/react-bootstrap/tile-manager';
import { BsTimeList, BsTimepicker } from '@mintplayer/react-bootstrap/timepicker';
import { BsTreeSelect } from '@mintplayer/react-bootstrap/tree-select';
import { BsTypeahead } from '@mintplayer/react-bootstrap/typeahead';
import { BsTreeview } from '@mintplayer/react-bootstrap/treeview';

/**
 * Compile-time half of the React passthrough guard: do these components' props types
 * *accept* the standard DOM attributes a consumer needs for accessibility? Run by
 * `nx run mintplayer-react-bootstrap:typecheck-a11y`; there is nothing to execute.
 *
 * **The probe uses `role`, `id` and `tabIndex` and deliberately avoids `aria-*`.**
 * TypeScript exempts hyphenated JSX attribute names from excess-property checking,
 * so a probe written with `aria-label` compiles against *any* props type — including
 * one that rejects everything else — and would pass vacuously while proving nothing.
 * That is why the original audit reported these wrappers as fine. Only bare and
 * camelCase names actually exercise the type.
 *
 * A type error here is the guard firing. It means a consumer cannot write the
 * attribute at all, regardless of whether the runtime would have forwarded it —
 * which is a separate failure covered by `attribute-passthrough.spec.tsx`.
 */

export const probes = [
  <BsInputGroup role="none" id="ig" tabIndex={-1} />,
  <BsPhoneInput role="none" id="pi" tabIndex={-1} />,
  <BsAccordion role="none" id="a" tabIndex={-1} />,
  <BsAccordion>
    <BsAccordionTab header="H" role="none" id="ai" tabIndex={-1} />
  </BsAccordion>,
  <BsCarousel role="none" id="c" tabIndex={-1} />,
  <BsDropdownMenu role="none" id="dm" tabIndex={-1} />,
  <BsHierarchyChart role="none" id="hc" tabIndex={-1} />,
  <BsSparkline role="none" id="sl" tabIndex={-1} />,
  <BsTrendChart role="none" id="tc" tabIndex={-1} />,
  <BsNavbar role="none" id="n" tabIndex={-1} />,
  <BsNavbar>
    <BsNavbarNav role="none" id="nb" tabIndex={-1} />
  </BsNavbar>,
  <BsNavbar>
    <BsNavbarNav>
      <BsDropdownMenu label="Menu" role="none" id="nd" tabIndex={-1} />
    </BsNavbarNav>
  </BsNavbar>,
  <BsNavbar>
    <BsNavbarItem role="none" id="ni" tabIndex={-1} />
  </BsNavbar>,
  <BsShell role="none" id="s" tabIndex={-1} />,
  <BsThemeToggle role="none" id="tt" tabIndex={-1} />,
  <BsTimeline role="none" id="t" tabIndex={-1} />,
];

/**
 * Every remaining wrapper (PRD P2-D11): the `createComponent` one-liners and the
 * plain-element card and dropdown helpers. The runtime half lists the same set.
 */
export const everyWrapperProbes = [
  <BsAlert role="none" id="x" tabIndex={-1} />,
  <BsBadge role="none" id="x" tabIndex={-1} />,
  <BsPlaceholder role="none" id="x" tabIndex={-1} />,
  <BsTable role="none" id="x" tabIndex={-1} />,
  <BsGrid role="none" id="x" tabIndex={-1} />,
  <BsNavbarToggler role="none" id="x" tabIndex={-1} />,
  <BsPlaylistToggler role="none" id="x" tabIndex={-1} />,
  <BsMarquee role="none" id="x" tabIndex={-1} />,
  <BsScrollspy role="none" id="x" tabIndex={-1} />,
  <BsRating role="none" id="x" tabIndex={-1} />,
  <BsResizable role="none" id="x" tabIndex={-1} />,
  <BsFileUpload role="none" id="x" tabIndex={-1} />,
  <BsColorPicker role="none" id="x" tabIndex={-1} />,
  <BsPriorityNav role="none" id="x" tabIndex={-1} />,
  <BsButtonBar role="none" id="x" tabIndex={-1} />,
  <BsSortableList role="none" id="x" tabIndex={-1} />,
  <BsFlowchart role="none" id="x" tabIndex={-1} />,
  <BsFlowchartPalette role="none" id="x" tabIndex={-1} />,
  <BsFlowchartMinimap role="none" id="x" tabIndex={-1} />,
  <BsFlowchartOutline role="none" id="x" tabIndex={-1} />,
  <BsModal role="none" id="x" tabIndex={-1} />,
  <BsOffcanvas role="none" id="x" tabIndex={-1} />,
  <BsParallax role="none" id="x" tabIndex={-1} />,
  <BsStickyFooter role="none" id="x" tabIndex={-1} />,
  <BsForm role="none" id="x" tabIndex={-1} />,
  <BsFloatingLabel role="none" id="x" tabIndex={-1} />,
  <BsRange role="none" id="x" tabIndex={-1} />,
  <BsListGroup role="none" id="x" tabIndex={-1} />,
  <BsListGroupItem role="none" id="x" tabIndex={-1} />,
  <BsProgress role="none" id="x" tabIndex={-1} />,
  <BsProgressBar role="none" id="x" tabIndex={-1} />,
  <BsBreadcrumb role="none" id="x" tabIndex={-1} />,
  <BsBreadcrumbItem role="none" id="x" tabIndex={-1} />,
  <BsButtonGroup role="none" id="x" tabIndex={-1} />,
  <BsClose role="none" id="x" tabIndex={-1} />,
  <BsCalendar role="none" id="x" tabIndex={-1} />,
  <BsCard role="none" id="x" tabIndex={-1} />,
  <BsCardBody role="none" id="x" tabIndex={-1} />,
  <BsCardFooter role="none" id="x" tabIndex={-1} />,
  <BsCardGroup role="none" id="x" tabIndex={-1} />,
  <BsCardHeader role="none" id="x" tabIndex={-1} />,
  <BsCardImg role="none" id="x" tabIndex={-1} />,
  <BsCardLink role="none" id="x" tabIndex={-1} />,
  <BsCardSubtitle role="none" id="x" tabIndex={-1} />,
  <BsCardText role="none" id="x" tabIndex={-1} />,
  <BsCardTitle role="none" id="x" tabIndex={-1} />,
  <BsCheckbox id="x" tabIndex={-1} />,
  <BsCheckboxGroup role="none" id="x" tabIndex={-1} />,
  <BsCodeSnippet role="none" id="x" tabIndex={-1} />,
  <BsDatatable role="none" id="x" tabIndex={-1} />,
  <BsDatepicker role="none" id="x" tabIndex={-1} />,
  <BsDatetimePicker role="none" id="x" tabIndex={-1} />,
  <BsDockManager role="none" id="x" tabIndex={-1} />,
  <BsDropdownItem role="none" id="x" tabIndex={-1} />,
  <BsDropdownHeader role="none" id="x" tabIndex={-1} />,
  <BsDropdownDivider role="none" id="x" tabIndex={-1} />,
  <BsFileManager role="none" id="x" tabIndex={-1} />,
  <BsMultiRange role="none" id="x" tabIndex={-1} />,
  <BsOtpInput role="none" id="x" tabIndex={-1} />,
  <BsPagination role="none" id="x" tabIndex={-1} />,
  <BsQueryBuilder role="none" id="x" tabIndex={-1} />,
  <BsRadio role="none" id="x" tabIndex={-1} />,
  <BsRadioGroup role="none" id="x" tabIndex={-1} />,
  <BsRibbon role="none" id="x" tabIndex={-1} />,
  <BsQuickAccessToolbar role="none" id="x" tabIndex={-1} />,
  <BsRibbonTab role="none" id="x" tabIndex={-1} />,
  <BsRibbonContextualTabSet role="none" id="x" tabIndex={-1} />,
  <BsRibbonGroup role="none" id="x" tabIndex={-1} />,
  <BsRibbonButton role="none" id="x" tabIndex={-1} />,
  <BsRibbonSplitButton role="none" id="x" tabIndex={-1} />,
  <BsRibbonDropdownButton role="none" id="x" tabIndex={-1} />,
  <BsRibbonMenuItem role="none" id="x" tabIndex={-1} />,
  <BsRibbonMenuSeparator role="none" id="x" tabIndex={-1} />,
  <BsRibbonToggleButton role="none" id="x" tabIndex={-1} />,
  <BsRibbonCheckBox role="none" id="x" tabIndex={-1} />,
  <BsRibbonComboBox role="none" id="x" tabIndex={-1} />,
  <BsRibbonColorPicker role="none" id="x" tabIndex={-1} />,
  <BsRibbonGroupButton role="none" id="x" tabIndex={-1} />,
  <BsRibbonGallery role="none" id="x" tabIndex={-1} />,
  <BsRibbonGalleryItem role="none" id="x" tabIndex={-1} />,
  <BsRibbonTemplateItem role="none" id="x" tabIndex={-1} />,
  <BsScheduler role="none" id="x" tabIndex={-1} />,
  <BsSelect role="none" id="x" tabIndex={-1} />,
  <BsSignaturePad role="none" id="x" tabIndex={-1} />,
  <BsSplitter role="none" id="x" tabIndex={-1} />,
  <BsTabControl role="none" id="x" tabIndex={-1} />,
  <BsTileManager tiles={[]} id="x" tabIndex={-1} />,
  <BsTimelineItem role="none" id="x" tabIndex={-1} />,
  <BsTimeList role="none" id="x" tabIndex={-1} />,
  <BsTimepicker role="none" id="x" tabIndex={-1} />,
  <BsToggleButton id="x" tabIndex={-1} />,
  <BsTreeSelect role="none" id="x" tabIndex={-1} />,
  <BsTreeview role="none" id="x" tabIndex={-1} />,
  <BsTypeahead id="x" tabIndex={-1} />,
  // The combobox contract owns the input's role (#436): a consumer role must not compile.
  // @ts-expect-error role is not an accepted prop
  <BsTypeahead role="none" />,
  // The board is a region by contract (#440).
  // @ts-expect-error role is not an accepted prop
  <BsTileManager tiles={[]} role="none" />,
];

/**
 * The counter-example, kept so the reason for the rule above stays visible: this
 * compiles even against a props type that declares none of it, because the name is
 * hyphenated. Never build a passthrough probe out of these.
 */
export const vacuousProbe = <BsCarousel aria-label="proves nothing" aria-invented="also fine" />;
