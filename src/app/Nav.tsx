import {
  BookOpen,
  BookText,
  ChartNoAxesColumn,
  GraduationCap,
  House,
  Menu,
  RotateCcw,
  Settings,
} from "lucide-react";

// Speaking and Media join this list when they work.
const sections = [
  { route: "home", name: "Home", Icon: House },
  { route: "practice", name: "Review", Icon: RotateCcw },
  { route: "learn", name: "Learn", Icon: GraduationCap },
  { route: "read", name: "Read", Icon: BookText },
  { route: "notebook", name: "Notebook", Icon: BookOpen },
  { route: "progress", name: "Progress", Icon: ChartNoAxesColumn, more: true },
  { route: "settings", name: "Settings", Icon: Settings, more: true },
];

export function Nav({ route }: { route: string }) {
  const link = (s: (typeof sections)[number], className?: string) => (
    <a
      key={s.route}
      className={className}
      href={"#/" + s.route}
      aria-current={s.route === route ? "page" : undefined}
    >
      <s.Icon aria-hidden="true" />
      {s.name}
    </a>
  );
  return (
    <nav className="shell-nav" aria-label="Main">
      {sections.map((s) => link(s, s.more ? "secondary" : undefined))}
      {/* Narrow screens keep the less used sections under one menu. */}
      <details className="more" key={route}>
        <summary>
          <Menu aria-hidden="true" />
          More
        </summary>
        <div>{sections.filter((s) => s.more).map((s) => link(s))}</div>
      </details>
    </nav>
  );
}
