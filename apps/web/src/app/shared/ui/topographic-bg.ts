import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Topographic contour lines in the background. Position, size and colour come from classes on the element. */
@Component({
  selector: 'app-topo-bg',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block pointer-events-none select-none', 'aria-hidden': 'true' },
  template: `
    <svg
      class="block h-full w-full"
      viewBox="0 0 800 220"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
    >
      <g stroke="currentColor" stroke-width="1" opacity="0.16">
        <path d="M-40 160 C 90 120, 170 210, 310 155 C 440 105, 520 185, 670 130 C 740 105, 790 120, 840 110" />
        <path d="M-40 120 C 110 80, 195 170, 330 118 C 460 70, 545 148, 690 95 C 760 70, 800 85, 840 72" />
        <path d="M-40 80 C 125 45, 215 130, 355 82 C 475 40, 565 110, 710 60 C 770 40, 810 48, 840 38" />
        <path d="M80 220 C 165 180, 260 195, 360 170 C 465 142, 575 215, 740 165" />
        <ellipse cx="640" cy="70" rx="95" ry="38" transform="rotate(-12 640 70)" />
        <ellipse cx="640" cy="70" rx="58" ry="22" transform="rotate(-12 640 70)" />
        <ellipse cx="180" cy="140" rx="80" ry="32" transform="rotate(8 180 140)" />
      </g>
    </svg>
  `,
})
export class TopographicBgComponent {}
