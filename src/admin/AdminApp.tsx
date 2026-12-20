import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowRight,
  UserCheck,
  ShieldCheck,
  BookOpen,
  BriefcaseBusiness,
  ExternalLink,
  Eye,
  Facebook,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  Inbox,
  FileDown,
  Shapes,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Settings,
  Sparkles,
  Tag,
} from 'lucide-react';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { PROJECT_CATEGORIES } from '../lib/content';
import { CollectionEditor, Row } from './CollectionEditor';
import { SettingsEditor, SettingsGroup } from './SettingsEditor';
import { InquiriesPanel } from './InquiriesPanel';
import { DocumentsPanel } from './DocumentsPanel';
import { LogoStripsPanel } from './LogoStripsPanel';
import { portfolioFields, portfolioFormNote } from './portfolioForm';
import { blankPost, PortfolioBadge, postFields, preparePostEdit, syncPostToPortfolio } from './postForm';
import { ReviewsPanel } from './ReviewsPanel';
import { EnrolmentsPanel } from './EnrolmentsPanel';
import { InstructorsPanel } from './InstructorsPanel';
import { PeoplePanel } from './PeoplePanel';
import { COURSE_CATEGORIES, COURSE_LEVELS } from '../data/courses';
import { PACKAGE_SERVICES } from '../components/PricingSection';
import { postToFacebook } from './facebook';
import { btnGhost, btnPrimary, Field, inputCls, Notice } from './ui';

type Tab =
  | 'overview'
  | 'portfolio'
  | 'logos'
  | 'posts'
  | 'inquiries'
  | 'enrolments'
  | 'instructors'
  | 'courses'
  | 'documents'
  | 'reviews'
  | 'pricing'
  | 'faqs'
  | 'people'
  | 'settings';

/** only the owner (primary system admin) sees these */
const OWNER_TABS: Tab[] = ['people', 'settings', 'instructors'];

const TABS: { id: Tab; label: string; icon: React.ElementType; hint: string }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, hint: 'Summary & quick actions' },
  { id: 'inquiries', label: 'Inquiries & Bookings', icon: Inbox, hint: 'Client messages & corporate training bookings' },
  { id: 'enrolments', label: 'Course Registrations', icon: GraduationCap, hint: 'Students, payments, training links & certificates' },
  { id: 'people', label: 'People', icon: ShieldCheck, hint: 'Everyone in the system: last login, deactivate, delete, admins (owner only)' },
  { id: 'instructors', label: 'Instructors & Accounts', icon: UserCheck, hint: 'Approve instructors, assign courses, student accounts' },
  { id: 'documents', label: 'Quotes & Invoices', icon: FileText, hint: 'Quotations, invoices & receipts' },
  { id: 'reviews', label: 'Client Reviews', icon: Eye, hint: 'Watermarked previews & feedback' },
  { id: 'portfolio', label: 'Portfolio', icon: BriefcaseBusiness, hint: 'Case studies & projects' },
  { id: 'logos', label: 'Apps & Client Logos', icon: Shapes, hint: 'Scrolling logo strips' },
  { id: 'posts', label: 'Updates & Facebook', icon: Megaphone, hint: 'News & social posts' },
  { id: 'courses', label: 'Online Courses', icon: BookOpen, hint: 'Individual courses on the Training page' },
  { id: 'pricing', label: 'Packages', icon: Tag, hint: 'Consultancy pricing tiers' },
  { id: 'faqs', label: 'FAQs', icon: HelpCircle, hint: 'Common questions' },
  { id: 'settings', label: 'Site Settings', icon: Settings, hint: 'Live systems, training & copy' },
];

const siteUrl = () => window.location.href.replace(/admin\.html.*$/, '');

interface OverviewStats {
  newInquiries: number;
  totalInquiries: number;
  projects: number;
  posts: number;
  packages: number;
  recentInquiries: { id: string; name: string; package: string; status: string; created_at: string }[];
}

