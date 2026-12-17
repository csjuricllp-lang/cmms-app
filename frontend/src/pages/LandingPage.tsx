import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Box,
  CalendarClock,
  Check,
  ClipboardList,
  CloudOff,
  Factory,
  FileSpreadsheet,
  Files,
  Gauge,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Package,
  RefreshCcw,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  Wrench,
  Zap,
  Building2,
} from 'lucide-react';

// Primary button colour is the brand accent, unchanged; only the text style is standard.
const primaryCta =
  'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-primary text-primary-foreground text-[15px] font-medium shadow-sm hover:bg-primary/90 transition-colors';
const secondaryCta =
  'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-card border border-border text-foreground text-[15px] font-medium hover:bg-muted transition-colors';

/** Fades content in once as it scrolls into view; no motion for people who prefer reduced motion. */
const Reveal = ({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) => {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
};

const SectionHeading = ({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) => (
  <Reveal className="max-w-2xl mx-auto text-center mb-14">
    <p className="text-[14px] font-semibold text-primary mb-3">{eyebrow}</p>
    <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-foreground text-balance">{title}</h2>
    {intro && <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground text-pretty">{intro}</p>}
  </Reveal>
);

export const LandingPage = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  // Signed-in users go straight to the app.
  useEffect(() => {
    if (token) navigate('/dashboard');
  }, [token, navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden selection:bg-primary/20">
      {/* Navigation */}
      <nav className="fixed top-0 inset-x-0 z-50 border-b border-border bg-card/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 md:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white text-[15px] font-semibold">J</span>
            <span className="text-[16px] font-semibold tracking-tight">CMMS Juric</span>
          </Link>
          <div className="hidden md:flex items-center gap-8 text-[14px] font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">How it works</a>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link to="/login" className="text-[14px] font-medium text-muted-foreground hover:text-foreground transition-colors px-2">
              Log in
            </Link>
            <Link to="/register" className="inline-flex items-center h-9 px-4 rounded-lg bg-primary text-primary-foreground text-[14px] font-medium shadow-sm hover:bg-primary/90 transition-colors">
              Start free trial
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-32 md:pt-40 pb-16 px-5 md:px-6">
        {/* One soft wash of the brand colour behind the hero */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(60%_55%_at_50%_0%,hsl(var(--primary-raw)/0.10),transparent)]" />
        <div className="relative max-w-3xl mx-auto text-center">
          <Reveal>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-card text-[13px] font-medium text-muted-foreground">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              Maintenance software for plants and facilities
            </span>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-6 text-[40px] leading-[1.1] md:text-6xl md:leading-[1.05] font-semibold tracking-tight text-foreground">
              Stop fixing.
              <br />
              <span className="text-primary">Start preventing.</span>
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 text-[17px] md:text-[19px] leading-relaxed text-muted-foreground max-w-2xl mx-auto text-pretty">
              Plan preventive maintenance, manage work orders and keep track of every asset and spare part, in one system your whole team can use from the office or the shop floor.
            </p>
          </Reveal>
          <Reveal delay={0.15} className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/register" className={`${primaryCta} w-full sm:w-auto`}>
              Start free trial <ArrowRight className="w-4 h-4" />
            </Link>
            <a href="#how-it-works" className={`${secondaryCta} w-full sm:w-auto`}>
              See how it works
            </a>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-4 text-[13px] text-muted-foreground">No credit card required</p>
          </Reveal>
        </div>

        <Reveal delay={0.25} className="relative max-w-6xl mx-auto mt-16 md:mt-20">
          <AppPreview />
        </Reveal>
      </section>

      {/* Who it's for (industries, not customer logos) */}
      <section className="py-12 px-5 md:px-6 border-y border-border bg-card">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <p className="text-[14px] font-medium text-muted-foreground shrink-0">Built for maintenance teams in</p>
          <div className="flex flex-wrap justify-center md:justify-end gap-x-8 gap-y-3 text-[15px] font-medium text-foreground/80">
            {[
              { icon: Factory, label: 'Manufacturing' },
              { icon: Building2, label: 'Facility management' },
              { icon: Zap, label: 'Utilities' },
              { icon: Warehouse, label: 'Warehousing' },
              { icon: Wrench, label: 'Workshops' },
            ].map(({ icon: Icon, label }) => (
              <span key={label} className="inline-flex items-center gap-2">
                <Icon className="w-4 h-4 text-muted-foreground" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 md:py-28 px-5 md:px-6 scroll-mt-16">
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="Features"
            title="Everything your maintenance team needs, in one place"
            intro="Replace paper logbooks, spreadsheets and phone calls with one system that everyone on the team can use."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.05}>
                <div className="h-full p-6 rounded-xl bg-card border border-border hover:border-primary/40 hover:shadow-sm transition-all">
                  <span className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <f.icon className="w-5 h-5" />
                  </span>
                  <h3 className="mt-5 text-[17px] font-semibold text-foreground">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{f.description}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-24 md:py-28 px-5 md:px-6 bg-card border-y border-border scroll-mt-16">
        <div className="max-w-6xl mx-auto">
          <SectionHeading eyebrow="How it works" title="Up and running in three steps" />
          <ol className="grid md:grid-cols-3 gap-8 md:gap-10">
            {STEPS.map((step, i) => (
              <Reveal key={step.title} delay={i * 0.05}>
                <li className="list-none">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full border border-primary/30 bg-primary/10 text-primary text-[14px] font-semibold flex items-center justify-center tabular-nums">
                      {i + 1}
                    </span>
                    <step.icon className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <h3 className="mt-5 text-[17px] font-semibold text-foreground">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{step.description}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-24 md:py-28 px-5 md:px-6 scroll-mt-16">
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="Pricing"
            title="One plan, every feature"
            intro="No tiers to compare and nothing held back. Everyone on your team gets the full product, with no hidden fees."
          />
          <Reveal className="max-w-4xl mx-auto">
            <PlanCard />
          </Reveal>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="pb-24 md:pb-28 px-5 md:px-6">
        <Reveal className="max-w-4xl mx-auto">
          <div className="relative overflow-hidden rounded-2xl bg-card border border-border px-6 py-14 md:px-16 md:py-16 text-center shadow-sm">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_50%_0%,hsl(var(--primary-raw)/0.08),transparent)]" />
            <div className="relative">
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-foreground">Ready to get ahead of breakdowns?</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground max-w-xl mx-auto">
                Set up your first site and start scheduling work today.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link to="/register" className={`${primaryCta} w-full sm:w-auto`}>
                  Start free trial <ArrowRight className="w-4 h-4" />
                </Link>
                <Link to="/login" className={`${secondaryCta} w-full sm:w-auto`}>
                  Log in
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-8 px-5 md:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-[14px]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-white text-[13px] font-semibold">J</span>
            <span className="font-semibold">CMMS Juric</span>
          </div>
          <div className="flex items-center gap-6 text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
            <Link to="/login" className="hover:text-foreground transition-colors">Log in</Link>
          </div>
          <p className="text-[13px] text-muted-foreground">© {new Date().getFullYear()} CMMS Juric. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

// ─── Content ────────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: ClipboardList,
    title: 'Work orders',
    description: 'Create, assign and track jobs from start to finish. Technicians record time, parts, photos and checklists as they work.',
  },
  {
    icon: CalendarClock,
    title: 'Preventive maintenance',
    description: 'Schedule recurring tasks by date or meter reading, so you catch problems before they turn into breakdowns.',
  },
  {
    icon: Box,
    title: 'Assets and locations',
    description: 'A single register for all your equipment, organised by site, building and line, with full history and QR labels.',
  },
  {
    icon: ShoppingCart,
    title: 'Parts and purchasing',
    description: 'See what is in stock, get alerts before you run out and raise purchase orders with approvals built in.',
  },
  {
    icon: MessageSquare,
    title: 'Requests and approvals',
    description: 'Anyone on your team can report a problem. Each request is reviewed and approved before work begins.',
  },
  {
    icon: CloudOff,
    title: 'Built for the shop floor',
    description: 'Scan a QR code to open any asset, and keep working without a signal. Your changes sync as soon as you are back online.',
  },
];

const STEPS = [
  {
    icon: FileSpreadsheet,
    title: 'Add your sites and assets',
    description: 'Map out your sites, buildings and lines, then import your assets, parts and schedules from existing spreadsheets.',
  },
  {
    icon: CalendarClock,
    title: 'Plan preventive maintenance',
    description: 'Set up schedules by date or meter reading. Work orders are created automatically when each task falls due.',
  },
  {
    icon: BarChart3,
    title: 'Get the work done and measure it',
    description: 'Assign jobs, follow their progress and costs, and use reports to see where your downtime and spending come from.',
  },
];

// Every feature listed here exists in the app today.
const PLAN_FEATURES = [
  'Work orders with checklists, photos and time logs',
  'Preventive maintenance by date or meter reading',
  'Assets and location hierarchy with QR labels',
  'Meter tracking and readings',
  'Parts inventory with low-stock alerts',
  'Purchase orders with approval chains',
  'Maintenance requests and approvals',
  'Provider and customer records',
  'Scheduler, shifts and team rosters',
  'Analytics and reports',
  'Audit trail of every change',
  'Mobile access with offline sync',
  'Import from Excel spreadsheets',
  'Single sign-on, API access and webhooks',
];

const PlanCard = () => (
  <div className="rounded-2xl bg-card border border-primary/30 shadow-md ring-1 ring-primary/10 overflow-hidden md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
    {/* Price */}
    <div className="p-7 md:p-9 bg-primary/[0.04] border-b md:border-b-0 md:border-r border-border flex flex-col">
      <h3 className="text-[16px] font-semibold text-primary">CMMS Juric</h3>
      <p className="mt-1 text-[14px] text-muted-foreground">All features included</p>
      <div className="mt-6 flex items-baseline gap-2">
        <span className="text-5xl font-semibold tracking-tight tabular-nums">₹2,000</span>
      </div>
      <p className="mt-1 text-[14px] text-muted-foreground">per user / month</p>
      <div className="mt-8 md:mt-auto pt-0 md:pt-8">
        <Link to="/register" className={`${primaryCta} w-full`}>
          Start free trial <ArrowRight className="w-4 h-4" />
        </Link>
        <p className="mt-3 text-center text-[13px] text-muted-foreground">No credit card required</p>
      </div>
    </div>

    {/* Everything included */}
    <div className="p-7 md:p-9">
      <p className="text-[14px] font-semibold text-foreground">Everything included</p>
      <ul className="mt-5 grid sm:grid-cols-2 gap-x-6 gap-y-3">
        {PLAN_FEATURES.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-[15px] leading-snug text-foreground">
            <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
            {feature}
          </li>
        ))}
      </ul>
    </div>
  </div>
);

// ─── Product preview (an illustration of the app, styled like the real UI) ─────

const PREVIEW_NAV = [
  {
    title: 'Maintenance',
    items: [
      { name: 'Dashboard', icon: LayoutDashboard, active: true },
      { name: 'Work Orders', icon: ClipboardList },
      { name: 'Preventive Maintenance', icon: RefreshCcw },
      { name: 'Requests', icon: MessageSquare },
    ],
  },
  {
    title: 'Assets & Inventory',
    items: [
      { name: 'Locations', icon: MapPin },
      { name: 'Assets', icon: Box },
      { name: 'Parts & Inventory', icon: Package },
      { name: 'Meters', icon: Gauge },
    ],
  },
  {
    title: 'Procurement',
    items: [
      { name: 'Purchase Orders', icon: ShoppingCart },
      { name: 'Providers', icon: Truck },
    ],
  },
  {
    title: 'System',
    items: [
      { name: 'Analytics', icon: BarChart3 },
      { name: 'People & Teams', icon: Users },
      { name: 'Files', icon: Files },
      { name: 'Settings', icon: Settings },
    ],
  },
];

const PREVIEW_BARS = [55, 75, 50, 95, 85, 60, 40];
const PREVIEW_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const AppPreview = () => (
  <div className="rounded-2xl border border-border bg-card shadow-[0_24px_60px_-20px_rgba(15,23,42,0.25)] overflow-hidden select-none" aria-hidden="true">
    {/* Window bar */}
    <div className="h-10 border-b border-border flex items-center px-4 gap-2 bg-muted/50">
      <span className="w-2.5 h-2.5 rounded-full bg-foreground/15" />
      <span className="w-2.5 h-2.5 rounded-full bg-foreground/15" />
      <span className="w-2.5 h-2.5 rounded-full bg-foreground/15" />
      <span className="ml-4 h-5 w-56 max-w-[50%] rounded-md bg-card border border-border" />
    </div>

    <div className="flex h-[420px] md:h-[500px] text-left">
      {/* Sidebar */}
      <div className="hidden md:flex w-52 shrink-0 flex-col gap-4 border-r border-border bg-card p-3 overflow-hidden">
        {PREVIEW_NAV.map((group) => (
          <div key={group.title}>
            <p className="px-2.5 mb-1 text-[11px] font-medium text-muted-foreground">{group.title}</p>
            {group.items.map((item) => (
              <div
                key={item.name}
                className={`flex items-center gap-2.5 px-2.5 h-7 rounded-md text-[12px] ${
                  item.active ? 'bg-primary/10 text-primary font-semibold' : 'text-foreground/70 font-medium'
                }`}
              >
                <item.icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.name}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Workspace */}
      <div className="flex-1 min-w-0 bg-background p-4 md:p-6 flex flex-col gap-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-foreground">Overview</p>
            <p className="text-[12px] text-muted-foreground truncate">Main plant · this week</p>
          </div>
          <span className="shrink-0 h-8 px-3 rounded-md bg-primary text-primary-foreground text-[12px] font-medium flex items-center">+ New work order</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Open work orders', value: '24', note: '6 due today' },
            { label: 'Overdue', value: '3', note: 'Needs attention', alert: true },
            { label: 'PM compliance', value: '98%', note: 'Last 30 days' },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-border bg-card p-3 md:p-4">
              <p className="text-[11px] md:text-[12px] leading-tight text-muted-foreground">{s.label}</p>
              <p className={`mt-1 text-xl md:text-2xl font-semibold tabular-nums ${s.alert ? 'text-rose-600' : 'text-foreground'}`}>{s.value}</p>
              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{s.note}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-3 flex-1 min-h-0">
          <div className="flex-[2] min-w-0 rounded-lg border border-border bg-card p-4 flex flex-col">
            <p className="text-[13px] font-semibold text-foreground">Completed work orders</p>
            <p className="text-[11px] text-muted-foreground">Last 7 days</p>
            <div className="mt-4 flex-1 flex items-end justify-between gap-2 min-h-0">
              {PREVIEW_BARS.map((h, i) => (
                <div key={i} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                  <div className="w-full max-w-[28px] rounded-t bg-primary/85" style={{ height: `${h}%` }} />
                  <span className="text-[11px] text-muted-foreground">{PREVIEW_DAYS[i]}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden sm:flex flex-1 min-w-0 rounded-lg border border-border bg-card p-4 flex-col">
            <p className="text-[13px] font-semibold text-foreground mb-3">Recent activity</p>
            <div className="space-y-3 overflow-hidden">
              {[
                { who: 'Anil', what: 'completed “HVAC inspection”', when: '10 min ago' },
                { who: 'Priya', what: 'started “Fix leaking pipe”', when: '1 hour ago' },
                { who: 'Rahul', what: 'was assigned “Generator PM”', when: '2 hours ago' },
                { who: 'Meera', what: 'approved PO-0142', when: '5 hours ago' },
              ].map((a) => (
                <div key={a.what} className="flex gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[12px] text-foreground leading-snug"><span className="font-semibold">{a.who}</span> {a.what}</p>
                    <p className="text-[11px] text-muted-foreground">{a.when}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);
