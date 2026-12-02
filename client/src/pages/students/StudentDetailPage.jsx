import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';

const TABS = [
  ['overview', 'Overview'],
  ['attendance', 'Attendance'],
  ['results', 'Exam results'],
  ['fees', 'Fees'],
  ['library', 'Library'],
  ['suspensions', 'Suspensions'],
];
const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');
const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const money = (n) => `ETB ${Number(n || 0).toLocaleString()}`;

const Item = ({ label, value, wide }) => (
  <div className={wide ? 'col-span-2' : ''}>
    <p className="text-xs text-slate-400 uppercase tracking-wide">{label}</p>
    <p className="text-sm font-medium text-slate-800 mt-0.5">{value || '-'}</p>
  </div>
);

const Card = ({ title, children }) => (
  <div className="card">
    <div className="card-header">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    </div>
    <div className="card-body grid grid-cols-2 gap-4">{children}</div>
  </div>
);

const Empty = ({ cols, text }) => (
  <tr>
    <td colSpan={cols} className="py-10 text-center text-slate-400">
      {text}
    </td>
  </tr>
);

const Tiles = ({ obj }) => {
  const rows = Object.entries(obj || {}).filter(([, v]) => v !== null && typeof v !== 'object');
  if (rows.length === 0) return null;
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {rows.map(([k, v]) => (
        <div key={k} className="p-4 rounded-xl border border-slate-200 bg-white text-center">
          <p className="text-xl font-bold text-slate-900">
            {typeof v === 'number' ? Math.round(v * 100) / 100 : String(v)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{pretty(k)}</p>
        </div>
      ))}
    </div>
  );
};

const StudentDetailPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = ['super_admin', 'admin', 'receptionist'].includes(role);
  const canSeeSuspensions = ['super_admin', 'admin', 'teacher'].includes(role);
  const [tab, setTab] = useState('overview');

  const { data: s, isLoading } = useQuery({
    queryKey: ['student', id],
    queryFn: async () => (await api.get(`/students/${id}`)).data.data.student,
  });

  const tabData = (key, path, enabled) => ({
    queryKey: [key, id],
    queryFn: async () => (await api.get(`/students/${id}/${path}`)).data.data,
    enabled,
  });
  const attendance = useQuery(tabData('student-attendance', 'attendance', tab === 'attendance'));
  const results = useQuery(tabData('student-results', 'results', tab === 'results'));
  const fees = useQuery(tabData('student-fees', 'fees', tab === 'fees'));
  const library = useQuery(tabData('student-library', 'library', tab === 'library'));
  const suspensions = useQuery(
    tabData('student-suspensions', 'suspensions', tab === 'suspensions' && canSeeSuspensions)
  );

  const upload = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('photo', file);
      return api.post(`/students/${id}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      toast.success('Photo updated.');
      qc.invalidateQueries({ queryKey: ['student', id] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Photo upload failed.'),
  });

  const onPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Only JPEG, PNG or WebP images are allowed.');
      return;
    }
    upload.mutate(file);
  };

  if (isLoading) return <div className="card p-10 text-center text-slate-400">Loading...</div>;
  if (!s) {
    return (
      <div className="card p-12 text-center">
        <p className="text-slate-500">Student not found.</p>
        <Link to="/students" className="btn-primary mt-4 inline-flex">
          Back to students
        </Link>
      </div>
    );
  }

  const fullName = `${s.firstName} ${s.fatherName} ${s.grandFatherName || ''}`.trim();
  const guardian = s.primaryGuardian || s.guardians?.[0];
  const med = s.medicalInfo || {};
  const addr = s.address || {};
  const stats = attendance.data?.stats || {};
  const recent = attendance.data?.recentAttendance || [];
  const feeData = fees.data || {};
  const feeLists = Object.entries(feeData).filter(([, v]) => Array.isArray(v));
  const attRate =
    stats.total > 0 && stats.present !== undefined
      ? Math.round(((stats.present + (stats.late || 0) * 0.5) / stats.total) * 100)
      : null;

  return (
    <div className="space-y-5">
      <div className="text-sm text-slate-500">
        <Link to="/students" className="hover:text-slate-700">
          Students
        </Link>{' '}
        / <b className="text-slate-900">{fullName}</b>
      </div>

      <div className="card p-6">
        <div className="flex flex-col sm:flex-row gap-5">
          <label
            className={`relative group w-24 h-24 rounded-2xl bg-indigo-100 text-indigo-700 text-3xl font-bold flex items-center justify-center overflow-hidden border-2 border-slate-200 flex-shrink-0 ${
              canManage ? 'cursor-pointer' : ''
            }`}
          >
            {s.photo?.url ? (
              <img src={s.photo.url} alt="" className="w-full h-full object-cover" />
            ) : (
              `${s.firstName?.[0] || ''}${s.fatherName?.[0] || ''}`
            )}
            {canManage && (
              <>
                <span className="absolute inset-0 bg-black/50 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100">
                  {upload.isPending ? 'Uploading...' : 'Change photo'}
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={onPhoto} />
              </>
            )}
          </label>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{fullName}</h2>
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className="badge badge-primary">{s.grade}</span>
                  {s.section?.name && (
                    <span className="badge badge-gray">Section {s.section.name}</span>
                  )}
                  <span
                    className={`badge capitalize ${
                      s.status === 'active'
                        ? 'badge-success'
                        : s.status === 'suspended'
                        ? 'badge-warning'
                        : 'badge-gray'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-2">
                  ID: <b className="text-slate-700">{s.studentId}</b>
                  {s.admissionNumber && (
                    <>
                      {' '}
                      · Admission no. <b className="text-slate-700">{s.admissionNumber}</b>
                    </>
                  )}
                </p>
              </div>
              {canManage && (
                <Link to={`/students/${id}/edit`} className="btn-outline">
                  Edit
                </Link>
              )}
            </div>
            <div className="grid grid-cols-3 gap-4 mt-5 pt-4 border-t border-slate-100 text-center">
              <div>
                <p className="text-lg font-bold text-slate-900">
                  {attRate !== null ? `${attRate}%` : '-'}
                </p>
                <p className="text-xs text-slate-500">Attendance (open tab)</p>
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{s.academicYear?.name || '-'}</p>
                <p className="text-xs text-slate-500">Academic year</p>
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{s.admissionType || 'New'}</p>
                <p className="text-xs text-slate-500">Admission type</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="flex gap-1 px-4 border-b overflow-x-auto no-scrollbar">
          {TABS.filter(([t]) => t !== 'suspensions' || canSeeSuspensions).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 ${
                tab === t
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card title="Personal information">
            <Item label="First name" value={s.firstName} />
            <Item label="Father's name" value={s.fatherName} />
            <Item label="Grandfather's name" value={s.grandFatherName} />
            <Item label="Gender" value={s.gender} />
            <Item label="Date of birth" value={fmt(s.dateOfBirth)} />
            <Item label="Nationality" value={s.nationality} />
            <Item label="Religion" value={s.religion} />
            <Item label="Blood group" value={s.bloodGroup} />
            <Item label="Phone" value={s.phone} />
            <Item label="Email" value={s.email} />
          </Card>
          <Card title="Academic information">
            <Item label="Grade" value={s.grade} />
            <Item label="Section" value={s.section?.name || s.sectionName} />
            <Item label="Roll number" value={s.rollNumber} />
            <Item label="Admission date" value={fmt(s.admissionDate)} />
            <Item label="Admission type" value={s.admissionType} />
            <Item label="Previous school" value={s.previousSchool} />
            <Item label="Previous grade" value={s.previousGrade} />
          </Card>
          <Card title="Address">
            <Item label="Region" value={addr.region} />
            <Item label="Woreda" value={addr.woreda} />
            <Item label="Kebele" value={addr.kebele} />
            <Item label="House number" value={addr.houseNumber} />
            <Item wide label="Specific location" value={addr.specificLocation} />
          </Card>
          <Card title="Primary guardian">
            <Item wide label="Name" value={guardian?.name || guardian?.guardianName} />
            <Item label="Relationship" value={guardian?.relationship} />
            <Item label="Phone" value={guardian?.phone} />
            <Item wide label="Email" value={guardian?.email} />
          </Card>
          <Card title="Medical information">
            {med.hasDisability && (
              <div className="col-span-2 p-3 bg-amber-50 rounded-lg text-sm text-amber-800">
                {med.disabilityDescription || 'Has a disability'}
              </div>
            )}
            <Item wide label="Allergies" value={(med.allergies || []).join(', ')} />
            <Item wide label="Medical notes" value={med.medicalNotes} />
          </Card>
          {s.notes && (
            <Card title="Notes">
              <Item wide label="General notes" value={s.notes} />
            </Card>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          {attendance.isLoading && (
            <div className="card p-8 text-center text-slate-400">Loading...</div>
          )}
          <Tiles obj={stats} />
          <div className="card overflow-hidden">
            <div className="card-header">
              <h3 className="text-sm font-semibold">Recent attendance</h3>
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Check in</th>
                  <th>Late (min)</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent.length === 0 && <Empty cols={5} text="No attendance records" />}
                {recent.map((r) => (
                  <tr key={r._id}>
                    <td>{fmt(r.date)}</td>
                    <td>
                      <span
                        className={`badge capitalize ${
                          r.status === 'present'
                            ? 'badge-success'
                            : r.status === 'absent'
                            ? 'badge-danger'
                            : r.status === 'late'
                            ? 'badge-warning'
                            : 'badge-gray'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="text-xs text-slate-500">{r.checkInTime || '-'}</td>
                    <td className="text-xs text-slate-500">{r.lateMinutes || 0}</td>
                    <td className="text-xs text-slate-500">{r.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'results' && (
        <div className="card overflow-hidden">
          <table className="table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Exam</th>
                <th>Marks</th>
                <th>Grade</th>
                <th>Result</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.isLoading && <Empty cols={6} text="Loading..." />}
              {!results.isLoading && (results.data?.results || []).length === 0 && (
                <Empty cols={6} text="No results yet" />
              )}
              {(results.data?.results || []).map((r) => (
                <tr key={r._id}>
                  <td className="font-medium">{r.subjectName || r.subject?.name || '-'}</td>
                  <td className="text-xs text-slate-500">
                    {r.examTypeName || r.exam?.title || '-'}
                  </td>
                  <td>
                    {r.isAbsent
                      ? 'Absent'
                      : `${r.marksObtained}/${r.totalMarks ?? r.exam?.totalMarks ?? '-'}`}
                  </td>
                  <td>
                    {r.gradeLetter ? (
                      <span className={`badge font-bold grade-${r.gradeLetter.toLowerCase()}`}>
                        {r.gradeLetter}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>
                    {r.isAbsent ? (
                      <span className="badge badge-danger">Absent</span>
                    ) : (
                      <span className={`badge ${r.isPassed ? 'badge-success' : 'badge-danger'}`}>
                        {r.isPassed ? 'Passed' : 'Failed'}
                      </span>
                    )}
                  </td>
                  <td className="text-xs text-slate-500">{fmt(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'fees' && (
        <div className="space-y-4">
          {fees.isLoading && <div className="card p-8 text-center text-slate-400">Loading...</div>}
          <Tiles obj={feeData} />
          {feeLists.map(([key, list]) => (
            <div key={key} className="card overflow-hidden">
              <div className="card-header">
                <h3 className="text-sm font-semibold">{pretty(key)}</h3>
                <Link to="/finance/fee-collection" className="text-xs text-indigo-600">
                  Collect fee
                </Link>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Fee</th>
                    <th>Net</th>
                    <th>Paid</th>
                    <th>Balance</th>
                    <th>Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.length === 0 && <Empty cols={6} text="Nothing here" />}
                  {list.map((f) => (
                    <tr key={f._id}>
                      <td>{f.feeTypeName || f.feeType?.name || '-'}</td>
                      <td>{money(f.netAmount ?? f.amount)}</td>
                      <td className="text-green-700">{money(f.paidAmount)}</td>
                      <td
                        className={
                          f.remainingAmount > 0 ? 'text-red-600 font-semibold' : 'text-green-600'
                        }
                      >
                        {money(f.remainingAmount)}
                      </td>
                      <td className="text-xs">{fmt(f.dueDate)}</td>
                      <td>
                        <span
                          className={`badge capitalize ${
                            f.status === 'paid'
                              ? 'badge-success'
                              : f.status === 'partial'
                              ? 'badge-warning'
                              : f.status === 'overdue'
                              ? 'badge-danger'
                              : 'badge-gray'
                          }`}
                        >
                          {f.status || '-'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {!fees.isLoading && feeLists.length === 0 && Object.keys(feeData).length === 0 && (
            <div className="card p-10 text-center text-slate-400">No fee records.</div>
          )}
        </div>
      )}

      {tab === 'library' && (
        <div className="card overflow-hidden">
          <div className="card-header">
            <h3 className="text-sm font-semibold">Library history</h3>
            {library.data?.member && (
              <span className="badge badge-primary">Member {library.data.member.membershipId}</span>
            )}
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Book</th>
                <th>Issued</th>
                <th>Due</th>
                <th>Returned</th>
                <th>Status</th>
                <th>Fine</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {library.isLoading && <Empty cols={6} text="Loading..." />}
              {!library.isLoading && (library.data?.issues || []).length === 0 && (
                <Empty cols={6} text="No library history" />
              )}
              {(library.data?.issues || []).map((i) => (
                <tr key={i._id}>
                  <td className="font-medium">{i.bookTitle || i.book?.title || '-'}</td>
                  <td>{fmt(i.issueDate)}</td>
                  <td
                    className={
                      i.status !== 'returned' && new Date(i.dueDate) < new Date()
                        ? 'text-red-600 font-semibold'
                        : ''
                    }
                  >
                    {fmt(i.dueDate)}
                  </td>
                  <td>{fmt(i.returnDate)}</td>
                  <td>
                    <span
                      className={`badge capitalize ${
                        i.status === 'returned'
                          ? 'badge-success'
                          : i.status === 'overdue'
                          ? 'badge-danger'
                          : 'badge-warning'
                      }`}
                    >
                      {i.status}
                    </span>
                  </td>
                  <td>
                    {i.fineAmount > 0 ? (
                      <span className="text-red-600 font-medium">{money(i.fineAmount)}</span>
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'suspensions' && canSeeSuspensions && (
        <div className="card overflow-hidden">
          <div className="card-header">
            <h3 className="text-sm font-semibold">Suspension history</h3>
            <Link to="/suspensions" className="btn-outline btn-sm">
              Record suspension
            </Link>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Start</th>
                <th>Type</th>
                <th>Offense</th>
                <th>Days</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suspensions.isLoading && <Empty cols={5} text="Loading..." />}
              {!suspensions.isLoading && (suspensions.data?.suspensions || []).length === 0 && (
                <Empty cols={5} text="No suspension history" />
              )}
              {(suspensions.data?.suspensions || []).map((x) => (
                <tr key={x._id}>
                  <td>{fmt(x.startDate)}</td>
                  <td>
                    <span className="badge badge-danger">{x.type}</span>
                  </td>
                  <td>{x.offenseCategory}</td>
                  <td>{x.numberOfDays ?? '-'}</td>
                  <td>
                    <span
                      className={`badge capitalize ${
                        x.status === 'active'
                          ? 'badge-danger'
                          : x.status === 'reinstated'
                          ? 'badge-success'
                          : 'badge-gray'
                      }`}
                    >
                      {(x.status || '').replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default StudentDetailPage;
