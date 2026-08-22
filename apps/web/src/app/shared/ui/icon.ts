import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Renderer2,
  effect,
  inject,
  input,
} from '@angular/core';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  Bookmark,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Columns3,
  Compass,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  Flame,
  History,
  Info,
  List,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Medal,
  Palette,
  Phone,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Tent,
  Trash2,
  TrendingUp,
  AlertTriangle,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
  type LucideIconData,
} from 'lucide-angular';

/** Every icon the app uses (Lucide). */
export const Icons = {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  Bookmark,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Columns3,
  Compass,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  Flame,
  History,
  Info,
  List,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Medal,
  Palette,
  Phone,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Tent,
  Trash2,
  TrendingUp,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
} as const;

export type IconData = LucideIconData;

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Renders a Lucide icon as inline SVG. Size and colour come from classes on <app-icon>
 * (e.g. class="h-4 w-4 text-forest"); the SVG always fills the element.
 */
@Component({
  selector: 'app-icon',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-block shrink-0',
    'aria-hidden': 'true',
  },
})
export class IconComponent {
  readonly img = input.required<IconData>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);

  constructor() {
    effect(() => {
      const nodes = this.img();
      const el = this.host.nativeElement;
      while (el.firstChild) el.removeChild(el.firstChild);

      const svg = this.renderer.createElement('svg', SVG_NS) as SVGSVGElement;
      const attrs: Record<string, string> = {
        xmlns: SVG_NS,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        class: 'block h-full w-full',
      };
      for (const [name, value] of Object.entries(attrs)) svg.setAttribute(name, value);

      for (const [tag, nodeAttrs] of nodes) {
        const child = this.renderer.createElement(tag, SVG_NS) as SVGElement;
        for (const [name, value] of Object.entries(nodeAttrs)) {
          if (name === 'key') continue;
          child.setAttribute(name, String(value));
        }
        svg.appendChild(child);
      }
      el.appendChild(svg);
    });
  }
}
