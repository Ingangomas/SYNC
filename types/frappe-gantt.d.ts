declare module "frappe-gantt" {
  export interface GanttTask {
    id: string;
    name: string;
    start: string;
    end: string;
    progress?: number;
    dependencies?: string;
    custom_class?: string;
    color?: string;
    color_progress?: string;
  }

  export interface GanttOptions {
    view_mode?: string;
    view_modes?: string[];
    bar_height?: number;
    padding?: number;
    ignore?: (string | Date)[];
    holidays?: Record<string, string | (string | Date | { date: string; label: string })[]>;
    popup_on?: "click" | "hover";
    readonly?: boolean;
    readonly_dates?: boolean;
    readonly_progress?: boolean;
    on_click?: (task: GanttTask) => void;
    on_date_change?: (task: GanttTask, start: Date, end: Date) => void;
    on_progress_change?: (task: GanttTask, progress: number) => void;
    on_double_click?: (task: GanttTask) => void;
    popup?: (context: {
      task: GanttTask;
      chart: unknown;
      get_title: () => HTMLElement;
      get_subtitle: () => HTMLElement;
      get_details: () => HTMLElement;
      set_title: (html: string) => void;
      set_subtitle: (html: string) => void;
      set_details: (html: string) => void;
      add_action: (html: string, fn: (task: GanttTask) => void) => void;
    }) => void | false;
  }

  export default class Gantt {
    constructor(
      wrapper: string | HTMLElement | SVGElement,
      tasks: GanttTask[],
      options?: GanttOptions
    );
    refresh(tasks: GanttTask[]): void;
    change_view_mode(mode: string): void;
  }
}
