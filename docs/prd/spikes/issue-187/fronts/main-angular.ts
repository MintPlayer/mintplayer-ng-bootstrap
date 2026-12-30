import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { BsFlowSurfaceBlockDirective, BsFlowSurfaceComponent } from './gen/angular/flow-surface/src/generated';
import { BsFlowSvgComponent } from './gen/angular/flow-svg/src/generated';

const query = new URLSearchParams(location.search);

@Component({
  selector: 'spike-app',
  imports: [BsFlowSurfaceComponent, BsFlowSurfaceBlockDirective, BsFlowSvgComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (svg) {
      <bs-flow-svg [extra]="extra()" />
    } @else {
      <bs-flow-surface [cull]="cull" [memo]="memo" [tick]="tick()">
        <ng-template bsFlowSurfaceBlock let-block><b>{{ block.text }}</b></ng-template>
      </bs-flow-surface>
    }
  `,
})
class App {
  readonly svg = query.has('svg');
  readonly cull = query.get('cull') !== '0';
  readonly memo = query.get('memo') === '1';
  readonly tick = signal(0);
  readonly extra = signal(false);
  constructor() {
    Object.assign(window, { setTick: (n: number) => this.tick.set(n), setExtra: () => this.extra.set(true) });
  }
}

const host = document.createElement('spike-app');
document.getElementById('app')!.append(host);
void bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });
