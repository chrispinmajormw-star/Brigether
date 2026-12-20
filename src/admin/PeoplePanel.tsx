import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, History, Loader2, Search, ShieldCheck, ShieldOff, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { btnDanger, btnGhost, btnPrimary, inputCls, Notice } from './ui';

// =====================================================================
// People (owner only): everyone with an account, when they last signed
// in, their sign-in history, and deactivate / delete / admin rights.
// =====================================================================

type Role = 'owner' | 'admin' | 'instructor' | 'student';

interface Person {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  role: Role;
  instructor_status: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  active: boolean;
  courses: number;
  teaching: number;
}

interface LoginEntry {
  at: string;
  ip: string;
  action: string;
}

type Filter = 'all' | Role | 'inactive';

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Secondary admin', instructor: 'Instructor', student: 'Student' };
const ROLE_STYLE: Record<Role, string> = {
  owner: 'bg-[#0B1220] text-white',
  admin: 'bg-violet-100 text-violet-700',
  instructor: 'bg-sky-100 text-[#1E88E5]',
  student: 'bg-slate-100 text-slate-600',
};

const exact = (d: string) =>
  new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** "5 minutes ago", "3 days ago" */
const ago = (d: string | null) => {
  if (!d) return 'Never';
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  const units: [number, string][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
    [Infinity, 'year'],
  ];
  let v = s;
  for (const [size, name] of units) {
    if (v < size) {
      const n = Math.floor(v);
      return name === 'second' ? 'Just now' : `${n} ${name}${n === 1 ? '' : 's'} ago`;
    }
    v /= size;
  }
  return exact(d);
};

