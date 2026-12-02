import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../services/api';

const GRADES = ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const RELIGIONS = ['Orthodox', 'Muslim', 'Protestant', 'Catholic', 'Traditional', 'Other'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const RELATIONSHIPS = [
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Uncle',
  'Aunt',
  'Grandfather',
  'Grandmother',
  'Guardian',
  'Other',
];
const STEPS = ['Personal', 'Academic', 'Guardian', 'Address and medical'];
const PHONE_RE = /^(\+251|251|0)?[79]\d{8}$/;
const today = () => new Date().toISOString().split('T')[0];

const Field = ({ label, error, hint, required, children }) => (
  <div className="form-group">
    <label className="form-label">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    {children}
    {error && <p className="form-error">{error}</p>}
    {!error && hint && <p className="form-hint">{hint}</p>}
  </div>
);

const initial = () => ({
  firstName: '',
  fatherName: '',
  grandFatherName: '',
  gender: '',
  dateOfBirth: '',
  nationality: 'Ethiopian',
  religion: '',
  bloodGroup: '',
  phone: '',
  email: '',
  academicYear: '',
  grade: '',
  section: '',
  admissionDate: today(),
  admissionType: 'New',
  previousSchool: '',
  previousGrade: '',
  guardianName: '',
  guardianRelationship: 'Father',
  guardianPhone: '',
  guardianEmail: '',
  guardianOccupation: '',
  region: '',
  woreda: '',
  kebele: '',
  houseNumber: '',
  specificLocation: '',
  hasDisability: false,
  disabilityDescription: '',
  allergies: '',
  medicalNotes: '',
  notes: '',
});

const AddStudentPage = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(initial());
  const [errors, setErrors] = useState({});

  const { data: years = [] } = useQuery({
    queryKey: ['academic-years'],
    queryFn: async () => (await api.get('/academic/years')).data.data.academicYears,
  });
  const currentYear = years.find((y) => y.isCurrent)?._id || '';
  const yearId = f.academicYear || currentYear;

  const { data: sections = [] } = useQuery({
    queryKey: ['sections', f.grade],
    queryFn: async () => (await api.get(`/academic/sections?grade=${f.grade}`)).data.data.sections,
    enabled: !!f.grade,
  });

  const create = useMutation({
    mutationFn: (payload) => api.post('/students', payload),
    onSuccess: (res) => {
      const student = res.data.data.student;
      toast.success(`Student created. ID: ${student.studentId}`);
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['students-stats'] });
      navigate(`/students/${student._id}`);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not create student.'),
  });

  const set = (k) => (e) => {
    setF((p) => ({ ...p, [k]: e.target.value }));
    setErrors((p) => ({ ...p, [k]: null }));
  };
  const cls = (k) => (errors[k] ? 'form-input-error' : 'form-input');
  const selCls = (k) => (errors[k] ? 'form-input-error' : 'form-select');

  const validate = () => {
    const er = {};
    if (step === 0) {
      if (!f.firstName.trim()) er.firstName = 'First name is required';
      if (!f.fatherName.trim()) er.fatherName = "Father's name is required";
      if (!f.gender) er.gender = 'Gender is required';
      if (!f.dateOfBirth) er.dateOfBirth = 'Date of birth is required';
      if (f.phone && !PHONE_RE.test(f.phone)) er.phone = 'Enter a valid Ethiopian phone number';
    }
    if (step === 1) {
      if (!yearId) er.academicYear = 'Academic year is required';
      if (!f.grade) er.grade = 'Grade is required';
      if (!f.admissionDate) er.admissionDate = 'Admission date is required';
    }
    if (step === 2) {
      if (!f.guardianName.trim()) er.guardianName = 'Guardian name is required';
      if (!PHONE_RE.test(f.guardianPhone))
        er.guardianPhone = 'Enter a valid Ethiopian phone number';
    }
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const next = () => validate() && setStep((s) => s + 1);

  const submit = (e) => {
    e.preventDefault();
    if (step < STEPS.length - 1) {
      next();
      return;
    }
    if (!validate()) return;
    const opt = (v) => (v && String(v).trim() ? String(v).trim() : undefined);
    create.mutate({
      firstName: f.firstName.trim(),
      fatherName: f.fatherName.trim(),
      grandFatherName: opt(f.grandFatherName),
      gender: f.gender,
      dateOfBirth: f.dateOfBirth,
      nationality: f.nationality,
      religion: opt(f.religion),
      bloodGroup: opt(f.bloodGroup),
      phone: opt(f.phone),
      email: opt(f.email),
      grade: f.grade,
      section: opt(f.section),
      academicYear: yearId,
      admissionDate: f.admissionDate,
      admissionType: f.admissionType,
      previousSchool: opt(f.previousSchool),
      previousGrade: opt(f.previousGrade),
      address: {
        region: opt(f.region),
        woreda: opt(f.woreda),
        kebele: opt(f.kebele),
        houseNumber: opt(f.houseNumber),
        specificLocation: opt(f.specificLocation),
      },
      primaryGuardian: {
        name: f.guardianName.trim(),
        relationship: f.guardianRelationship,
        phone: f.guardianPhone,
        email: opt(f.guardianEmail),
        occupation: opt(f.guardianOccupation),
        isEmergencyContact: true,
      },
      medicalInfo: {
        hasDisability: f.hasDisability,
        disabilityDescription: f.hasDisability ? opt(f.disabilityDescription) : undefined,
        allergies: f.allergies
          ? f.allergies
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean)
          : [],
        medicalNotes: opt(f.medicalNotes),
      },
      notes: opt(f.notes),
    });
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-sm text-slate-500 mb-5">
        <Link to="/students" className="hover:text-slate-700">
          Students
        </Link>{' '}
        / <b className="text-slate-900">Add new student</b>
      </div>

      <div className="card p-4 mb-5">
        <div className="flex items-center">
          {STEPS.map((label, i) => (
            <div key={label} className="flex items-center flex-1 last:flex-none">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                    i < step
                      ? 'bg-green-500 text-white'
                      : i === step
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {i < step ? '✓' : i + 1}
                </div>
                <span
                  className={`text-xs font-medium hidden sm:block ${
                    i === step ? 'text-indigo-700' : i < step ? 'text-green-700' : 'text-slate-400'
                  }`}
                >
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 ${i < step ? 'bg-green-500' : 'bg-slate-200'}`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={submit} noValidate>
        <div className="card">
          <div className="card-header">
            <h2 className="font-bold text-slate-900">
              Step {step + 1}: {STEPS[step]}
            </h2>
          </div>

          <div className="card-body grid grid-cols-1 md:grid-cols-2 gap-x-4">
            {step === 0 && (
              <>
                <Field label="First name" required error={errors.firstName}>
                  <input
                    className={cls('firstName')}
                    value={f.firstName}
                    onChange={set('firstName')}
                  />
                </Field>
                <Field label="Father's name" required error={errors.fatherName}>
                  <input
                    className={cls('fatherName')}
                    value={f.fatherName}
                    onChange={set('fatherName')}
                  />
                </Field>
                <Field label="Grandfather's name">
                  <input
                    className="form-input"
                    value={f.grandFatherName}
                    onChange={set('grandFatherName')}
                  />
                </Field>
                <Field label="Gender" required error={errors.gender}>
                  <select className={selCls('gender')} value={f.gender} onChange={set('gender')}>
                    <option value="">Select</option>
                    <option>Male</option>
                    <option>Female</option>
                  </select>
                </Field>
                <Field label="Date of birth" required error={errors.dateOfBirth}>
                  <input
                    type="date"
                    max={today()}
                    className={cls('dateOfBirth')}
                    value={f.dateOfBirth}
                    onChange={set('dateOfBirth')}
                  />
                </Field>
                <Field label="Nationality">
                  <input
                    className="form-input"
                    value={f.nationality}
                    onChange={set('nationality')}
                  />
                </Field>
                <Field label="Religion">
                  <select className="form-select" value={f.religion} onChange={set('religion')}>
                    <option value="">Select (optional)</option>
                    {RELIGIONS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Blood group">
                  <select className="form-select" value={f.bloodGroup} onChange={set('bloodGroup')}>
                    <option value="">Select (optional)</option>
                    {BLOOD_GROUPS.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Phone" error={errors.phone} hint="+251911234567">
                  <input className={cls('phone')} value={f.phone} onChange={set('phone')} />
                </Field>
                <Field label="Email">
                  <input
                    type="email"
                    className="form-input"
                    value={f.email}
                    onChange={set('email')}
                  />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <Field label="Academic year" required error={errors.academicYear}>
                  <select
                    className={selCls('academicYear')}
                    value={yearId}
                    onChange={set('academicYear')}
                  >
                    <option value="">Select</option>
                    {years.map((y) => (
                      <option key={y._id} value={y._id}>
                        {y.name}
                        {y.isCurrent ? ' (current)' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Grade" required error={errors.grade}>
                  <select
                    className={selCls('grade')}
                    value={f.grade}
                    onChange={(e) => {
                      setF((p) => ({ ...p, grade: e.target.value, section: '' }));
                      setErrors((p) => ({ ...p, grade: null }));
                    }}
                  >
                    <option value="">Select</option>
                    {GRADES.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Section"
                  hint={f.grade ? 'Can be assigned later' : 'Select a grade first'}
                >
                  <select
                    className="form-select"
                    value={f.section}
                    disabled={!f.grade}
                    onChange={set('section')}
                  >
                    <option value="">Assign later</option>
                    {sections.map((s) => (
                      <option key={s._id} value={s._id}>
                        Section {s.name} ({s.currentEnrollment || 0}/{s.capacity})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Admission date" required error={errors.admissionDate}>
                  <input
                    type="date"
                    max={today()}
                    className={cls('admissionDate')}
                    value={f.admissionDate}
                    onChange={set('admissionDate')}
                  />
                </Field>
                <Field label="Admission type">
                  <select
                    className="form-select"
                    value={f.admissionType}
                    onChange={set('admissionType')}
                  >
                    <option>New</option>
                    <option>Transfer</option>
                    <option>Re-admission</option>
                  </select>
                </Field>
                {f.admissionType !== 'New' && (
                  <>
                    <Field label="Previous school">
                      <input
                        className="form-input"
                        value={f.previousSchool}
                        onChange={set('previousSchool')}
                      />
                    </Field>
                    <Field label="Previous grade">
                      <input
                        className="form-input"
                        placeholder="Grade 8"
                        value={f.previousGrade}
                        onChange={set('previousGrade')}
                      />
                    </Field>
                  </>
                )}
                <div className="md:col-span-2">
                  <Field label="Notes">
                    <textarea className="form-textarea" value={f.notes} onChange={set('notes')} />
                  </Field>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="md:col-span-2 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800 mb-4">
                  A parent portal account is created for the guardian when an email is given.
                </div>
                <div className="md:col-span-2">
                  <Field label="Guardian full name" required error={errors.guardianName}>
                    <input
                      className={cls('guardianName')}
                      value={f.guardianName}
                      onChange={set('guardianName')}
                    />
                  </Field>
                </div>
                <Field label="Relationship" required>
                  <select
                    className="form-select"
                    value={f.guardianRelationship}
                    onChange={set('guardianRelationship')}
                  >
                    {RELATIONSHIPS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Guardian phone"
                  required
                  error={errors.guardianPhone}
                  hint="+251911234567"
                >
                  <input
                    className={cls('guardianPhone')}
                    value={f.guardianPhone}
                    onChange={set('guardianPhone')}
                  />
                </Field>
                <Field label="Guardian email" hint="Used for parent portal access">
                  <input
                    type="email"
                    className="form-input"
                    value={f.guardianEmail}
                    onChange={set('guardianEmail')}
                  />
                </Field>
                <Field label="Occupation">
                  <input
                    className="form-input"
                    value={f.guardianOccupation}
                    onChange={set('guardianOccupation')}
                  />
                </Field>
              </>
            )}

            {step === 3 && (
              <>
                <div className="md:col-span-2 border-b pb-2 mb-3 text-sm font-semibold text-slate-700">
                  Address (optional)
                </div>
                <Field label="Region">
                  <input className="form-input" value={f.region} onChange={set('region')} />
                </Field>
                <Field label="Woreda">
                  <input className="form-input" value={f.woreda} onChange={set('woreda')} />
                </Field>
                <Field label="Kebele">
                  <input className="form-input" value={f.kebele} onChange={set('kebele')} />
                </Field>
                <Field label="House number">
                  <input
                    className="form-input"
                    value={f.houseNumber}
                    onChange={set('houseNumber')}
                  />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Specific location">
                    <input
                      className="form-input"
                      value={f.specificLocation}
                      onChange={set('specificLocation')}
                    />
                  </Field>
                </div>

                <div className="md:col-span-2 border-b pb-2 mb-3 mt-2 text-sm font-semibold text-slate-700">
                  Medical (optional)
                </div>
                <label className="md:col-span-2 flex items-center gap-2 text-sm mb-3">
                  <input
                    type="checkbox"
                    className="form-checkbox"
                    checked={f.hasDisability}
                    onChange={(e) => setF((p) => ({ ...p, hasDisability: e.target.checked }))}
                  />
                  Student has a disability
                </label>
                {f.hasDisability && (
                  <div className="md:col-span-2">
                    <Field label="Disability description">
                      <textarea
                        className="form-textarea"
                        value={f.disabilityDescription}
                        onChange={set('disabilityDescription')}
                      />
                    </Field>
                  </div>
                )}
                <Field label="Allergies" hint="Comma separated, for example peanuts, dairy">
                  <input className="form-input" value={f.allergies} onChange={set('allergies')} />
                </Field>
                <Field label="Medical notes">
                  <textarea
                    className="form-textarea"
                    value={f.medicalNotes}
                    onChange={set('medicalNotes')}
                  />
                </Field>
              </>
            )}
          </div>

          <div className="card-footer flex items-center justify-between">
            <div className="flex gap-2">
              <Link to="/students" className="btn-outline">
                Cancel
              </Link>
              {step > 0 && (
                <button type="button" className="btn-ghost" onClick={() => setStep((s) => s - 1)}>
                  Back
                </button>
              )}
            </div>
            {step < STEPS.length - 1 ? (
              <button type="button" className="btn-primary" onClick={next}>
                Next: {STEPS[step + 1]}
              </button>
            ) : (
              <button type="submit" className="btn-primary" disabled={create.isPending}>
                {create.isPending ? 'Creating...' : 'Create student'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default AddStudentPage;
