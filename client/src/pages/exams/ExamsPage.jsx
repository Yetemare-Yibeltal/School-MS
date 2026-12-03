import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';

const GRADES = ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const STATUSES = ['scheduled', 'ongoing', 'completed', 'cancelled', 'postponed'];
const STATUS_CLASS = {
  scheduled: 'bg-blue-100 text-blue-800',
  ongoing: 'bg-green-100 text-green-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-100 text-red-800',
  postponed: 'bg-amber-100 text-amber-800',
};
const GRADE_CLASS = {
  A: 'bg-green-100 text-green-800',
  B: 'bg-blue-100 text-blue-800',
  C: 'bg-amber-100 text-amber-800',
  D: 'bg-orange-100 text-orange-800',
  F: 'bg-red-100 text-red-800',
};
const nameOf = (v, alt) => (v && typeof v === 'object' ? v.name : alt) || '-';
const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const studentName = (r) =>
  r.studentName || (r.student && typeof r.student === 'object' ? `${r.student.firstName || ''} ${r.student.fatherName || ''}`.trim() : '-');

const ExamsPage = () => {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = ['super_admin', 'admin'].includes(role);

  const page = parseInt(params.get('page') || '1', 10);
  const grade = params.get('grade') || '';
  const status = params.get('status') || '';
  const subject = params.get('subject') || '';
  const search = params.get('search') || '';

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.set('page', '1');
    setParams(next);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['exams', page, grade, status, subject, search],
    queryFn: async () => {
      const q = new URLSearchParams({ page, limit: 20 });
      if (grade) q.set('grade', grade);
      if (status) q.set('status', status);
      if (subject) q.set('subject', subject);
      if (search) q.set('search', search);
      return (await api.get(`/exams?${q}`)).data;
    },
    keepPreviousData: true,
  });
  const { data: dash } = useQuery({
    queryKey: ['exam-dashboard'],
    queryFn: async () => (await api.get('/exams/dashboard')).data.data,
  });
  const { data: subjects = [] } = useQuery({
    queryKey: ['subjects', ''],
    queryFn: async () => (await api.get('/academic/subjects')).data.data.subjects,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['exams'] });
    qc.invalidateQueries({ queryKey: ['exam-dashboard'] });
  };
  const fail = (err) => toast.error(err.response?.data?.message || 'Request failed.');
  const setStatus = useMutation({
    mutationFn: ({ id, status: s }) => api.patch(`/exams/${id}/status`, { status: s }),
    onSuccess: () => {
      toast.success('Status updated.');
      refresh();
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/exams/${id}`),
    onSuccess: () => {
      toast.success('Exam deleted.');
      refresh();
    },
    onError: fail,
  });

  const exams = data?.data?.exams || [];
  const pg = data?.pagination || {};
  const recent = Array.isArray(dash?.recentResults) ? dash.recentResults : [];

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Examinations</h1>
          <p className="page-subtitle">{pg.total ? `${pg.total} exam${pg.total === 1 ? '' : 's'}` : 'Schedule and manage exams'}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/report-cards" className="btn-outline">Report cards</Link>
          <Link to="/exams/new" className="btn-primary">Schedule exam</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Total exams', dash?.totalExams, 'bg-indigo-50 border-indigo-200 text-indigo-700'],
          ['Scheduled', dash?.scheduled, 'bg-blue-50 border-blue-200 text-blue-700'],
          ['Ongoing', dash?.ongoing, 'bg-green-50 border-green-200 text-green-700'],
          ['Completed', dash?.completed, 'bg-slate-50 border-slate-200 text-slate-700'],
        ].map(([label, value, cls]) => (
          <div key={label} className={`p-3 rounded-xl border text-center ${cls}`}>
            <p className="text-2xl font-bold">{value ?? 0}</p>
            <p className="text-xs font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <input type="search" className="form-input flex-1 min-w-[200px]" placeholder="Search exam title..." value={search} onChange={(e) => setParam('search', e.target.value)} />
        <select className="form-select w-36" value={grade} onChange={(e) => setParam('grade', e.target.value)}>
          <option value="">All grades</option>
          {GRADES.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select className="form-select w-44" value={subject} onChange={(e) => setParam('subject', e.target.value)}>
          <option value="">All subjects</option>
          {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
        </select>
        <select className="form-select w-36" value={status} onChange={(e) => setParam('status', e.target.value)}>
          <option value="">All status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        {(search || grade || status || subject) && (
          <button type="button" className="btn-ghost" onClick={() => setParams({ page: '1' })}>Clear</button>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="table-container rounded-none border-0">
          <table className="table">
            <thead>
              <tr><th>Exam</th><th>Subject</th><th>Grade</th><th>Type</th><th>Date</th><th>Marks</th><th>Status</th><th className="text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && <tr><td colSpan={8} className="py-10 text-center text-slate-400">Loading...</td></tr>}
              {!isLoading && exams.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <p className="text-slate-500 font-medium">No exams found</p>
                    <Link to="/exams/new" className="btn-primary mt-4 inline-flex">Schedule first exam</Link>
                  </td>
                </tr>
              )}
              {exams.map((e) => (
                <tr key={e._id} className="hover:bg-slate-50">
                  <td>
                    <p className="text-sm font-medium text-slate-900">{e.title}</p>
                    {e.startTime && <p className="text-xs text-slate-400">{e.startTime} - {e.endTime}</p>}
                  </td>
                  <td><span className="badge badge-primary">{nameOf(e.subject, e.subjectName)}</span></td>
                  <td className="text-sm">{e.grade}</td>
                  <td><span className="badge badge-gray">{nameOf(e.examType, e.examTypeName)}</span></td>
                  <td className="text-sm">{fmt(e.startDate)}</td>
                  <td className="text-sm">{e.totalMarks} <span className="text-xs text-slate-400">(pass {e.passingMarks})</span></td>
                  <td><span className={`badge capitalize ${STATUS_CLASS[e.status] || 'badge-gray'}`}>{e.status}</span></td>
                  <td className="text-right whitespace-nowrap space-x-2">
                    <Link to={`/exams/${e._id}`} className="btn-outline btn-sm">View</Link>
                    {!['completed', 'cancelled'].includes(e.status) && (
                      <Link to={`/exams/${e._id}/results`} className="btn-outline btn-sm">Results</Link>
                    )}
                    {e.status === 'scheduled' && (
                      <button type="button" className="btn-success btn-sm" onClick={() => setStatus.mutate({ id: e._id, status: 'ongoing' })}>Start</button>
                    )}
                    {isAdmin && e.status !== 'completed' && (
                      <button type="button" className="btn-danger btn-sm" onClick={() => window.confirm(`Delete "${e.title}"?`) && remove.mutate(e._id)}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pg.totalPages > 1 && (
          <div className="px-5 py-4 border-t flex items-center justify-between">
            <p className="text-sm text-slate-500">Page {page} of {pg.totalPages} ({pg.total} exams)</p>
            <div className="flex gap-2">
              <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Prev</button>
              <button type="button" className="btn-outline btn-sm" disabled={page >= pg.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</button>
            </div>
          </div>
        )}
      </div>

      {recent.length > 0 && (
        <div className="card">
          <div className="card-header"><h3 className="text-sm font-semibold">Recently published results</h3></div>
          <div className="divide-y divide-slate-100">
            {recent.slice(0, 8).map((r, i) => (
              <div key={r._id || i} className="flex items-center gap-3 px-5 py-3">
                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center justify-center">{studentName(r)[0]}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{studentName(r)}</p>
                  <p className="text-xs text-slate-400">{r.exam?.title || ''}</p>
                </div>
                <b className="text-sm text-slate-700">{r.marksObtained}</b>
                {r.gradeLetter && <span className={`badge font-bold ${GRADE_CLASS[r.gradeLetter] || 'badge-gray'}`}>{r.gradeLetter}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamsPage;