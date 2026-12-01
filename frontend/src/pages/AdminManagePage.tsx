import React, { useEffect, useState } from 'react';
import { Info, Plus, Trash2, Calendar as CalIcon, Users, Package, Route, UserCheck } from 'lucide-react';
import api, { formatISTBanner } from '../api';
import {
  Button,
  Input,
  Select,
  PageHeader,
  Tabs,
  DataTable,
  Dialog,
  useToast,
} from '../components/ui';

export const AdminManagePage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'routing' | 'holidays' | 'leave' | 'users' | 'packages'>('routing');
  const [routing, setRouting] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Routing form
  const [rPkg, setRPkg] = useState('');
  const [rCat, setRCat] = useState('');
  const [rL1, setRL1] = useState('');
  const [rL2, setRL2] = useState('');
  const [rL3, setRL3] = useState('');

  // Holiday form + S7 confirm dialog
  const [hDate, setHDate] = useState('');
  const [hName, setHName] = useState('');
  const [hPreview, setHPreview] = useState<any>(null);
  const [hDialogOpen, setHDialogOpen] = useState(false);

  // Leave form (Variant D)
  const [lOfficer, setLOfficer] = useState('');
  const [lAlt, setLAlt] = useState('');
  const [lFrom, setLFrom] = useState('');
  const [lTo, setLTo] = useState('');
  const [lReason, setLReason] = useState('');

  // Package form
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');

  // User form
  const [uEmail, setUEmail] = useState('');
  const [uName, setUName] = useState('');
  const [uPass, setUPass] = useState('Pass@123');
  const [uRole, setURole] = useState('CONTRACTOR');
  const [uComp, setUComp] = useState('');

  const loadAll = async () => {
    try {
      const [rt, hol, lv, us, pk, ct, cp] = await Promise.all([
        api.get('/admin/routing'),
        api.get('/admin/holidays'),
        api.get('/admin/leave'),
        api.get('/admin/users'),
        api.get('/admin/packages'),
        api.get('/admin/categories'),
        api.get('/admin/companies'),
      ]);
      setRouting(rt.data);
      setHolidays(hol.data);
      setLeaves(lv.data);
      setUsers(us.data);
      setPackages(pk.data);
      setCategories(ct.data);
      setCompanies(cp.data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const officers = users.filter((u) => u.role.startsWith('OFFICER_'));

  const handleSaveRouting = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/admin/routing', {
        package_id: Number(rPkg),
        category_id: Number(rCat),
        l1_officer_id: Number(rL1),
        l2_officer_id: Number(rL2),
        l3_officer_id: Number(rL3),
      });
      showToast('Routing saved', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleInlineRoutingUpdate = async (rule: any, field: 'l1_officer_id' | 'l2_officer_id' | 'l3_officer_id', value: number) => {
    setError('');
    try {
      await api.post('/admin/routing', {
        package_id: rule.package_id,
        category_id: rule.category_id,
        l1_officer_id: field === 'l1_officer_id' ? value : rule.l1_officer_id,
        l2_officer_id: field === 'l2_officer_id' ? value : rule.l2_officer_id,
        l3_officer_id: field === 'l3_officer_id' ? value : rule.l3_officer_id,
      });
      showToast('Routing saved', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePreviewHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hDate || !hName.trim()) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.get('/admin/holidays/preview', { params: { date: hDate, name: hName.trim() } });
      setHPreview(res.data);
      setHDialogOpen(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveHoliday = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api.post('/admin/holidays', { date: hDate, name: hName.trim() });
      showToast(`Holiday added; shifted ${res.data.affectedCount} open deadline(s)`, 'success');
      setHDate('');
      setHName('');
      setHPreview(null);
      setHDialogOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHoliday = async (id: number) => {
    try {
      await api.delete(`/admin/holidays/${id}`);
      showToast('Holiday removed', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/admin/leave', {
        officer_id: Number(lOfficer),
        alternate_officer_id: lAlt ? Number(lAlt) : null,
        from_date: lFrom,
        to_date: lTo,
        reason: lReason,
      });
      showToast('Leave record saved', 'success');
      setLReason('');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/admin/packages', { code: pCode, name: pName });
      setPCode('');
      setPName('');
      showToast('Package saved', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/admin/users', {
        email: uEmail,
        full_name: uName,
        password: uPass,
        role: uRole,
        company_id: uRole === 'CONTRACTOR' && uComp ? Number(uComp) : null,
      });
      setUEmail('');
      setUName('');
      showToast('User created', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const tabItems = [
    { id: 'routing', label: 'Routing table', badge: routing.length, icon: <Route className="w-4 h-4" /> },
    { id: 'holidays', label: 'Holidays', badge: holidays.length, icon: <CalIcon className="w-4 h-4" /> },
    { id: 'leave', label: 'Officer leave', badge: leaves.length, icon: <UserCheck className="w-4 h-4" /> },
    { id: 'users', label: 'Users', badge: users.length, icon: <Users className="w-4 h-4" /> },
    { id: 'packages', label: 'Packages', badge: packages.length, icon: <Package className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="System configuration"
        description="Manage routing snapshots, public holidays, officer leave alternates, users, and packages"
      />

      {error && (
        <div role="alert" className="p-3.5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-[var(--color-signal-red)] rounded-[var(--radius-control)] text-sm">
          {error}
        </div>
      )}

      <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden">
        <Tabs tabs={tabItems} activeId={tab} onChange={(id) => setTab(id as any)} />

        <div className="p-5 md:p-6 space-y-5">
          {/* Routing Tab */}
          {tab === 'routing' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E8CF7C] border-l-4 border-l-[var(--color-lane-yellow)] text-sm text-[#6E5000] flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" />
                <span>Changes apply to new grievances only. Existing grievances keep their creation-time officer snapshot.</span>
              </div>

              <DataTable
                headers={[
                  { key: 'pkg', label: 'Package' },
                  { key: 'cat', label: 'Category' },
                  { key: 'l1', label: 'Level 1 officer' },
                  { key: 'l2', label: 'Level 2 officer' },
                  { key: 'l3', label: 'Level 3 officer' },
                ]}
              >
                {routing.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--color-road)]/60">
                    <td className="px-4 py-2.5 font-display font-semibold">{r.package_code}</td>
                    <td className="px-4 py-2.5 text-[var(--color-asphalt)]">{r.category_name}</td>
                    <td className="px-4 py-2">
                      <Select
                        aria-label={`L1 officer for ${r.package_code} ${r.category_name}`}
                        value={r.l1_officer_id}
                        onChange={(e) => handleInlineRoutingUpdate(r, 'l1_officer_id', Number(e.target.value))}
                        className="py-1 text-xs"
                      >
                        {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                      </Select>
                    </td>
                    <td className="px-4 py-2">
                      <Select
                        aria-label={`L2 officer for ${r.package_code} ${r.category_name}`}
                        value={r.l2_officer_id}
                        onChange={(e) => handleInlineRoutingUpdate(r, 'l2_officer_id', Number(e.target.value))}
                        className="py-1 text-xs"
                      >
                        {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                      </Select>
                    </td>
                    <td className="px-4 py-2">
                      <Select
                        aria-label={`L3 officer for ${r.package_code} ${r.category_name}`}
                        value={r.l3_officer_id}
                        onChange={(e) => handleInlineRoutingUpdate(r, 'l3_officer_id', Number(e.target.value))}
                        className="py-1 text-xs"
                      >
                        {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                      </Select>
                    </td>
                  </tr>
                ))}
              </DataTable>

              <form onSubmit={handleSaveRouting} className="p-4 bg-[var(--color-road)] border border-[var(--color-border)] rounded-[var(--radius-control)] grid sm:grid-cols-6 gap-3 items-end">
                <Select label="Package" required value={rPkg} onChange={(e) => setRPkg(e.target.value)}>
                  <option value="">Select</option>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
                </Select>
                <Select label="Category" required value={rCat} onChange={(e) => setRCat(e.target.value)}>
                  <option value="">Select</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                <Select label="L1 officer" required value={rL1} onChange={(e) => setRL1(e.target.value)}>
                  <option value="">Select</option>
                  {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                </Select>
                <Select label="L2 officer" required value={rL2} onChange={(e) => setRL2(e.target.value)}>
                  <option value="">Select</option>
                  {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                </Select>
                <Select label="L3 officer" required value={rL3} onChange={(e) => setRL3(e.target.value)}>
                  <option value="">Select</option>
                  {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                </Select>
                <Button type="submit" variant="primary" loading={busy}>
                  Save routing
                </Button>
              </form>
            </div>
          )}

          {/* Holidays Tab */}
          {tab === 'holidays' && (
            <div className="space-y-5">
              <form onSubmit={handlePreviewHoliday} className="p-4 bg-[var(--color-road)] border border-[var(--color-border)] rounded-[var(--radius-control)] flex flex-wrap gap-3 items-end">
                <div className="w-44">
                  <Input label="Date (IST)" type="date" required value={hDate} onChange={(e) => setHDate(e.target.value)} />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <Input label="Holiday name" required placeholder="e.g., State Foundation Day" value={hName} onChange={(e) => setHName(e.target.value)} />
                </div>
                <Button type="submit" variant="primary" loading={busy}>
                  Preview deadline impact
                </Button>
              </form>

              <DataTable
                headers={[
                  { key: 'date', label: 'Date (IST)' },
                  { key: 'name', label: 'Holiday name' },
                  { key: 'act', label: 'Action', align: 'right' },
                ]}
              >
                {holidays.map((h) => (
                  <tr key={h.id} className="hover:bg-[var(--color-road)]/60">
                    <td className="px-4 py-3 font-display font-semibold tabular-nums">{String(h.date).slice(0, 10)}</td>
                    <td className="px-4 py-3">{h.name}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="w-3.5 h-3.5 text-[var(--color-signal-red)]" />}
                        onClick={() => handleDeleteHoliday(h.id)}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}

          {/* Leave Tab (Variant D) */}
          {tab === 'leave' && (
            <div className="space-y-5">
              <form onSubmit={handleAddLeave} className="p-4 bg-[var(--color-road)] border border-[var(--color-border)] rounded-[var(--radius-control)] grid sm:grid-cols-6 gap-3 items-end">
                <Select label="Officer" required value={lOfficer} onChange={(e) => setLOfficer(e.target.value)}>
                  <option value="">Select</option>
                  {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                </Select>
                <Select label="Acting alternate" required value={lAlt} onChange={(e) => setLAlt(e.target.value)}>
                  <option value="">Select</option>
                  {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                </Select>
                <Input label="From date" type="date" required value={lFrom} onChange={(e) => setLFrom(e.target.value)} />
                <Input label="To date" type="date" required value={lTo} onChange={(e) => setLTo(e.target.value)} />
                <Input label="Reason" placeholder="Annual / medical" value={lReason} onChange={(e) => setLReason(e.target.value)} />
                <Button type="submit" variant="primary" loading={busy}>
                  Add leave
                </Button>
              </form>

              <DataTable
                headers={[
                  { key: 'off', label: 'Officer on leave' },
                  { key: 'alt', label: 'Acting alternate' },
                  { key: 'from', label: 'From' },
                  { key: 'to', label: 'To' },
                  { key: 'reason', label: 'Reason' },
                ]}
              >
                {leaves.map((l) => (
                  <tr key={l.id} className="hover:bg-[var(--color-road)]/60">
                    <td className="px-4 py-3 font-medium">{l.officer_name}</td>
                    <td className="px-4 py-3 font-medium text-[var(--color-sign-green)]">{l.alternate_name}</td>
                    <td className="px-4 py-3 tabular-nums">{String(l.from_date).slice(0, 10)}</td>
                    <td className="px-4 py-3 tabular-nums">{String(l.to_date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">{l.reason || '-'}</td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}

          {/* Users Tab */}
          {tab === 'users' && (
            <div className="space-y-5">
              <form onSubmit={handleAddUser} className="p-4 bg-[var(--color-road)] border border-[var(--color-border)] rounded-[var(--radius-control)] grid sm:grid-cols-6 gap-3 items-end">
                <Input label="Full name" required value={uName} onChange={(e) => setUName(e.target.value)} />
                <Input label="Email" type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} />
                <Input label="Password" required value={uPass} onChange={(e) => setUPass(e.target.value)} />
                <Select label="Role" value={uRole} onChange={(e) => setURole(e.target.value)}>
                  {['CONTRACTOR', 'OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </Select>
                <Select label="Company" value={uComp} onChange={(e) => setUComp(e.target.value)} disabled={uRole !== 'CONTRACTOR'}>
                  <option value="">None</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                <Button type="submit" variant="primary" icon={<Plus className="w-4 h-4" />} loading={busy}>
                  Add user
                </Button>
              </form>

              <DataTable
                headers={[
                  { key: 'name', label: 'Full name' },
                  { key: 'email', label: 'Email' },
                  { key: 'role', label: 'Role' },
                  { key: 'comp', label: 'Company' },
                ]}
              >
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[var(--color-road)]/60">
                    <td className="px-4 py-3 font-medium">{u.full_name}</td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">{u.email}</td>
                    <td className="px-4 py-3 font-medium">{u.role}</td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">{u.company_name || '-'}</td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}

          {/* Packages Tab */}
          {tab === 'packages' && (
            <div className="space-y-5">
              <form onSubmit={handleAddPackage} className="p-4 bg-[var(--color-road)] border border-[var(--color-border)] rounded-[var(--radius-control)] flex flex-wrap gap-3 items-end">
                <div className="w-40">
                  <Input label="Code" required placeholder="PKG3" value={pCode} onChange={(e) => setPCode(e.target.value)} />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <Input label="Package name" required placeholder="NH-66 Corridor Extension" value={pName} onChange={(e) => setPName(e.target.value)} />
                </div>
                <Button type="submit" variant="primary" loading={busy}>
                  Add package
                </Button>
              </form>

              <DataTable
                headers={[
                  { key: 'code', label: 'Code' },
                  { key: 'name', label: 'Package name' },
                  { key: 'desc', label: 'Description' },
                ]}
              >
                {packages.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--color-road)]/60">
                    <td className="px-4 py-3 font-display font-semibold">{p.code}</td>
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">{p.description || '-'}</td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </div>
      </div>

      {/* S7 Holiday Impact Preview Dialog */}
      <Dialog
        open={hDialogOpen && !!hPreview}
        title="Holiday impact preview"
        onClose={() => setHDialogOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setHDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} onClick={handleSaveHoliday}>
              Confirm and save holiday
            </Button>
          </>
        }
      >
        {hPreview && (
          <div className="space-y-4">
            <div className="text-sm text-[var(--color-asphalt)]">
              Adding <strong>{hPreview.name}</strong> on <strong className="tabular-nums">{hPreview.holiday_date}</strong>:
            </div>

            {hPreview.is_already_non_working ? (
              <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-road)] border border-[var(--color-border)] text-sm text-[var(--color-muted)]">
                {hPreview.reason}
              </div>
            ) : (
              <>
                <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E8CF7C] text-sm font-medium text-[#6E5000]">
                  This will move the deadline of {hPreview.affected_count} open grievance(s).
                </div>

                {hPreview.affected_grievances?.length > 0 && (
                  <DataTable
                    headers={[
                      { key: 'grv', label: 'Grievance' },
                      { key: 'old', label: 'Before' },
                      { key: 'new', label: 'After' },
                    ]}
                  >
                    {hPreview.affected_grievances.map((a: any) => (
                      <tr key={a.grievance_id}>
                        <td className="px-3 py-2 font-display font-semibold tabular-nums">{a.grv_number}</td>
                        <td className="px-3 py-2 text-xs text-[var(--color-muted)] tabular-nums">{formatISTBanner(a.old_deadline)}</td>
                        <td className="px-3 py-2 text-xs font-semibold text-[var(--color-sign-green)] tabular-nums">{formatISTBanner(a.new_deadline)}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
};
