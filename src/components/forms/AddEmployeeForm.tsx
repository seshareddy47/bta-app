import { useState } from 'react';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { generateId, generateEmpId, today } from '../../utils/helpers';
import { CustomSelect, type SelectOption } from '../CustomSelect';
import type { Employee, EmployeeRole, EmployeeStatus } from '../../types';

interface Props {
  onClose: () => void;
  editEmployee?: Employee;
}

const ROLE_OPTIONS: SelectOption[] = [
  { value: 'sales', label: 'Sales' },
  { value: 'manager', label: 'Manager' },
  { value: 'technician', label: 'Technician' },
  { value: 'proprietor', label: 'Proprietor' },
  { value: 'business-manager', label: 'Business Manager' },
  { value: 'head-of-marketing', label: 'Head of Marketing' },
  { value: 'stock-manager', label: 'Stock Manager' },
  { value: 'receptionist', label: 'Receptionist' },
  { value: 'helper', label: 'Helper' },
  { value: 'service', label: 'Service' },
  { value: 'admin', label: 'Admin' },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const LOCATION_OPTIONS: SelectOption[] = [
  { value: 'Bala Tripura Arcade', label: 'Bala Tripura Arcade' },
  { value: 'KSR Electronics', label: 'KSR Electronics' },
];

export function AddEmployeeForm({ onClose, editEmployee }: Props) {
  const { employees, addEmployee, updateEmployee } = useData();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: editEmployee?.name ?? '',
    empId: editEmployee?.empId ?? generateEmpId(employees.length),
    role: (editEmployee?.role ?? 'sales') as EmployeeRole,
    phone: editEmployee?.phone ?? '',
    email: editEmployee?.email ?? '',
    joinDate: editEmployee?.joinDate ?? today(),
    salary: editEmployee?.salary ?? 0,
    status: (editEmployee?.status ?? 'active') as EmployeeStatus,
    location: LOCATION_OPTIONS.some((option) => option.value === editEmployee?.location)
      ? editEmployee?.location ?? '' : '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function set(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value = e.target.type === 'number' ? Number(e.target.value) : e.target.value;
      setForm((prev) => ({ ...prev, [field]: value }));
      setErrors((prev) => ({ ...prev, [field]: '' }));
    };
  }

  function setSelect(field: 'role' | 'status' | 'location', value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!form.name.trim() || form.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
    if (!form.empId.trim()) e.empId = 'Employee ID is required';
    if (!/^(?:\+91[\s-]?)?[6-9]\d{9}$/.test(form.phone.trim()))
      e.phone = 'Enter a valid Indian mobile number';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Enter a valid email address';
    if (!form.joinDate) e.joinDate = 'Join date is required';
    if (form.salary < 0) e.salary = 'Salary cannot be negative';
    if (!LOCATION_OPTIONS.some((option) => option.value === form.location)) e.location = 'Select a location';
    return e;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    const emp: Employee = { id: editEmployee?.id ?? generateId(), ...form };
    setSubmitting(true);
    try {
      const result = editEmployee ? await updateEmployee(emp) : await addEmployee(emp);
      if (!result.success) {
        showToast(result.error ?? `Failed to ${editEmployee ? 'update' : 'add'} employee`, 'error');
        return;
      }
      showToast(editEmployee ? 'Employee updated successfully' : 'Employee added successfully', 'success');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form-grid" onSubmit={handleSubmit}>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="emp-name">Full Name</label>
          <input className="form-input" id="emp-name" type="text"
            placeholder="Employee's full name" value={form.name} onChange={set('name')} />
          {errors.name && <span className="form-error">{errors.name}</span>}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="emp-id">Employee ID</label>
          <input className="form-input" id="emp-id" type="text"
            placeholder="e.g. EMP005" value={form.empId} onChange={set('empId')} />
          {errors.empId && <span className="form-error">{errors.empId}</span>}
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label" id="emp-role-label">Role</label>
          <CustomSelect id="emp-role" labelledBy="emp-role-label" value={form.role}
            onChange={(value) => setSelect('role', value)} options={ROLE_OPTIONS} />
        </div>
        <div className="form-group">
          <label className="form-label" id="emp-status-label">Status</label>
          <CustomSelect id="emp-status" labelledBy="emp-status-label" value={form.status}
            onChange={(value) => setSelect('status', value)} options={STATUS_OPTIONS} />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="emp-phone">Phone</label>
          <input className="form-input" id="emp-phone" type="tel"
            placeholder="10-digit mobile" value={form.phone} onChange={set('phone')} />
          {errors.phone && <span className="form-error">{errors.phone}</span>}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="emp-email">Email</label>
          <input className="form-input" id="emp-email" type="email"
            placeholder="employee@bluestar.com" value={form.email} onChange={set('email')} />
          {errors.email && <span className="form-error">{errors.email}</span>}
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="emp-join">Join Date</label>
          <input className="form-input" id="emp-join" type="date"
            value={form.joinDate} onChange={set('joinDate')} />
          {errors.joinDate && <span className="form-error">{errors.joinDate}</span>}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="emp-salary">Monthly Salary (₹)</label>
          <input className="form-input" id="emp-salary" type="number"
            min={0} placeholder="e.g. 35000" value={form.salary} onChange={set('salary')} />
          {errors.salary && <span className="form-error">{errors.salary}</span>}
        </div>
      </div>

      <div className="form-group">
        <label className="form-label" id="emp-location-label">Location</label>
        <CustomSelect id="emp-location" labelledBy="emp-location-label" value={form.location}
          placeholder="Select location" onChange={(value) => setSelect('location', value)} options={LOCATION_OPTIONS} />
        {errors.location && <span className="form-error">{errors.location}</span>}
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn--secondary" onClick={onClose} disabled={submitting}>Cancel</button>
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Saving…' : editEmployee ? 'Update Employee' : 'Add Employee'}
        </button>
      </div>
    </form>
  );
}