// ---------------------------------------------------------------------
// Login screen
// ---------------------------------------------------------------------
const Login: React.FC<{ recovery: boolean; onRecovered: () => void }> = ({ recovery, onRecovered }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (recovery) {
      const { error } = await supabase!.auth.updateUser({ password });
      setBusy(false);
      if (error) setMsg({ kind: 'error', text: error.message });
      else onRecovered();
      return;
    }
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMsg({ kind: 'error', text: error.message });
  };

  const forgot = async () => {
    if (!email) {
      setMsg({ kind: 'error', text: 'Type your email first, then click “Forgot password”.' });
      return;
    }
    const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.href.split('#')[0] });
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: 'Check your email for a reset link.' });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0B1220] via-[#0F2447] to-[#1E88E5]">
      <form
        onSubmit={login}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-white/20 p-8 space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 p-2 flex items-center justify-center shadow-sm">
            <img
              src={`${import.meta.env.BASE_URL}images/brand/logo-mark-blue.png`}
              alt="estemsol"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="font-display font-extrabold text-2xl text-[#071C41]">
              {recovery ? 'Set a new password' : 'estemsol Admin'}
            </h1>
            <p className="text-xs text-slate-500">
              {recovery ? 'Choose a new password for your account.' : 'Sign in to manage systems, projects & bookings.'}
            </p>
          </div>
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        {!recovery && (
          <Field label="Email address">
            <input
              className={inputCls}
              type="email"
              required
              placeholder="admin@estemsol.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}
        <Field label={recovery ? 'New password' : 'Password'}>
          <input
            className={inputCls}
            type="password"
            required
            minLength={6}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <button type="submit" className={btnPrimary + ' w-full py-3'} disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {recovery ? 'Save password' : 'Sign in to Dashboard'}
        </button>
        {!recovery && (
          <button
            type="button"
            onClick={forgot}
            className="w-full text-xs font-medium text-slate-500 hover:text-[#1E88E5] transition-colors cursor-pointer"
          >
            Forgot password?
          </button>
        )}
      </form>
    </div>
  );
};

// ---------------------------------------------------------------------
// Overview Panel
// ---------------------------------------------------------------------
const OverviewPanel: React.FC<{
  stats: OverviewStats | null;
  onNavigate: (tab: Tab, settingsGroup?: SettingsGroup) => void;
}> = ({ stats, onNavigate }) => {
  const metricCards = [
    {
      label: 'New Inquiries & Bookings',
      value: stats ? stats.newInquiries : '—',
      sub: stats ? `${stats.totalInquiries} total received` : 'Loading…',
      icon: Inbox,
      accent: 'bg-sky-50 text-[#1E88E5]',
      onClick: () => onNavigate('inquiries'),
    },
    {
      label: 'Portfolio Projects',
      value: stats ? stats.projects : '—',
      sub: 'Published case studies',
      icon: BriefcaseBusiness,
      accent: 'bg-indigo-50 text-indigo-600',
      onClick: () => onNavigate('portfolio'),
    },
    {
      label: 'Updates & News',
      value: stats ? stats.posts : '—',
      sub: 'Website & Facebook posts',
      icon: Megaphone,
      accent: 'bg-emerald-50 text-emerald-600',
      onClick: () => onNavigate('posts'),
    },
    {
      label: 'Pricing Packages',
      value: stats ? stats.packages : '—',
      sub: 'Active consultancy tiers',
      icon: Tag,
      accent: 'bg-amber-50 text-amber-600',
      onClick: () => onNavigate('pricing'),
    },
  ];

  const quickActions: { title: string; desc: string; icon: React.ElementType; tab: Tab; group?: SettingsGroup }[] = [
    {
      title: 'Manage Live Systems',
      desc: 'Add logos & live URLs for your running apps, websites & GIS portals',
      icon: Globe,
      tab: 'settings',
      group: 'systems',
    },
    {
      title: 'Edit Training Programs',
      desc: 'Update workshops, bootcamps & 1-on-1 mentorship offerings',
      icon: GraduationCap,
      tab: 'settings',
      group: 'training',
    },
    {
      title: 'Add Portfolio Project',
      desc: 'Publish new web, mobile, GIS, dashboard, or graphics work',
      icon: BriefcaseBusiness,
      tab: 'portfolio',
    },
    {
      title: 'Post Update & Facebook',
      desc: 'Share news to your website and Facebook Page in one click',
      icon: Megaphone,
      tab: 'posts',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#071C41] via-[#0B2D63] to-[#0690CF] p-6 sm:p-8 text-white shadow-lg">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              estemsol Control Center
            </span>
            <h2 className="mt-3 font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              Welcome back to your Dashboard
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-white/80 max-w-xl">
              Manage your live systems, training &amp; mentorship calendar, portfolio projects, pricing, and client inquiries from one place.
            </p>
          </div>
          <a
            href={siteUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#0B1220] text-xs font-bold hover:bg-sky-50 transition-colors shrink-0 self-start sm:self-auto"
          >
            Open Live Website
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.label}
              type="button"
              onClick={m.onClick}
              className="text-left bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md hover:border-[#1E88E5]/50 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${m.accent}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E88E5] group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="mt-4 font-display font-extrabold text-3xl text-[#0B1220]">{m.value}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">{m.label}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{m.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Quick Actions + Recent Inquiries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
          <h3 className="font-display font-bold text-base text-[#0B1220]">Quick Actions</h3>
          <p className="text-xs text-slate-500 mt-0.5">Jump straight to common updates.</p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.title}
                  type="button"
                  onClick={() => onNavigate(qa.tab, qa.group)}
                  className="text-left rounded-2xl border border-slate-200/80 p-4 hover:border-[#1E88E5] hover:bg-sky-50/40 transition-all cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#EBF4FF] text-[#1E88E5] flex items-center justify-center group-hover:bg-[#1E88E5] group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="mt-3 font-display font-bold text-sm text-[#0B1220]">{qa.title}</p>
                  <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">{qa.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0B1220]">Recent Inquiries &amp; Bookings</h3>
              <button
                type="button"
                onClick={() => onNavigate('inquiries')}
                className="text-xs font-semibold text-[#1E88E5] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {!stats && <p className="text-xs text-slate-400">Loading recent activity…</p>}
              {stats && stats.recentInquiries.length === 0 && (
                <p className="text-xs text-slate-400 py-6 text-center bg-slate-50 rounded-xl">
                  No inquiries or bookings yet.
                </p>
              )}
              {stats?.recentInquiries.map((inq) => (
                <button
                  key={inq.id}
                  type="button"
                  onClick={() => onNavigate('inquiries')}
                  className="w-full text-left p-3 rounded-xl border border-slate-100 hover:border-sky-200 hover:bg-sky-50/30 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-[#0B1220] truncate">{inq.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        inq.status === 'new'
                          ? 'bg-sky-100 text-[#1E88E5]'
                          : inq.status === 'done'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {inq.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#1E88E5] font-medium truncate mt-0.5">
                    {inq.package || 'General Inquiry'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {new Date(inq.created_at).toLocaleDateString()}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------
export const AdminApp: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [adminRole, setAdminRole] = useState<'owner' | 'admin'>('admin');
  const isOwner = adminRole === 'owner';
  const [recovery, setRecovery] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [settingsGroup, setSettingsGroup] = useState<SettingsGroup>('general');
  const [openDocId, setOpenDocId] = useState<string | null>(null);
  const [openReviewId, setOpenReviewId] = useState<string | null>(null);
  const [newInquiries, setNewInquiries] = useState(0);
  const [newEnrolments, setNewEnrolments] = useState(0);
  const [pendingInstructors, setPendingInstructors] = useState(0);
  const [overviewStats, setOverviewStats] = useState<OverviewStats | null>(null);
  const [alsoFacebook, setAlsoFacebook] = useState(true);
  const [fbMsg, setFbMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [fbBusy, setFbBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) {
      setIsAdmin(null);
      return;
    }
    (async () => {
      const { data } = await supabase.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
      if (!data) return setIsAdmin(false);
      // owner or secondary admin (before admin-roles.sql is run, every admin counts as owner)
      const { data: role, error } = await supabase.rpc('my_admin_role');
      if (error) {
        setAdminRole('owner');
        return setIsAdmin(true);
      }
      setAdminRole(role === 'owner' ? 'owner' : 'admin');
      setIsAdmin(role === 'owner' || role === 'admin');
    })();
  }, [session]);

  // a secondary admin never lands on an owner-only tab
  useEffect(() => {
    if (isAdmin && !isOwner && OWNER_TABS.includes(tab)) setTab('overview');
  }, [isAdmin, isOwner, tab]);

  const loadOverview = useCallback(async () => {
    if (!supabase || !isAdmin) return;
    const [newInq, allInq, proj, posts, pkgs, recent] = await Promise.all([
      supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new'),
      supabase.from('inquiries').select('id', { count: 'exact', head: true }),
      supabase.from('projects').select('id', { count: 'exact', head: true }),
      supabase.from('posts').select('id', { count: 'exact', head: true }),
      supabase.from('pricing_tiers').select('id', { count: 'exact', head: true }),
      supabase
        .from('inquiries')
        .select('id, name, package, status, created_at')
        .order('created_at', { ascending: false })
        .limit(4),
    ]);
    const newCount = newInq.count ?? 0;
    setNewInquiries(newCount);
    // new course registrations + students ready for a certificate
    // (tables may not exist until the training SQL files are run)
    Promise.all([
      supabase.from('enrollments').select('id', { count: 'exact', head: true }).eq('status', 'registered'),
      supabase
        .from('enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('instructor_completed', true)
        .is('certificate_no', null),
    ]).then(([a, b]) => setNewEnrolments((a.count ?? 0) + (b.error ? 0 : b.count ?? 0)));
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'instructor')
      .eq('instructor_status', 'pending')
      .then(({ count }) => setPendingInstructors(count ?? 0));
    setOverviewStats({
      newInquiries: newCount,
      totalInquiries: allInq.count ?? 0,
      projects: proj.count ?? 0,
      posts: posts.count ?? 0,
      packages: pkgs.count ?? 0,
      recentInquiries: recent.data ?? [],
    });
  }, [isAdmin]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const navigate = (nextTab: Tab, group?: SettingsGroup) => {
    if (group) setSettingsGroup(group);
    if (nextTab === 'documents') setOpenDocId(null);
    if (nextTab === 'reviews') setOpenReviewId(null);
    setTab(nextTab);
    if (nextTab === 'overview') loadOverview();
  };

  /** `before` = a message to show first (e.g. "Added to your Portfolio too.") */
  const sendToFacebook = useCallback(async (r: Row, reload?: () => void, before = '') => {
    setFbBusy(r.id);
    setFbMsg(null);
    try {
      await postToFacebook(r.id);
      setFbMsg({ kind: 'ok', text: `${before ? `${before} ` : ''}Posted to your Facebook Page ✔` });
      reload?.();
    } catch (e) {
      setFbMsg({ kind: 'error', text: `${before ? `${before} ` : ''}Facebook: ${(e as Error).message}` });
    } finally {
      setFbBusy(null);
    }
  }, []);

  if (!supabaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md">
          <Notice kind="error">
            Supabase is not connected yet. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to the{' '}
            <code>.env</code> file, then rebuild. See SETUP-DASHBOARD.md.
          </Notice>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E88E5]" />
      </div>
    );
  }

  if (!session || recovery) {
    return <Login recovery={recovery} onRecovered={() => setRecovery(false)} />;
  }

  if (isAdmin === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E88E5]" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-lg bg-white rounded-3xl border border-slate-200 p-7 space-y-3 shadow-sm">
          <h1 className="font-display font-extrabold text-xl">Almost there</h1>
          <p className="text-sm text-slate-600">
            You are signed in as <b>{session.user.email}</b>, but this account is not an admin yet. Run this once in Supabase → SQL
            Editor:
          </p>
          <pre className="text-xs bg-slate-900 text-sky-200 rounded-xl p-3 overflow-x-auto">
            {`insert into public.admins (user_id, email)\nvalues ('${session.user.id}', '${session.user.email}');`}
          </pre>
          <div className="flex gap-2 pt-2">
            <button type="button" className={btnPrimary} onClick={() => window.location.reload()}>
              I did it — reload
            </button>
            <button type="button" className={btnGhost} onClick={() => supabase!.auth.signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeMeta = TABS.find((t) => t.id === tab)!;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Sidebar */}
      <aside className="md:w-64 md:min-h-screen bg-gradient-to-b from-[#071C41] via-[#0A224D] to-[#071C41] text-slate-300 flex md:flex-col shrink-0">
        <div className="hidden md:flex items-center gap-3 px-5 py-6 text-white border-b border-white/10">
          <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 p-1.5 flex items-center justify-center shadow-md">
            <img
              src={`${import.meta.env.BASE_URL}images/brand/logo-mark-white.png`}
              alt="estemsol"
              className="w-full h-full object-contain"
            />
          </span>
          <div>
            <p className="font-display font-bold text-sm leading-tight">estemsol</p>
            <p className="text-[11px] text-slate-400">Admin Console</p>
          </div>
        </div>

        <nav className="flex md:flex-col overflow-x-auto md:overflow-visible px-2.5 md:px-3 py-3 gap-1 flex-1">
          {TABS.filter((t) => isOwner || !OWNER_TABS.includes(t.id)).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => navigate(t.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1E88E5] text-white shadow-lg shadow-sky-500/20'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.label}</span>
                {((t.id === 'inquiries' && newInquiries > 0) ||
                  (t.id === 'enrolments' && newEnrolments > 0) ||
                  (t.id === 'instructors' && pendingInstructors > 0)) && (
                  <span
                    className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white text-[#1E88E5]' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {t.id === 'inquiries' ? newInquiries : t.id === 'enrolments' ? newEnrolments : pendingInstructors}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex flex-col gap-1 px-3 py-4 border-t border-white/10 text-sm">
          <a
            href={siteUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
          >
            <ExternalLink className="w-4 h-4" /> View website
          </a>
          <button
            type="button"
            onClick={() => supabase!.auth.signOut()}
            className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer text-left"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
          <span className="px-3 pt-2 text-[11px] text-slate-500 truncate">
            {session.user.email}
            <span className="block text-[10px] font-semibold text-slate-400">{isOwner ? 'Owner' : 'Admin'}</span>
          </span>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-lg sm:text-xl text-[#0B1220] truncate">
              {activeMeta.label}
            </h1>
            <p className="text-xs text-slate-400 hidden sm:block">{activeMeta.hint}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a href={siteUrl()} target="_blank" rel="noopener noreferrer" className={btnGhost}>
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">View Website</span>
            </a>
            <button type="button" className={btnGhost + ' md:hidden'} onClick={() => supabase!.auth.signOut()}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {tab === 'overview' && <OverviewPanel stats={overviewStats} onNavigate={navigate} />}

          {tab === 'settings' && isOwner && (
            <SettingsEditor initialGroup={settingsGroup} onGroupChange={setSettingsGroup} />
          )}

          {tab === 'logos' && <LogoStripsPanel />}

          {tab === 'portfolio' && (
            <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
              <p className="text-sm text-slate-700">
                <b>PDF portfolio:</b> a branded A4 book of all your work, dated today. Choose the year and categories on the
                next page, then click <b>Download PDF</b>.
              </p>
              <a
                href="portfolio-book.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#071C41] text-white text-sm font-semibold hover:bg-[#0690CF]"
              >
                <FileDown className="w-4 h-4" /> Download portfolio PDF
              </a>
            </div>
            <CollectionEditor
              table="projects"
              title="Portfolio"
              description="Your real work. Mark up to 3 as “Featured” to show them in the phone preview at the top of the website."
              imageFolder="projects"
              blank={{
                title: '',
                client: '',
                category: PROJECT_CATEGORIES[0],
                year: String(new Date().getFullYear()),
                tagline: '',
                description: '',
                deliverables: [],
                palette: [],
                metric_label: '',
                metric_value: '',
                image_url: '',
                gallery: [],
                link_url: '',
                details: {},
                featured: false,
                published: true,
              }}
              fields={portfolioFields}
              formNote={portfolioFormNote}
              rowTitle={(r) => r.title}
              rowSubtitle={(r) => [r.client, r.category, r.year].filter(Boolean).join(' • ')}
              rowImage={(r) => r.image_url}
              rowActions={(r) =>
                r.link_url ? (
                  <a
                    href={r.link_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 text-[#0690CF] text-xs font-semibold hover:bg-sky-100 transition-colors"
                    title={r.link_url}
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Live link
                  </a>
                ) : null
              }
            />
            </>
          )}

          {tab === 'posts' && (
            <div className="space-y-4">
              {fbMsg && <Notice kind={fbMsg.kind}>{fbMsg.text}</Notice>}
              <CollectionEditor
                table="posts"
                title="Updates & Facebook"
                description="Write it once: it appears in the website's “Latest Updates”, can be posted to your Facebook Page, and is added to your Portfolio (switch that off for simple news)."
                imageFolder="posts"
                orderByCreated
                blank={blankPost()}
                fields={postFields}
                prepareEdit={preparePostEdit}
                rowTitle={(r) => r.title || r.body?.slice(0, 60)}
                rowSubtitle={(r) => new Date(r.created_at).toLocaleString()}
                rowImage={(r) => r.image_url}
                formExtra={(_r, isNew) =>
                  isNew ? (
                    <label className="mt-4 flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoFacebook}
                        onChange={(e) => setAlsoFacebook(e.target.checked)}
                        className="w-4 h-4 accent-[#1877F2]"
                      />
                      <Facebook className="w-4 h-4 text-[#1877F2]" />
                      Also post this to my Facebook Page
                    </label>
                  ) : null
                }
                afterSave={async (r, isNew, draft) => {
                  let note = '';
                  try {
                    note = await syncPostToPortfolio(r, draft);
                  } catch (e) {
                    setFbMsg({ kind: 'error', text: (e as Error).message });
                    return;
                  }
                  if (isNew && alsoFacebook) await sendToFacebook(r, undefined, note);
                  else if (note) setFbMsg({ kind: 'ok', text: note });
                }}
                rowActions={(r, reload) => (
                  <>
                  <PortfolioBadge projectId={r.project_id} />
                  {r.facebook_post_id ? (
                    <a
                      href={`https://www.facebook.com/${r.facebook_post_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1877F2]/10 text-[#1877F2] text-xs font-semibold"
                    >
                      <Facebook className="w-3.5 h-3.5" /> On Facebook
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={fbBusy === r.id}
                      onClick={() => sendToFacebook(r, reload)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1877F2]/30 text-[#1877F2] text-xs font-semibold hover:bg-[#1877F2]/10 cursor-pointer disabled:opacity-60"
                    >
                      {fbBusy === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Facebook className="w-3.5 h-3.5" />}
                      Post to Facebook
                    </button>
                  )}
                  </>
                )}
              />
            </div>
          )}

          {tab === 'pricing' && (
            <CollectionEditor
              table="pricing_tiers"
              title="Packages & Prices"
              imageFolder="misc"
              blank={{
                name: '',
                subtitle: '',
                project_price: '',
                retainer_price: '',
                popular: false,
                cta_label: 'Get Started',
                features: [],
                is_key: false,
                service: 'All Services',
                published: true,
              }}
              fields={[
                { key: 'name', label: 'Package name', type: 'text', required: true },
                {
                  key: 'service',
                  label: 'Service',
                  type: 'select',
                  options: PACKAGE_SERVICES,
                  hint: 'The tab it appears on, under "More packages" (it also shows on All Services)',
                },
                { key: 'subtitle', label: 'Short description', type: 'text' },
                { key: 'project_price', label: 'One-time price', type: 'text', hint: 'e.g. MWK 650,000' },
                { key: 'retainer_price', label: 'Monthly price (optional)', type: 'text', hint: 'Leave empty if not offered' },
                { key: 'cta_label', label: 'Button text', type: 'text' },
                { key: 'features', label: 'What is included', type: 'lines' },
                { key: 'popular', label: 'Popular', type: 'bool', hint: 'Highlight this package' },
                { key: 'is_key', label: 'Key package', type: 'bool', hint: 'Show in the top row (keep it to 3). Others appear under "More packages".' },
                { key: 'published', label: 'Visible', type: 'bool', hint: 'Show on the website' },
              ]}
              rowTitle={(r) => r.name}
              rowSubtitle={(r) =>
                [r.is_key ? 'Key package' : `More packages: ${r.service || 'All Services'}`, r.project_price, r.retainer_price && `${r.retainer_price}/month`, !r.published && 'Hidden']
                  .filter(Boolean)
                  .join(' • ')
              }
            />
          )}

          {tab === 'faqs' && (
            <CollectionEditor
              table="faqs"
              title="Frequently Asked Questions"
              imageFolder="misc"
              blank={{ question: '', answer: '', published: true }}
              fields={[
                { key: 'question', label: 'Question', type: 'text', required: true, wide: true },
                { key: 'answer', label: 'Answer', type: 'textarea', required: true },
                { key: 'published', label: 'Visible', type: 'bool', hint: 'Show on the website' },
              ]}
              rowTitle={(r) => r.question}
              rowSubtitle={(r) => r.answer}
            />
          )}

          {tab === 'inquiries' && (
            <InquiriesPanel
              onCount={setNewInquiries}
              onOpenDoc={(id) => {
                setOpenDocId(id);
                setTab('documents');
              }}
              onOpenReview={(id) => {
                setOpenReviewId(id);
                setTab('reviews');
              }}
            />
          )}
          {tab === 'enrolments' && <EnrolmentsPanel onCount={setNewEnrolments} isOwner={isOwner} />}

          {tab === 'people' && isOwner && <PeoplePanel meId={session.user.id} />}

          {tab === 'instructors' && isOwner && <InstructorsPanel onCount={setPendingInstructors} />}

          {tab === 'courses' && (
            <CollectionEditor
              table="courses"
              title="Online Courses (Individual)"
              description="Courses shown on Training → Individual. Visitors can view each course and register. Registrations arrive in Course Registrations."
              imageFolder="misc"
              blank={{
                category: COURSE_CATEGORIES[0],
                title: '',
                summary: '',
                outcomes: [],
                level: 'Beginner',
                duration: '4 weeks',
                format: 'Live online',
                price: 'MWK 200,000',
                featured: false,
                published: true,
              }}
              fields={[
                { key: 'title', label: 'Course name', type: 'text', required: true, wide: true },
                { key: 'category', label: 'Category', type: 'select', options: COURSE_CATEGORIES },
                { key: 'level', label: 'Level', type: 'select', options: COURSE_LEVELS },
                { key: 'duration', label: 'Duration', type: 'text', hint: 'e.g. 4 weeks' },
                { key: 'format', label: 'Format', type: 'text', hint: 'e.g. Live online' },
                { key: 'price', label: 'Price per person', type: 'text', required: true, hint: 'e.g. MWK 200,000 (individual courses: MWK 180,000 to 250,000)' },
                { key: 'summary', label: 'Description', type: 'textarea', required: true },
                { key: 'outcomes', label: "What you'll learn (optional)", type: 'lines', hint: 'One point per line' },
                { key: 'featured', label: 'Recommended', type: 'bool', hint: 'Show under "Recommended" on the Training page' },
                { key: 'published', label: 'Visible', type: 'bool', hint: 'Show on the website and open for registration' },
              ]}
              rowTitle={(r) => r.title}
              rowSubtitle={(r) => [r.category, r.level, r.price, r.featured && 'Recommended', !r.published && 'Hidden'].filter(Boolean).join(' • ')}
            />
          )}

          {tab === 'documents' && <DocumentsPanel openDocId={openDocId} onOpenDoc={setOpenDocId} />}
          {tab === 'reviews' && (
            <ReviewsPanel
              openProjectId={openReviewId}
              onOpenProject={setOpenReviewId}
              onOpenDoc={(id) => {
                setOpenDocId(id);
                setTab('documents');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
};
