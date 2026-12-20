import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Search,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SiteSettings, whatsappLink } from '../lib/content';
import { certificateUrl, siteLink, studentUrl } from '../lib/courses';
import { loadSettings } from './docs';
import { btnDanger, btnGhost, btnPrimary, inputCls, Notice } from './ui';

// =====================================================================
// Course registrations: new → paid (training link) → certificate
// =====================================================================

export interface Enrollment {
  id: string;
  course_id: string | null;
  course_title: string;
  course_price: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  occupation: string;
  experience: string;
  goals: string;
  agreement: string;
  status: 'registered' | 'paid' | 'completed' | 'cancelled';
  paid_at: string | null;
  training_link: string;
  session_info: string;
  certificate_no: string | null;
  certificate_issued_at: string | null;
  access_token: string;
  created_at: string;
  user_id?: string | null;
  final_grade?: string;
  final_comment?: string;
  instructor_completed?: boolean;
}

type Filter = 'all' | 'ready' | Enrollment['status'];

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'registered', label: 'New (not paid)' },
  { id: 'paid', label: 'Paid' },
  { id: 'ready', label: 'Ready for certificate' },
  { id: 'completed', label: 'Certified' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

const BADGE: Record<Enrollment['status'], string> = {
  registered: 'bg-amber-100 text-amber-700',
  paid: 'bg-sky-100 text-[#1E88E5]',
  completed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-500',
};
const LABEL: Record<Enrollment['status'], string> = {
  registered: 'New, not paid',
  paid: 'Paid',
  completed: 'Certificate issued',
  cancelled: 'Cancelled',
};

const date = (d: string | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** local Malawi numbers (0999 123 456) → international (265999123456) for WhatsApp */
const waNumber = (phone: string) => {
  const d = phone.replace(/[^\d]/g, '');
  if (d.startsWith('00')) return d.slice(2);
  if (d.length === 10 && d.startsWith('0')) return `265${d.slice(1)}`;
  if (d.length === 9 && /^[89]/.test(d)) return `265${d}`;
  return d;
};

const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;

/** the message we send the student, depending on where they are */
function messageFor(e: Enrollment, s: SiteSettings | null) {
  const brand = s?.brandName || 'estemsol';
  const page = siteLink(studentUrl(e.access_token));
  const hi = `Hello ${firstName(e.full_name)},`;
  if (e.status === 'completed' && e.certificate_no) {
    return `${hi}\n\nCongratulations on completing "${e.course_title}"! Your certificate (${e.certificate_no}) is ready:\n${siteLink(
      certificateUrl(e.certificate_no)
    )}\n\nThank you for learning with ${brand}.`;
  }
  if (e.status === 'paid' || e.status === 'completed') {
    return [
      `${hi}\n\nYour payment for "${e.course_title}" is confirmed. Welcome to the course!`,
      e.training_link ? `Join the training here:\n${e.training_link}` : 'We will share the training link before the first session.',
      e.session_info ? `Schedule: ${e.session_info}` : '',
      `Your student page (training link and certificate):\n${page}`,
      `${brand}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  return [
    `${hi}\n\nThank you for registering for "${e.course_title}" with ${brand}. The course fee is ${e.course_price}.`,
    s?.paymentDetails ? `How to pay:\n${s.paymentDetails}\nPlease use your full name as the reference.` : 'Reply here and we will send you the payment details.',
    `Once payment is confirmed, your training link will appear on your student page:\n${page}`,
  ].join('\n\n');
}

// ---------------------------------------------------------------------
// One registration
// ---------------------------------------------------------------------
const Row: React.FC<{
  e: Enrollment;
  settings: SiteSettings | null;
  open: boolean;
  onToggle: () => void;
  onChanged: (next: Partial<Enrollment> & { id: string }) => void;
  onDeleted: (id: string) => void;
  isOwner: boolean;
}> = ({ e, settings, open, onToggle, onChanged, onDeleted, isOwner }) => {
  const [link, setLink] = useState(e.training_link || '');
  const [info, setInfo] = useState(e.session_info || '');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLink(e.training_link || '');
    setInfo(e.session_info || '');
  }, [e.training_link, e.session_info]);

  const update = async (patch: Partial<Enrollment>, what: string) => {
    setBusy(what);
    setErr('');
    const { error } = await supabase!.from('enrollments').update(patch).eq('id', e.id);
    setBusy('');
    if (error) setErr(error.message);
    else onChanged({ id: e.id, ...patch });
  };

  const issue = async () => {
    if (e.status === 'registered' && !window.confirm(`${e.full_name} is not marked as paid yet. Issue the certificate anyway?`)) return;
    setBusy('cert');
    setErr('');
    const { data, error } = await supabase!.rpc('issue_certificate', { p_enrollment: e.id });
    setBusy('');
    if (error) setErr(error.message);
    else
      onChanged({
        id: e.id,
        certificate_no: data as string,
        certificate_issued_at: new Date().toISOString(),
        status: 'completed',
        paid_at: e.paid_at || new Date().toISOString(),
      });
  };

  const remove = async () => {
    if (!window.confirm(`Delete the registration of ${e.full_name}? This can't be undone.`)) return;
    setBusy('delete');
    const { error } = await supabase!.from('enrollments').delete().eq('id', e.id);
    setBusy('');
    if (error) setErr(error.message);
    else onDeleted(e.id);
  };

  const msg = messageFor(e, settings);
  const wa = whatsappLink(waNumber(e.phone), msg);
  const mail = `mailto:${e.email}?subject=${encodeURIComponent(`${e.course_title} | ${settings?.brandName || 'estemsol'}`)}&body=${encodeURIComponent(msg)}`;
  const page = siteLink(studentUrl(e.access_token));
  const linkChanged = link !== (e.training_link || '') || info !== (e.session_info || '');
  const paid = e.status === 'paid' || e.status === 'completed';

  return (
    <li className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <button type="button" onClick={onToggle} className="w-full text-left px-4 sm:px-5 py-4 flex items-center gap-3 hover:bg-slate-50/70 cursor-pointer">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#0B1220] truncate">{e.full_name}</p>
          <p className="text-xs text-slate-500 truncate">
            {e.course_title} • {date(e.created_at)}
          </p>
        </div>
        {e.user_id && (
          <span title="Has a student account" className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
            Account
          </span>
        )}
        {e.instructor_completed && !e.certificate_no && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap bg-violet-100 text-violet-700">Ready for certificate</span>
        )}
        {paid && e.training_link && (
          <span title="Training link attached" className="hidden sm:inline-flex text-[#1E88E5]">
            <Link2 className="w-4 h-4" />
          </span>
        )}
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${BADGE[e.status]}`}>{LABEL[e.status]}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-slate-100 space-y-5">
          {/* details */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm pt-3">
            {[
              ['Email', e.email],
              ['Phone / WhatsApp', e.phone],
              ['Location', e.location],
              ['Occupation', e.occupation],
              ['Experience', e.experience],
              ['Course fee', e.course_price],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] text-slate-400">{k}</dt>
                  <dd className="text-slate-700 break-words">{v}</dd>
                </div>
              ))}
            {e.goals && (
              <div className="sm:col-span-2">
                <dt className="text-[11px] text-slate-400">Goals</dt>
                <dd className="text-slate-700 whitespace-pre-line">{e.goals}</dd>
              </div>
            )}
          </dl>

          {/* 1. payment */}
          <section className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">1. Payment</p>
            {e.status === 'cancelled' ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-500">This registration is cancelled.</span>
                <button type="button" className={btnGhost} disabled={!!busy} onClick={() => update({ status: 'registered' }, 'restore')}>
                  <Undo2 className="w-4 h-4" /> Restore
                </button>
              </div>
            ) : paid ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 font-medium">
                  <Check className="w-4 h-4" /> Paid{e.paid_at ? ` on ${date(e.paid_at)}` : ''}
                </span>
                {e.status === 'paid' && (
                  <button type="button" className={btnGhost} disabled={!!busy} onClick={() => update({ status: 'registered', paid_at: null }, 'unpay')}>
                    <Undo2 className="w-4 h-4" /> Not paid
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-600">Waiting for {e.course_price}.</span>
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={!!busy}
                  onClick={() => update({ status: 'paid', paid_at: new Date().toISOString() }, 'pay')}
                >
                  {busy === 'pay' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Banknote className="w-4 h-4" />} Mark as paid
                </button>
              </div>
            )}
          </section>

          {/* 2. training link */}
          <section className="rounded-xl bg-slate-50 p-4 space-y-2.5">
            <p className="text-xs font-bold text-slate-700">2. Online training link</p>
            <p className="text-[11px] text-slate-500">
              The student only sees this on their page once they are marked as paid.
            </p>
            <input className={inputCls} placeholder="https://meet.google.com/... or https://zoom.us/j/..." value={link} onChange={(x) => setLink(x.target.value)} />
            <input className={inputCls} placeholder="Schedule, e.g. Tuesdays and Thursdays, 18:00 to 20:00 CAT, from 12 January" value={info} onChange={(x) => setInfo(x.target.value)} />
            <button
              type="button"
              className={btnGhost}
              disabled={!!busy || !linkChanged}
              onClick={() => update({ training_link: link.trim(), session_info: info.trim() }, 'link')}
            >
              {busy === 'link' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />} Save link
            </button>
          </section>

          {/* 3. certificate */}
          <section className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">3. Certificate</p>
            {(e.final_grade || e.instructor_completed) && (
              <p className="mt-1 text-sm text-slate-600">
                Instructor: {e.instructor_completed ? 'completed the course' : 'not completed yet'}
                {e.final_grade ? `, final grade ${e.final_grade}` : ''}
                {e.final_comment ? ` (“${e.final_comment}”)` : ''}
              </p>
            )}
            {e.certificate_no ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm text-emerald-700 font-medium">
                  {e.certificate_no}, issued {date(e.certificate_issued_at)}
                </span>
                <a href={certificateUrl(e.certificate_no)} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                  <ExternalLink className="w-4 h-4" /> Open certificate
                </a>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-600">
                  {isOwner ? 'Issue when the student completes the course.' : 'Certificates are issued by the owner.'}
                </span>
                {isOwner && (
                  <button type="button" className={btnGhost} disabled={!!busy || e.status === 'cancelled'} onClick={issue}>
                    {busy === 'cert' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />} Issue certificate
                  </button>
                )}
              </div>
            )}
          </section>

          {/* send */}
          <section className="space-y-2">
            <p className="text-xs font-bold text-slate-700">Send to the student</p>
            <p className="text-[11px] text-slate-500">
              {e.status === 'completed'
                ? 'Sends the certificate link.'
                : paid
                  ? 'Sends the payment confirmation, training link and student page.'
                  : 'Sends the payment details and their student page.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                  <MessageCircle className="w-4 h-4 text-emerald-600" /> WhatsApp
                </a>
              )}
              <a href={mail} className={btnGhost}>
                <Mail className="w-4 h-4" /> Email
              </a>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  navigator.clipboard?.writeText(page).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                }
              >
                <Copy className="w-4 h-4" /> {copied ? 'Copied' : 'Copy student page link'}
              </button>
              <a href={studentUrl(e.access_token)} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                <ExternalLink className="w-4 h-4" /> Student page
              </a>
            </div>
          </section>

          {err && <Notice kind="error">{err}</Notice>}

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            {e.status !== 'cancelled' && !e.certificate_no && (
              <button type="button" className={btnGhost} disabled={!!busy} onClick={() => update({ status: 'cancelled' }, 'cancel')}>
                Cancel registration
              </button>
            )}
            {isOwner && (
              <button type="button" className={btnDanger} disabled={!!busy} onClick={remove}>
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
};

// ---------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------
export const EnrolmentsPanel: React.FC<{ onCount?: (n: number) => void; isOwner?: boolean }> = ({ onCount, isOwner = false }) => {
  const [rows, setRows] = useState<Enrollment[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('registered');
  const [course, setCourse] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  // class link (applies to every paid student of the chosen course)
  const [classLink, setClassLink] = useState('');
  const [classInfo, setClassInfo] = useState('');
  const [classBusy, setClassBusy] = useState(false);
  const [classMsg, setClassMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data, error: err }, s] = await Promise.all([
      supabase!.from('enrollments').select('*').order('created_at', { ascending: false }),
      loadSettings().catch(() => null),
    ]);
    setSettings(s);
    if (err) {
      setError(
        /relation|does not exist|schema cache/i.test(err.message)
          ? 'The training tables are not set up yet. Run supabase/training-academy.sql in Supabase → SQL Editor, then reload.'
          : err.message
      );
      setRows([]);
    } else {
      setError('');
      setRows((data as Enrollment[]) || []);
      // start on "All" when there is nothing new
      const list = (data || []) as Enrollment[];
      if (list.some((r) => r.instructor_completed && !r.certificate_no)) setFilter('ready');
      else if (!list.some((r) => r.status === 'registered')) setFilter('all');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    onCount?.(rows.filter((r) => r.status === 'registered' || (r.instructor_completed && !r.certificate_no)).length);
  }, [rows, onCount]);

  const courses = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => m.set(r.course_id || r.course_title, r.course_title));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const inCourse = useCallback((r: Enrollment) => !course || (r.course_id || r.course_title) === course, [course]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, ready: 0, registered: 0, paid: 0, completed: 0, cancelled: 0 };
    rows.filter(inCourse).forEach((r) => {
      c.all++;
      c[r.status]++;
      if (r.instructor_completed && !r.certificate_no) c.ready++;
    });
    return c;
  }, [rows, inCourse]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        // the open registration stays in view while you work on it, even if it no longer matches the filter
        r.id === openId ||
        (inCourse(r) &&
        (filter === 'all' || (filter === 'ready' ? Boolean(r.instructor_completed && !r.certificate_no) : r.status === filter)) &&
        (!term || `${r.full_name} ${r.email} ${r.phone} ${r.course_title}`.toLowerCase().includes(term)))
    );
  }, [rows, filter, q, inCourse, openId]);

  // prefill the class link from the students already in that course
  useEffect(() => {
    const withLink = rows.find((r) => inCourse(r) && r.training_link);
    setClassLink(course ? withLink?.training_link || '' : '');
    setClassInfo(course ? withLink?.session_info || '' : '');
    setClassMsg(null);
  }, [course]); // eslint-disable-line react-hooks/exhaustive-deps

  const paidInCourse = rows.filter((r) => inCourse(r) && (r.status === 'paid' || r.status === 'completed'));

  const applyClassLink = async () => {
    if (!course || !paidInCourse.length) return;
    setClassBusy(true);
    setClassMsg(null);
    const ids = paidInCourse.map((r) => r.id);
    const patch = { training_link: classLink.trim(), session_info: classInfo.trim() };
    const { error: err } = await supabase!.from('enrollments').update(patch).in('id', ids);
    setClassBusy(false);
    if (err) setClassMsg({ kind: 'error', text: err.message });
    else {
      setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r)));
      setClassMsg({
        kind: 'ok',
        text: `Saved for ${ids.length} paid student${ids.length === 1 ? '' : 's'}. They can see it on their student pages now. Students who pay later: open them and press Save link, or apply this again.`,
      });
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E88E5]" />
      </div>
    );
  }

  if (error) return <Notice kind="error">{error}</Notice>;

  return (
    <div className="space-y-5">
      <Notice kind="info">
        People who register for an online course appear here. Mark them as paid, attach the online training link, then issue
        a certificate when they finish. Each student has a private page where their link and certificate appear.
      </Notice>

      {/* filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <select className={`${inputCls} lg:max-w-sm`} value={course} onChange={(x) => setCourse(x.target.value)} aria-label="Course">
          <option value="">All courses</option>
          {courses.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Search name, email or phone" value={q} onChange={(x) => setQ(x.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              filter === f.id ? 'bg-[#0B1220] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-[#1E88E5]'
            }`}
          >
            {f.label} <span className="opacity-60">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {/* class link */}
      {course && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <Users className="w-5 h-5 text-[#1E88E5] mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-sm text-[#0B1220]">Class link for this course</p>
              <p className="text-xs text-slate-500">
                One link for everyone who has paid ({paidInCourse.length} student{paidInCourse.length === 1 ? '' : 's'}).
              </p>
            </div>
          </div>
          <input className={inputCls} placeholder="https://meet.google.com/... or Zoom link" value={classLink} onChange={(x) => setClassLink(x.target.value)} />
          <input className={inputCls} placeholder="Schedule, e.g. Saturdays 09:00 to 12:00 CAT, from 10 January" value={classInfo} onChange={(x) => setClassInfo(x.target.value)} />
          <button type="button" className={btnPrimary} disabled={classBusy || !paidInCourse.length} onClick={applyClassLink}>
            {classBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />} Apply to all paid students
          </button>
          {classMsg && <Notice kind={classMsg.kind}>{classMsg.text}</Notice>}
        </div>
      )}

      {/* list */}
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          {rows.length === 0
            ? 'No registrations yet. When someone registers for a course on the Training page, they appear here.'
            : 'No registrations match this filter.'}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((e) => (
            <Row
              key={e.id}
              e={e}
              settings={settings}
              open={openId === e.id}
              onToggle={() => setOpenId(openId === e.id ? null : e.id)}
              onChanged={(next) => setRows((rs) => rs.map((r) => (r.id === next.id ? { ...r, ...next } : r)))}
              onDeleted={(id) => setRows((rs) => rs.filter((r) => r.id !== id))}
              isOwner={isOwner}
            />
          ))}
        </ul>
      )}
    </div>
  );
};
