import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';

const LETTERS = ['A', 'B', 'C', 'D', 'F'];
const BAR = { A: 'bg-green-500', B: 'bg-blue-500', C: 'bg-amber-500', D: 'bg-orange-500', F: 'bg-red-500' };
const BADGE = {
  A: 'bg-green-100 text-green-800',
  B: 'bg-blue-100 text-blue-800',
  C: 'bg-amber-100 text-amber-800',
  D: 'bg-orange-100 text-orange-800',
  F: 'bg-red-100 text-red-800',
};
const STATUS_CLASS = {
  scheduled: 'bg-blue-100 text-blue-800',
  ongoing: 'bg-green-100 text-green-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-100 text-red-800',
  postponed: 'bg-amber-100 text-amber-800',
};
const nameOf = (v, alt) => (v && typeof v === 'object' ? v.name : alt) || '-';
const studentName = (r) =>
  r.studentName || (r.student && typeof r.student === 'object' ? `${r.student.firstName || ''} ${r.student.fatherName || ''}`.trim() : '-');
const studentId = (r) => r.studentId || (r.student && typeof r.student === 'object' ? r.student.studentId : '') || '';
const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const fmt = (d, o) => (d ? new Date(d).toLocaleDateString('en-GB', o) : '-');

const Info = ({ label, value }) => (
  <div>
    <p className="text-xs text-slate-400 uppercase tracking-wide">{label}</p>
    <p className="text-sm font-medium text-slate-800 mt-0.5">{value || '-'}</p>
  </div>
);

const ExamDetailPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = ['super_admin', 'admin', 'teacher'].includes(role);

  const { data, isLoading } = useQuery({
    queryKey: ['exam', id],
    queryFn: async () => (await api.get(`/exams/${id}`)).data.data,
  });
  const { data: res, isLoading: resLoading } = useQuery({
    queryKey: ['exam-results', id],
    queryFn: async () => (await api.get(`/exams/${id}/results?limit=200`)).data.data,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['exam', id] });
    qc.invalidateQueries({ queryKey: ['exam-results', id] });
  };
  const fail = (err) => toast.error(err.response?.data?.message || 'Request failed.');
  const publish = useMutation({
    mutationFn: () => api.post(`/exams/${id}/publish`),
    onSuccess: (r) => {
      toast.success(r.data.message);
      refresh();
    },
    onError: fail,
  });
  const setStatus = useMutation({
    mutationFn: (status) => api.patch(`/exams/${id}/status`, { status }),
    onSuccess: (_, status) => {
      toast.success(`Exam marked ${status}.`);
      refresh();
    },
    onError: fail,
  });

  if (isLoading) return <div className="card p-10 text-center text-slate-400">Loading...</div>;
  const exam = data?.exam;
  if (!exam) {
    return (
      <div className="card p-12 text-center">
        <p className="text-slate-500">Exam not found.</p>
        <Link to="/exams" className="btn-primary mt-4 inline-flex">Back to exams</Link>
      </div>
    );
  }

  const results = res?.results || [];
  const stats = res?.stats || data?.resultStats || {};
  const sat = results.filter((r) => !r.isAbsent);
  const distribution = LETTERS.map((letter) => ({ letter, count: results.filter((r) => r.gradeLetter === letter).length }));
  const maxCount = Math.max(1, ...distribution.map((d) => d.count));
  const hasDraft = results.some((r) => r.status === 'draft');
  const tiles = Object.entries(stats).filter(([, v]) => v !== null && typeof v !== 'object');

  return (
    <div className="space-y-5">
      <div className="text-sm text-slate-500">
        <Link to="/exams" className="hover:text-slate-700">Exams</Link> / <b className="text-slate-900">{exam.title}</b>
      </div>

      <div className="card p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900">{exam.title}</h1>
              <span className={`badge capitalize ${STATUS_CLASS[exam.status] || 'badge-gray'}`}>{exam.status}</span>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              <span className="badge badge-primary">{nameOf(exam.subject, exam.subjectName)}</span>
              <span className="badge badge-gray">{exam.grade}</span>
              {exam.section && <span className="badge badge-gray">Section {nameOf(exam.section, exam.sectionName)}</span>}
              <span className="badge badge-info">{nameOf(exam.examType, exam.examTypeName)}</span>
            </div>
          </div>
          {canManage && (
            <div className="flex gap-2 flex-wrap">
              {exam.status === 'scheduled' && <button type="button" className="btn-success" onClick={() => setStatus.mutate('ongoing')}>Start exam</button>}
              {exam.status === 'ongoing' && <button type="button" className="btn-outline" onClick={() => setStatus.mutate('completed')}>Mark complete</button>}
              <Link to={`/exams/${id}/results`} className="btn-primary">Enter results</Link>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-5 pt-5 border-t border-slate-100">
          <Info label="Date" value={fmt(exam.startDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
          <Info label="Time" value={exam.startTime ? `${exam.startTime} - ${exam.endTime}` : 'All day'} />
          <Info label="Duration" value={exam.duration ? `${exam.duration} minutes` : null} />
          <Info label="Total marks" value={String(exam.totalMarks)} />
          <Info label="Passing marks" value={String(exam.passingMarks)} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
          <Info label="Academic year" value={nameOf(exam.academicYear, exam.academicYearName)} />
          <Info label="Term" value={nameOf(exam.term, exam.termName)} />
          <Info label="Room" value={nameOf(exam.room, '')} />
          <Info label="Invigilator" value={exam.invigilator && typeof exam.invigilator === 'object' ? `${exam.invigilator.firstName || ''} ${exam.invigilator.fatherName || ''}` : exam.invigilatorName} />
        </div>
        {exam.instructions && (
          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs font-semibold text-blue-700 mb-1">Instructions</p>
            <p className="text-sm text-blue-800 whitespace-pre-wrap">{exam.instructions}</p>
          </div>
        )}
      </div>

      {tiles.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {tiles.map(([k, v]) => (
            <div key={k} className="card p-3 text-center">
              <p className="text-xl font-bold text-slate-900">{typeof v === 'number' ? Math.round(v * 10) / 10 : String(v)}</p>
              <p className="text-xs text-slate-500 mt-0.5">{pretty(k)}</p>
            </div>
          ))}
        </div>
      )}

      {sat.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Grade distribution</h3>
          <div className="flex items-end gap-3 h-40">
            {distribution.map(({ letter, count }) => {
              const pct = sat.length ? Math.round((count / sat.length) * 100) : 0;
              return (
                <div key={letter} className="flex-1 flex flex-col items-center justify-end h-full">
                  <span className="text-xs text-slate-500 mb-1">{count} ({pct}%)</span>
                  <div className="w-full bg-slate-100 rounded-t-lg flex items-end" style={{ height: '100px' }}>
                    <div className={`w-full rounded-t-lg ${BAR[letter]}`} style={{ height: `${(count / maxCount) * 100}%` }} />
                  </div>
                  <span className={`badge font-bold mt-2 ${BADGE[letter]}`}>{letter}</span>
                </div>
              );
            })}
          </div>
          <div className="flex gap-6 mt-4 pt-4 border-t border-slate-100 text-sm text-slate-600">
            <span>Sat exam: <b className="text-slate-900">{sat.length}</b></span>
            <span>Passed: <b className="text-green-700">{sat.filter((r) => r.isPassed).length}</b></span>
            <span>Failed: <b className="text-red-600">{sat.filter((r) => !r.isPassed).length}</b></span>
            <span>Absent: <b className="text-slate-900">{results.length - sat.length}</b></span>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="card-header">
          <h3 className="text-sm font-semibold">Results {results.length > 0 && `(${results.length} students)`}</h3>
          {canManage && results.length > 0 && hasDraft && (
            <button type="button" className="btn-primary btn-sm" disabled={publish.isPending} onClick={() => window.confirm('Publish all results? Students will be notified.') && publish.mutate()}>
              {publish.isPending ? 'Publishing...' : 'Publish results'}
            </button>
          )}
        </div>
        <div className="table-container rounded-none border-0">
          <table className="table">
            <thead>
              <tr><th>Rank</th><th>Student</th><th>Marks</th><th>%</th><th>Grade</th><th>Result</th><th>Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resLoading && <tr><td colSpan={7} className="py-10 text-center text-slate-400">Loading...</td></tr>}
              {!resLoading && results.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <p className="text-slate-500">No results entered yet.</p>
                    {canManage && <Link to={`/exams/${id}/results`} className="btn-primary mt-4 inline-flex">Enter results</Link>}
                  </td>
                </tr>
              )}
              {results.map((r, i) => {
                const rank = r.rank || i + 1;
                const pct = r.percentage ?? (exam.totalMarks ? (r.marksObtained / exam.totalMarks) * 100 : 0);
                return (
                  <tr key={r._id || i} className={r.isAbsent ? 'bg-red-50/30' : 'hover:bg-slate-50'}>
                    <td>
                      {r.isAbsent ? <span className="text-slate-300">-</span> : (
                        <span className={`font-bold ${rank === 1 ? 'text-amber-500' : rank === 2 ? 'text-slate-500' : rank === 3 ? 'text-orange-700' : 'text-slate-400'}`}>{rank}</span>
                      )}
                    </td>
                    <td>
                      <p className="text-sm font-medium text-slate-900">{studentName(r)}</p>
                      <p className="text-xs text-slate-400">{studentId(r)}</p>
                    </td>
                    <td className="font-semibold">{r.isAbsent ? <span className="text-red-400">Absent</span> : `${r.marksObtained}/${exam.totalMarks}`}</td>
                    <td className="text-slate-600">{r.isAbsent ? '-' : `${Number(pct).toFixed(1)}%`}</td>
                    <td>{r.gradeLetter && !r.isAbsent ? <span className={`badge font-bold ${BADGE[r.gradeLetter] || 'badge-gray'}`}>{r.gradeLetter}</span> : '-'}</td>
                    <td>{r.isAbsent ? <span className="badge badge-danger">Absent</span> : <span className={`badge ${r.isPassed ? 'badge-success' : 'badge-danger'}`}>{r.isPassed ? 'Passed' : 'Failed'}</span>}</td>
                    <td><span className={`badge capitalize ${r.status === 'published' ? 'badge-success' : 'badge-warning'}`}>{r.status || '-'}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ExamDetailPage;