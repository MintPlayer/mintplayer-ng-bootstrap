import { applyButtonBarChange as apply, type ButtonBarChange, type ButtonBarGroup } from '@mintplayer/ui-core/button-bar';
import { toRaw } from 'vue';

/**
 * Applies one `customizeChange` to a bar's groups and returns the new groups, or `groups` itself when the change
 * does not concern them. `create` builds the group "Add group" asks for, when yours carry more than a label.
 *
 * Groups kept in a `ref` are reactive proxies, while a change names the objects behind them (the component works
 * with raw values), so this works on those.
 */
export function applyButtonBarChange<G extends ButtonBarGroup = ButtonBarGroup>(groups: readonly G[], change: ButtonBarChange, create?: (label: string) => G): readonly G[] {
  const raw = toRaw(groups);
  const next = apply<G>(raw, change, create);
  return next === raw ? groups : next;
}
