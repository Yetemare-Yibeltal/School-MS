import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';
import Modal from '../../components/common/Modal';
import { useAuthStore } from '../../store/authStore';

const GRADES = ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const STATUSES = ['active', 'inactive', 'graduated', 'transferred', 'suspended', 'expelled'];
const STATUS_CLASS = {
  active: 'badge-success',
  inactive: 'badge-gray',
  graduated: 'badge-info',
  transferred: 'badge-primary',
  suspended: 'badge-warning',
  expelled: 'badge-danger',
};
const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');

const countFor = (list, key) => {
  if (!Array.isArray(list)) return 0;
  const hit = list.find((x) => x._id === key || x.grade === key || x.name === key);
  return hit ? hit.count ?? hit.total ?? 0 : 0;
};

const SortHead = ({ field, label, sort, order, onSort }) => (
  <button
    type="button"
    onClick={() => onSort(field)}
    className="flex items-center gap-1 hover:text-slate-700"
  >
    {label}
    <span className={sort === field ? 'text-indigo-600' : 'text-slate-300'}>
      {sort === field ? (order === 'asc' ? '↑' : '↓') : '↕'}
    </span>
  </button>
);

const StudentsPage = () => {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = ['super_admin', 'admin', 'receptionist'].includes(role);
  const canDelete = ['super_admin', 'admin'].includes(role);

  const page = parseInt(params.get('page') || '1', 10);
  const search = params.get('search') || '';
  const grade = params.get('grade') || '';
  const status = params.get('status') || 'active';
  const sort = params.get('sort') || 'firstName';
  const order = params.get('order') || 'asc';
  const limit = 20;

  const [target, setTarget] = useState(null);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setParams(next);
  };

  const handleSort = (field) => {
    const next = new URLSearchParams(params);
    if (sort === field) {
      next.set('order', order === 'asc' ? 'desc' : 'asc');
    } else {
      next.set('sort', field);
      next.set('order', 'asc');
    }
    next.set('page', '1');
    setParams(next);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['students', page, search, grade, status, sort, order],
    queryFn: async () => {
      const q = new URLSearchParams({ page, limit, sort, order });
      if (search) q.set('search', search);
      if (grade) q.set('grade', grade);
      if (status) q.set('status', status);
      return (await api.get(`/students?${q}`)).data;
    },
    keepPreviousData: true,
  });
  const { data: stats } = useQuery({
    queryKey: ['students-stats'],
    queryFn: async () => (await api.get('/students/stats')).data.data,
  });

  const students = data?.data?.students || [];
  const pg = data?.pagination || {};
  const from = pg.total ? (page - 1) * limit + 1 : 0;
  const to = Math.min(page * limit, pg.total || 0);

  const deactivate = useMutation({
    mutationFn: (id) => api.delete(`/students/${id}`),
    onSuccess: () => {
      toast.success('Student deactivated.');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['students-stats'] });
      setTarget(null);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not deactivate student.'),
  });

  const pageNumbers = () => {
    const total = pg.totalPages || 1;
    const start = Math.max(1, Math.min(page - 2, total - 4));
    return Array.from({ length: Math.min(5, total) }, (_, i) => start + i);
  };

  const tiles = [
    ['Total', stats?.totalStudents, 'bg-indigo-50 border-indigo-200 text-indigo-700'],
    ['Active', stats?.activeStudents, 'bg-green-50 border-green-200 text-green-700'],
    ['Inactive', stats?.inactiveStudents, 'bg-slate-50 border-slate-200 text-slate-700'],
    ['Suspended', stats?.suspendedStudents, 'bg-amber-50 border-amber-200 text-amber-700'],
    ...GRADES.map((g) => [
      g,
      countFor(stats?.byGrade, g),
      'bg-white border-slate-200 text-slate-700',
    ]),
  ];

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Students</h1>
          <p className="page-subtitle">
            {pg.total
              ? `${pg.total.toLocaleString()} student${pg.total === 1 ? '' : 's'} found`
              : 'Manage enrolled students'}
          </p>
        </div>
        {canManage && (
          <Link to="/students/new" className="btn-primary">
            Add Student
          </Link>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
          {tiles.map(([label, value, cls]) => (
            <div key={label} className={`p-3 rounded-xl border ${cls}`}>
              <p className="text-xl font-bold">{(value ?? 0).toLocaleString()}</p>
              <p className="text-xs font-medium mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          className="form-input flex-1"
          placeholder="Search by name, ID or phone..."
          value={search}
          onChange={(e) => setParam('search', e.target.value)}
        />
        <select
          className="form-select w-full sm:w-36"
          value={grade}
          onChange={(e) => setParam('grade', e.target.value)}
        >
          <option value="">All grades</option>
          {GRADES.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select
          className="form-select w-full sm:w-40"
          value={status}
          onChange={(e) => setParam('status', e.target.value)}
        >
          <option value="">All status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s} className="capitalize">
              {s}
            </option>
          ))}
        </select>
        {(search || grade || status !== 'active') && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setParams({ page: '1', status: 'active' })}
          >
            Clear
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="table-container rounded-none border-0">
          <table className="table">
            <thead>
              <tr>
                <th>
                  <SortHead
                    field="firstName"
                    label="Student"
                    sort={sort}
                    order={order}
                    onSort={handleSort}
                  />
                </th>
                <th>
                  <SortHead
                    field="grade"
                    label="Grade"
                    sort={sort}
                    order={order}
                    onSort={handleSort}
                  />
                </th>
                <th>Section</th>
                <th>Gender</th>
                <th>
                  <SortHead
                    field="admissionDate"
                    label="Admission"
                    sort={sort}
                    order={order}
                    onSort={handleSort}
                  />
                </th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading &&
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={`sk-${i}`}>
                    {Array.from({ length: 7 }, (_, j) => (
                      <td key={`sk-${i}-${j}`}>
                        <div className="h-4 bg-slate-100 rounded animate-pulse w-24" />
                      </td>
                    ))}
                  </tr>
                ))}
              {!isLoading && students.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-16 text-center">
                    <p className="text-slate-500 font-medium">No students found</p>
                    <p className="text-slate-400 text-sm mt-1">
                      {search ? `No results for "${search}"` : 'Try changing the filters'}
                    </p>
                    {canManage && (
                      <Link to="/students/new" className="btn-primary mt-4 inline-flex">
                        Add first student
                      </Link>
                    )}
                  </td>
                </tr>
              )}
              {students.map((s) => (
                <tr key={s._id} className="hover:bg-slate-50">
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center justify-center overflow-hidden flex-shrink-0">
                        {s.photo?.url ? (
                          <img src={s.photo.url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          `${s.firstName?.[0] || ''}${s.fatherName?.[0] || ''}`
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {s.firstName} {s.fatherName} {s.grandFatherName || ''}
                        </p>
                        <p className="text-xs text-slate-500">{s.studentId}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-primary">{s.grade}</span>
                  </td>
                  <td className="text-slate-600">{s.section?.name || s.sectionName || '-'}</td>
                  <td>
                    <span
                      className={`badge ${s.gender === 'Female' ? 'badge-info' : 'badge-gray'}`}
                    >
                      {s.gender}
                    </span>
                  </td>
                  <td className="text-xs text-slate-500">{fmt(s.admissionDate)}</td>
                  <td>
                    <span className={`badge capitalize ${STATUS_CLASS[s.status] || 'badge-gray'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap space-x-2">
                    <Link to={`/students/${s._id}`} className="btn-outline btn-sm">
                      View
                    </Link>
                    {canManage && (
                      <Link to={`/students/${s._id}/edit`} className="btn-outline btn-sm">
                        Edit
                      </Link>
                    )}
                    {canDelete && s.status === 'active' && (
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        onClick={() => setTarget(s)}
                      >
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {pg.totalPages > 1 && (
          <div className="px-5 py-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">
              Showing {from}-{to} of {pg.total?.toLocaleString()}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="btn-outline btn-sm"
                disabled={!pg.hasPreviousPage}
                onClick={() => setParam('page', String(page - 1))}
              >
                Prev
              </button>
              {pageNumbers().map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setParam('page', String(n))}
                  className={`w-8 h-8 rounded-lg text-sm font-medium ${
                    n === page ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100'
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                className="btn-outline btn-sm"
                disabled={!pg.hasNextPage}
                onClick={() => setParam('page', String(page + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal open={!!target} title="Deactivate student" onClose={() => setTarget(null)}>
        {target && (
          <div>
            <p className="text-sm text-slate-600 mb-5">
              Deactivate{' '}
              <b>
                {target.firstName} {target.fatherName}
              </b>{' '}
              ({target.studentId})? The student is marked inactive, and the records are kept.
            </p>
            <div className="flex gap-3">
              <button type="button" className="btn-outline flex-1" onClick={() => setTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger flex-1"
                disabled={deactivate.isPending}
                onClick={() => deactivate.mutate(target._id)}
              >
                {deactivate.isPending ? 'Working...' : 'Deactivate'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default StudentsPage;
