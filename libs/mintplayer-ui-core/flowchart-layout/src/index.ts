import type { FlowLayout } from '@mintplayer/ui-core/flowchart';
import { layered, LayoutOptions } from './generated/layout';

/**
 * Layered layout (PRD #187 §4.6): the main path, which follows the first exit of each block, goes straight on; a decision's
 * other exits go to the side; a loop comes back along the outside. The same chart always gives the same places.
 *
 * `new FlowEditor({ layout: layeredLayout })`. An app that doesn't import this doesn't ship it.
 */
export const layeredLayout: FlowLayout = (chart, kinds, options, ids) =>
  layered(chart, kinds, new LayoutOptions(options.direction ?? 'down', options.gap ?? 50, options.layerGap ?? 64), [...ids]);
