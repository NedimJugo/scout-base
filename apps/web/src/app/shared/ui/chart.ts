import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

export interface ChartDatum {
  name: string;
  value: number;
  color?: string;
}

interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const DEFAULT_COLORS = ['#1F3D2B', '#C2562B', '#6B7F4E', '#2F6F73', '#B5832A', '#8C5327'];

/** Shortens an X axis label to fit the column width (~6.5px per character at 12px). */
function fitLabel(label: string, bandWidth: number): string {
  const maxChars = Math.max(3, Math.floor((bandWidth - 4) / 6.5));
  return label.length <= maxChars ? label : `${label.slice(0, maxChars - 1).trimEnd()}…`;
}

function niceMax(max: number): number {
  if (max <= 0) return 4;
  if (max <= 4) return 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s * 4 >= max) ?? max;
  return Math.ceil(max / step) * step;
}

function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

function arcPath(cx: number, cy: number, outer: number, inner: number, start: number, end: number): string {
  const large = end - start > Math.PI ? 1 : 0;
  const [x1, y1] = polar(cx, cy, outer, start);
  const [x2, y2] = polar(cx, cy, outer, end);
  if (inner <= 0) {
    return `M ${cx} ${cy} L ${x1} ${y1} A ${outer} ${outer} 0 ${large} 1 ${x2} ${y2} Z`;
  }
  const [x3, y3] = polar(cx, cy, inner, end);
  const [x4, y4] = polar(cx, cy, inner, start);
  return `M ${x1} ${y1} A ${outer} ${outer} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${inner} ${inner} 0 ${large} 0 ${x4} ${y4} Z`;
}

/**
 * Simple SVG charts (bar, pie, line).
 * The parent sets the height (e.g. div class="h-64").
 */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-full w-full' },
  template: `
    @if (width() > 0 && height() > 0) {
      <svg [attr.width]="width()" [attr.height]="height()" class="block overflow-visible" role="img" [attr.aria-label]="seriesName()">
        @if (type() === 'pie') {
          @for (slice of slices(); track $index) {
            <path
              [attr.d]="slice.path"
              [attr.fill]="slice.color"
              stroke="var(--color-surface)"
              stroke-width="1"
              (mouseenter)="hover.set($index)"
              (mouseleave)="hover.set(null)"
            />
            @if (showLabels()) {
              <text
                [attr.x]="slice.labelX"
                [attr.y]="slice.labelY"
                [attr.text-anchor]="slice.labelX >= pieCenter().cx ? 'start' : 'end'"
                dominant-baseline="central"
                font-size="12"
                [attr.fill]="slice.color"
              >
                {{ slice.value }}
              </text>
            }
          }
        } @else {
          @for (tick of yTicks(); track tick.value) {
            <text
              [attr.x]="margins().left - 6"
              [attr.y]="tick.y"
              text-anchor="end"
              dominant-baseline="central"
              font-size="12"
              fill="var(--color-ink-muted)"
            >
              {{ tick.value }}
            </text>
          }
          <line
            [attr.x1]="margins().left"
            [attr.x2]="width() - margins().right"
            [attr.y1]="plotBottom()"
            [attr.y2]="plotBottom()"
            stroke="var(--color-ink-muted)"
            stroke-opacity="0.5"
          />
          @for (point of points(); track $index) {
            <text
              [attr.x]="point.cx"
              [attr.y]="plotBottom() + 16"
              text-anchor="middle"
              font-size="12"
              fill="var(--color-ink-muted)"
            >
              <title>{{ point.name }}</title>
              {{ point.axisLabel }}
            </text>
          }
          @if (type() === 'bar') {
            @for (point of points(); track $index) {
              <path
                [attr.d]="point.barPath"
                [attr.fill]="point.color"
                (mouseenter)="hover.set($index)"
                (mouseleave)="hover.set(null)"
              />
            }
          } @else {
            <polyline [attr.points]="linePoints()" fill="none" stroke="#C2562B" stroke-width="2.5" />
            @for (point of points(); track $index) {
              <circle
                [attr.cx]="point.cx"
                [attr.cy]="point.cy"
                r="4"
                fill="var(--color-surface)"
                stroke="#C2562B"
                stroke-width="2"
                (mouseenter)="hover.set($index)"
                (mouseleave)="hover.set(null)"
              />
            }
          }
        }
      </svg>
      @if (tooltip(); as tip) {
        <div
          class="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-journal border border-border bg-surface px-2.5 py-1.5 text-xs shadow-sm"
          [style.left.px]="tip.x"
          [style.top.px]="tip.y - 6"
        >
          <p class="font-semibold text-ink">{{ tip.name }}</p>
          <p class="tabular-nums" [style.color]="tip.color">{{ seriesName() }} : {{ tip.value }}</p>
        </div>
      }
    }
  `,
})
export class ChartComponent {
  readonly type = input<'bar' | 'pie' | 'line'>('bar');
  readonly data = input.required<ChartDatum[]>();
  readonly colors = input<string[]>(DEFAULT_COLORS);
  readonly seriesName = input('Vrijednost');
  readonly innerRadius = input(0);
  readonly outerRadius = input(85);
  readonly paddingAngle = input(0);
  readonly showLabels = input(false);
  readonly margins = input<Margins>({ top: 8, right: 12, bottom: 24, left: 36 });