const History_: React.FC<{ id: string }> = ({ id }) => {
  const [rows, setRows] = useState<LoginEntry[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase!.rpc('owner_login_history', { p_user: id, p_limit: 30 }).then(({ data, error: err }) => {
      if (err) setError(err.message);
      setRows((data as LoginEntry[]) || []);
    });
  }, [id]);
  if (!rows) return <Loader2 className="w-4 h-4 animate-spin text-[#1E88E5]" />;
  if (error) return <p className="text-xs text-rose-600">{error}</p>;
  if (!rows.length) return <p className="text-xs text-slate-500">No sign-ins recorded yet.</p>;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {rows.map((r, i) => (
        <li key={i} className="py-1.5 flex flex-wrap justify-between gap-2">
          <span className="text-slate-700">
            {r.action === 'login' ? 'Signed in' : r.action === 'logout' ? 'Signed out' : r.action === 'user_signedup' ? 'Created account' : r.action}
          </span>
          <span className="text-slate-500">
            {exact(r.at)}
            {r.ip ? ` • ${r.ip}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
};

export const PeoplePanel: React.FC<{ meId: string }> = ({ meId }) => {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [adminEmail, setAdminEmail] = useState('');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase!.rpc('owner_people');
    if (err) {
      setError(
        /function|does not exist|schema cache/i.test(err.message)
          ? 'People is not set up yet. Run supabase/admin-roles.sql in Supabase → SQL Editor, then reload.'
          : err.message
      );
    } else {
      setError('');
      setPeople((data as Person[]) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (key: string, fn: string, args: Record<string, unknown>, done?: string) => {
    setBusy(key);
    setMsg('');
    setError('');
    const { data, error: err } = await supabase!.rpc(fn, args);
    setBusy('');
    if (err) return setError(err.message);
    setMsg(typeof data === 'string' && data ? data : done || 'Done.');
    load();
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: people.length, owner: 0, admin: 0, instructor: 0, student: 0, inactive: 0 };
    people.forEach((p) => {
      c[p.role]++;
      if (!p.active) c.inactive++;
    });
    return c;
  }, [people]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return people.filter(
      (p) =>
        (filter === 'all' || (filter === 'inactive' ? !p.active : filter === 'admin' ? p.role === 'admin' || p.role === 'owner' : p.role === filter)) &&
        (!t || `${p.full_name} ${p.email} ${p.phone}`.toLowerCase().includes(t))
    );
  }, [people, filter, q]);

  const activeToday = people.filter((p) => p.last_sign_in_at && Date.now() - new Date(p.last_sign_in_at).getTime() < 86400000).length;

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E88E5]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Notice kind="info">
        Only you, the owner, can see this page. <b>Deactivate</b> signs a person out and blocks sign-in until you reactivate
        them. <b>Delete</b> removes the account for good; their course registrations, payments and certificates stay on
        record.
      </Notice>

      {error && <Notice kind="error">{error}</Notice>}
      {msg && <Notice kind="ok">{msg}</Notice>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['People', counts.all],
          ['Signed in today', activeToday],
          ['Instructors', counts.instructor],
          ['Deactivated', counts.inactive],
        ].map(([label, n]) => (
          <div key={label} className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-2xl font-extrabold text-[#0B1220]">{n}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      {/* add a secondary admin */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (adminEmail.trim()) act('add-admin', 'owner_set_admin', { p_email: adminEmail.trim(), p_admin: true }).then(() => setAdminEmail(''));
        }}
        className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-violet-600 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-sm text-[#0B1220]">Add a secondary admin</p>
            <p className="text-xs text-slate-500">
              They can manage content, inquiries, quotes, reviews, courses and registrations. They can't see People, Settings
              or Instructors, issue certificates or delete registrations. The account must exist first (create it in Supabase
              → Authentication → Users, or they sign up on the website).
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input type="email" required className={inputCls} placeholder="their.email@example.com" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
          <button type="submit" className={btnPrimary} disabled={busy === 'add-admin'}>
            {busy === 'add-admin' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} Make secondary admin
          </button>
        </div>
      </form>

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'Everyone'],
              ['admin', 'Admins'],
              ['instructor', 'Instructors'],
              ['student', 'Students'],
              ['inactive', 'Deactivated'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                filter === id ? 'bg-[#0B1220] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-[#1E88E5]'
              }`}
            >
              {label} <span className="opacity-60">{id === 'admin' ? counts.admin + counts.owner : counts[id]}</span>
            </button>
          ))}
        </div>
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No one matches.</div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((p) => {
            const me = p.id === meId;
            const isOpen = open === p.id;
            const b = busy.startsWith(p.id);
            return (
              <li key={p.id} className={`bg-white border rounded-2xl overflow-hidden ${p.active ? 'border-slate-200' : 'border-rose-200'}`}>
                <button type="button" onClick={() => setOpen(isOpen ? null : p.id)} className="w-full text-left px-4 sm:px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 hover:bg-slate-50/70 cursor-pointer">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold text-[#0B1220] truncate">
                      {p.full_name || p.email}
                      {me && <span className="ml-1.5 text-xs font-medium text-slate-400">(you)</span>}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {p.email}
                      {p.phone ? ` • ${p.phone}` : ''}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 whitespace-nowrap" title={p.last_sign_in_at ? exact(p.last_sign_in_at) : ''}>
                    Last login: <b className="text-slate-700 font-semibold">{ago(p.last_sign_in_at)}</b>
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${ROLE_STYLE[p.role]}`}>
                    {ROLE_LABEL[p.role]}
                    {p.role === 'instructor' && p.instructor_status && p.instructor_status !== 'approved' ? ` (${p.instructor_status})` : ''}
                  </span>
                  {!p.active && <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-600">Deactivated</span>}
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-slate-100 space-y-4">
                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 text-sm">
                      <div>
                        <dt className="text-[11px] text-slate-400">Joined</dt>
                        <dd className="text-slate-700">{exact(p.created_at)}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">Last login</dt>
                        <dd className="text-slate-700">{p.last_sign_in_at ? exact(p.last_sign_in_at) : 'Never'}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">Courses registered</dt>
                        <dd className="text-slate-700">{p.courses}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">Courses teaching</dt>
                        <dd className="text-slate-700">{p.teaching}</dd>
                      </div>
                    </dl>

                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                        <History className="w-3.5 h-3.5" /> Sign-in history
                      </p>
                      <History_ id={p.id} />
                    </div>

                    {p.role !== 'owner' && !me && (
                      <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                        {p.active ? (
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={b}
                            onClick={() =>
                              window.confirm(`Deactivate ${p.full_name || p.email}? They are signed out and can't sign in until you reactivate them.`) &&
                              act(`${p.id}-off`, 'owner_set_active', { p_user: p.id, p_active: false }, 'Account deactivated.')
                            }
                          >
                            <UserX className="w-4 h-4" /> Deactivate
                          </button>
                        ) : (
                          <button type="button" className={btnPrimary} disabled={b} onClick={() => act(`${p.id}-on`, 'owner_set_active', { p_user: p.id, p_active: true }, 'Account reactivated.')}>
                            <UserCheck className="w-4 h-4" /> Reactivate
                          </button>
                        )}
                        {p.role === 'admin' ? (
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={b}
                            onClick={() => window.confirm(`Remove admin rights from ${p.email}?`) && act(`${p.id}-adm`, 'owner_set_admin', { p_email: p.email, p_admin: false })}
                          >
                            <ShieldOff className="w-4 h-4" /> Remove admin rights
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={b}
                            onClick={() => window.confirm(`Make ${p.email} a secondary admin?`) && act(`${p.id}-adm`, 'owner_set_admin', { p_email: p.email, p_admin: true })}
                          >
                            <ShieldCheck className="w-4 h-4" /> Make secondary admin
                          </button>
                        )}
                        <button
                          type="button"
                          className={btnDanger}
                          disabled={b}
                          onClick={() => {
                            const typed = window.prompt(`Delete the account of ${p.full_name || p.email} for good?\nType their email to confirm:`);
                            if (typed && typed.trim().toLowerCase() === p.email.toLowerCase()) act(`${p.id}-del`, 'owner_delete_user', { p_user: p.id }, 'Account deleted.');
                            else if (typed !== null) setError('The email did not match, so nothing was deleted.');
                          }}
                        >
                          {busy === `${p.id}-del` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
