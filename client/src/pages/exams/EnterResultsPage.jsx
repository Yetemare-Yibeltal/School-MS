import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';

const idOf = (v) => (v && typeof v === 'object' ? v._id : v);
const nameOf = (v, alt) => (v && typeof v === 'object' ? v.name : alt) || '-';

const gradeFor = (mark, total) => {
  if (mark === '' || mark === null || Number.isNaN(parseFloat(mark)) || !total) return null;
  const pct = (parseFloat(mark) / total) * 100;
  if (pct >= 85) return { letter: 'A', cls: 'text-green-600' };
  if (pct >= 75) return { letter: 'B', cls: 'text-blue-600' };
  if (pct >= 65) return { letter: 'C', cls: 'text-amber-600' };
  if (pct >= 50) return { letter: 'D', cls: 'text-orange-600' };
  return { letter: 'F', cls: 'text-red-600' };
};

const EnterResultsPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const [marks, setMarks] = useState({});
  const [absent, setAbsent] = useState({});

  const { data: exam, isLoading } = useQuery({
    queryKey: ['exam', id],
    queryFn: async () => (await api.get(`/exams/${id}`)).data.data.exam,
  });
  const { data: students = [], isLoading: studentsLoading } = useQuery({
    queryKey: ['exam-students', id, exam?.grade, exam?.section],
    queryFn: async () => {
      const q = new URLSearchParams({ grade: exam.grade, status: 'active', limit: 200 });
      if (exam.section) q.set('section', idOf(exam.section));
      return (await api.get(`/students?${q}`)).data.data.students;
    },
    enabled: !!exam,
  });
  const { data: existing = [] } = useQuery({
    queryKey: ['exam-results-existing', id],
    queryFn: async () => (await api.get(`/exams/${id}/results?limit=200`)).data.data.results || [],
  });

  const saved = Object.fromEntries(existing.map((r) => [idOf(r.student), r]));
  const markOf = (sid) =>
    marks[sid] ?? (saved[sid] && !saved[sid].isAbsent ? String(saved[sid].marksObtained) : '');
  const absentOf = (sid) => absent[sid] ?? Boolean(saved[sid]?.isAbsent);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['exam-results-existing', id] });
    qc.invalidateQueries({ queryKey: ['exam-results', id] });
    qc.invalidateQueries({ queryKey: ['exam', id] });
  };
  const fail = (err) => toast.error(err.response?.data?.message || 'Request failed.');

  const save = useMutation({
    mutationFn: (payload) => api.post('/exams/results/bulk', payload),
    onSuccess: (res) => {
      toast.success(res.data.message);
      setMarks({});
      setAbsent({});
      refresh();
    },
    onError: fail,
  });
  const publish = useMutation({
    mutationFn: () => api.post(`/exams/${id}/publish`),
    onSuccess: (res) => {
      toast.success(res.data.message);
      refresh();
    },
    onError: fail,
  });

  if (isLoading || studentsLoading)
    return <div className="card p-10 text-center text-slate-400">Loading...</div>;
  if (!exam) {
    return (
      <div className="card p-12 text-center">
        <p className="text-slate-500">Exam not found.</p>
        <Link to="/exams" className="btn-primary mt-4 inline-flex">
          Back to exams
        </Link>
      </div>
    );
  }

  const total = exam.totalMarks;
  const entered = students.filter((s) => absentOf(s._id) || markOf(s._id) !== '').length;
  const absentCount = students.filter((s) => absentOf(s._id)).length;
  const invalid = (sid) => {
    const raw = markOf(sid);
    if (raw === '' || absentOf(sid)) return false;
    const n = parseFloat(raw);
    return Number.isNaN(n) || n < 0 || n > total;
  };

  const submit = () => {
    const results = [];
    for (const s of students) {
      const isAbsent = absentOf(s._id);
      const raw = markOf(s._id);
      if (!isAbsent && raw === '') continue;
      if (invalid(s._id)) {
        toast.error(`Invalid marks for ${s.firstName} ${s.fatherName} (0 to ${total}).`);
        return;
      }
      results.push({ student: s._id, marksObtained: isAbsent ? 0 : parseFloat(raw), isAbsent });
    }
    if (results.length === 0) {
      toast.error('Enter marks for at least one student.');
      return;
    }
    save.mutate({ exam: id, results });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="text-sm text-slate-500">
        <Link to="/exams">Exams</Link> / <Link to={`/exams/${id}`}>{exam.title}</Link> /{' '}
        <b className="text-slate-900">Enter results</b>
      </div>

      <div className="card p-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{exam.title}</h1>
          <div className="flex flex-wrap gap-2 mt-1">
            <span className="badge badge-primary">{nameOf(exam.subject, exam.subjectName)}</span>
            <span className="badge badge-gray">{exam.grade}</span>
            <span className="badge badge-info">{nameOf(exam.examType, exam.examTypeName)}</span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Total marks</p>
          <p className="text-2xl font-bold text-slate-900">{total}</p>
          <p className="text-xs text-slate-400">Pass: {exam.passingMarks}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Students', students.length],
          ['Entered', entered],
          ['Absent', absentCount],
          ['Pending', Math.max(students.length - entered, 0)],
        ].map(([label, value]) => (
          <div key={label} className="card p-3 text-center">
            <p className="text-xl font-bold text-slate-900">{value}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="card-header">
          <h3 className="text-sm font-semibold">Student marks</h3>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-ghost btn-sm text-red-600"
              onClick={() => {
                setAbsent(Object.fromEntries(students.map((s) => [s._id, true])));
                setMarks({});
              }}
            >
              Mark all absent
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm text-green-600"
              onClick={() => setAbsent(Object.fromEntries(students.map((s) => [s._id, false])))}
            >
              Clear absences
            </button>
          </div>
        </div>

        {students.length === 0 && (
          <p className="p-12 text-center text-slate-500">No active students found for this exam.</p>
        )}
        <div className="divide-y divide-slate-100">
          {students.map((s, i) => {
            const isAbsent = absentOf(s._id);
            const g = isAbsent ? null : gradeFor(markOf(s._id), total);
            return (
              <div
                key={s._id}
                className={`flex items-center gap-4 px-5 py-3 ${isAbsent ? 'bg-red-50/40' : ''}`}
              >
                <span className="w-6 text-right text-xs text-slate-400">{i + 1}</span>
                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center justify-center overflow-hidden flex-shrink-0">
                  {s.photo?.url ? (
                    <img src={s.photo.url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    `${s.firstName?.[0] || ''}${s.fatherName?.[0] || ''}`
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {s.firstName} {s.fatherName} {s.grandFatherName || ''}
                  </p>
                  <p className="text-xs text-slate-400">{s.studentId}</p>
                </div>
                {isAbsent ? (
                  <div className="w-28 h-9 flex items-center justify-center bg-red-100 rounded-lg border border-red-200 text-xs font-medium text-red-600">
                    Absent
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max={total}
                      step="0.5"
                      placeholder="0"
                      className={`form-input w-28 py-1.5 pr-10 text-center ${
                        invalid(s._id) ? 'border-red-400 bg-red-50' : ''
                      }`}
                      value={markOf(s._id)}
                      onChange={(e) => setMarks((p) => ({ ...p, [s._id]: e.target.value }))}
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      /{total}
                    </span>
                  </div>
                )}
                <span className={`w-5 text-sm font-bold ${g ? g.cls : 'text-slate-300'}`}>
                  {g ? g.letter : '-'}
                </span>
                <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    className="form-checkbox"
                    checked={isAbsent}
                    onChange={(e) => {
                      setAbsent((p) => ({ ...p, [s._id]: e.target.checked }));
                      if (e.target.checked) setMarks((p) => ({ ...p, [s._id]: '' }));
                    }}
                  />
                  Absent
                </label>
              </div>
            );
          })}
        </div>

        <div className="card-footer flex items-center justify-between flex-wrap gap-3">
          <p className="text-sm text-slate-500">
            {entered}/{students.length} entered
          </p>
          <div className="flex gap-3">
            <Link to={`/exams/${id}`} className="btn-outline">
              Back
            </Link>
            <button
              type="button"
              className="btn-primary"
              disabled={save.isPending || students.length === 0}
              onClick={submit}
            >
              {save.isPending ? 'Saving...' : 'Save results'}
            </button>
            {existing.length > 0 && (
              <button
                type="button"
                className="btn-success"
                disabled={publish.isPending}
                onClick={() =>
                  window.confirm('Publish results? Students will be notified.') && publish.mutate()
                }
              >
                {publish.isPending ? 'Publishing...' : 'Publish'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EnterResultsPage;