  protected readonly width = signal(0);
  protected readonly height = signal(0);
  protected readonly hover = signal<number | null>(null);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const measure = () => {
        this.width.set(host.clientWidth);
        this.height.set(host.clientHeight);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private colorAt(idx: number, datum: ChartDatum): string {
    if (datum.color) return datum.color;
    const palette = this.colors();
    return palette[idx % palette.length] ?? '#1F3D2B';
  }

  protected readonly yMax = computed(() => niceMax(Math.max(0, ...this.data().map((d) => d.value))));
  protected readonly plotBottom = computed(() => this.height() - this.margins().bottom);

  protected readonly yTicks = computed(() => {
    const max = this.yMax();
    const { top } = this.margins();
    const plotHeight = this.plotBottom() - top;
    const step = max / 4;
    return [0, 1, 2, 3, 4].map((i) => ({
      value: Math.round(step * i * 100) / 100,
      y: this.plotBottom() - (plotHeight * i) / 4,
    }));
  });

  protected readonly points = computed(() => {
    const data = this.data();
    const { top, left, right } = this.margins();
    const plotWidth = Math.max(0, this.width() - left - right);
    const plotHeight = Math.max(0, this.plotBottom() - top);
    const band = data.length ? plotWidth / data.length : 0;
    const barWidth = band * 0.8;
    const max = this.yMax();
    return data.map((d, idx) => {
      const cx = left + band * idx + band / 2;
      const barHeight = max ? (d.value / max) * plotHeight : 0;
      const cy = this.plotBottom() - barHeight;
      const x0 = cx - barWidth / 2;
      const r = Math.min(4, barWidth / 2, barHeight);
      const barPath =
        barHeight <= 0
          ? ''
          : `M ${x0} ${this.plotBottom()} L ${x0} ${cy + r} Q ${x0} ${cy} ${x0 + r} ${cy} ` +
            `L ${x0 + barWidth - r} ${cy} Q ${x0 + barWidth} ${cy} ${x0 + barWidth} ${cy + r} ` +
            `L ${x0 + barWidth} ${this.plotBottom()} Z`;
      return {
        name: d.name,
        axisLabel: fitLabel(d.name, band),
        value: d.value,
        cx,
        cy,
        barPath,
        color: this.colorAt(idx, d),
      };
    });
  });

  protected readonly linePoints = computed(() =>
    this.points()
      .map((p) => `${p.cx},${p.cy}`)
      .join(' ')
  );

  protected readonly pieCenter = computed(() => ({ cx: this.width() / 2, cy: this.height() / 2 }));

  protected readonly slices = computed(() => {
    const data = this.data();
    const total = data.reduce((sum, d) => sum + d.value, 0);
    const { cx, cy } = this.pieCenter();
    const outer = Math.min(this.outerRadius(), Math.min(this.width(), this.height()) / 2 - 4);
    const inner = Math.min(this.innerRadius(), outer - 1);
    const pad = data.length > 1 ? (this.paddingAngle() * Math.PI) / 180 : 0;
    let angle = -Math.PI / 2;
    return data.map((d, idx) => {
      const sweep = total ? (d.value / total) * Math.PI * 2 : 0;
      const start = angle + pad / 2;
      const end = Math.max(start, angle + sweep - pad / 2);
      angle += sweep;
      const mid = (start + end) / 2;
      const [labelX, labelY] = polar(cx, cy, outer + 14, mid);
      const [tipX, tipY] = polar(cx, cy, (outer + Math.max(inner, 0)) / 2, mid);
      const path =
        sweep >= Math.PI * 2 - 1e-6
          ? arcPath(cx, cy, outer, inner, -Math.PI / 2, (Math.PI * 3) / 2 - 1e-4)
          : arcPath(cx, cy, outer, inner, start, end);
      return { name: d.name, value: d.value, color: this.colorAt(idx, d), path, labelX, labelY, tipX, tipY };
    });
  });

  protected readonly tooltip = computed(() => {
    const idx = this.hover();
    if (idx === null) return null;
    if (this.type() === 'pie') {
      const s = this.slices()[idx];
      return s ? { name: s.name, value: s.value, color: s.color, x: s.tipX, y: s.tipY } : null;
    }
    const p = this.points()[idx];
    return p ? { name: p.name, value: p.value, color: p.color, x: p.cx, y: p.cy } : null;
  });
}
