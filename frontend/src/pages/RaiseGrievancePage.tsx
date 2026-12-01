import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, Zap, Upload, X, Paperclip } from 'lucide-react';
import api, { formatISTBanner, formatINR } from '../api';
import { Button, Input, Select, Textarea, PageHeader, useToast } from '../components/ui';

export const RaiseGrievancePage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [packages, setPackages] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  const [packageId, setPackageId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = useState<any[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/lookups/packages'), api.get('/lookups/categories')]).then(([p, c]) => {
      setPackages(p.data);
      setCategories(c.data);
      if (p.data[0]) setPackageId(String(p.data[0].id));
      if (c.data[0]) setCategoryId(String(c.data[0].id));
    });
  }, []);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!packageId) errs.packageId = 'Select a road package.';
    if (!categoryId) errs.categoryId = 'Select a grievance category.';
    if (!subject.trim() || subject.trim().length < 5) {
      errs.subject = 'Enter a concise subject (at least 5 characters).';
    }
    if (!description.trim() || description.trim().length < 10) {
      errs.description = 'Describe what is blocked (at least 10 characters).';
    }
    if (amountInr && Number(amountInr) < 0) {
      errs.amountInr = 'Amount cannot be negative.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submitGrievance = async (force = false, linkedId?: number) => {
    if (!validate()) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/grievances', {
        package_id: Number(packageId),
        category_id: Number(categoryId),
        subject: subject.trim(),
        description: description.trim(),
        amount_inr: amountInr ? Number(amountInr) : null,
        reference_number: referenceNumber.trim() || undefined,
        force,
        linked_grievance_id: linkedId || null,
      });

      if (res.data.duplicate_warning) {
        setDuplicates(res.data.matches);
        setSubmitting(false);
        return;
      }

      const createdId = res.data.id;
      if (file && createdId) {
        const formData = new FormData();
        formData.append('file', file);
        await api.post(`/grievances/${createdId}/attachments`, formData);
      }

      showToast(`Grievance ${res.data.grv_number} raised`, 'success');
      navigate(`/grievances/${createdId}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitGrievance(false);
  };

  const isFastTrack = amountInr && Number(amountInr) > 2500000;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Raise a grievance"
        description="Submissions after 18:00 IST start SLA counting at 09:30 IST on the next working day"
      />

      {error && (
        <div role="alert" className="p-3.5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-[var(--color-signal-red)] rounded-[var(--radius-control)] text-sm">
          {error}
        </div>
      )}

      {/* Inline Duplicate Warning Panel */}
      {duplicates && duplicates.length > 0 && (
        <div className="p-5 bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] border-l-4 border-l-[var(--color-lane-yellow)] rounded-[var(--radius-panel)] space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-semibold text-[#6E5000]">
            <AlertTriangle className="w-5 h-5" />
            Similar grievance found within the last 30 days
          </div>
          <p className="text-sm text-[#6E5000]">
            Your company already has grievance(s) under this package and category with a matching subject. Link to an existing record or create an independent grievance.
          </p>
          <div className="space-y-2">
            {duplicates.map((d) => (
              <div
                key={d.id}
                className="bg-[var(--color-paper)] p-3.5 rounded-[var(--radius-control)] border border-[#E8CF7C] flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <Link to={`/grievances/${d.id}`} className="font-display font-semibold text-sm text-[var(--color-sign-green)] hover:underline tabular-nums">
                    {d.grv_number}
                  </Link>
                  <div className="text-sm font-medium text-[var(--color-asphalt)]">{d.subject}</div>
                  <div className="text-xs text-[var(--color-muted)] tabular-nums mt-0.5">
                    Status: {d.status} · Submitted {formatISTBanner(d.submitted_at)} · {Math.round(Number(d.score) * 100)}% subject match
                  </div>
                </div>
                <Button size="sm" variant="primary" onClick={() => submitGrievance(true, d.id)}>
                  Link to this one
                </Button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" onClick={() => submitGrievance(true)}>
              Create anyway
            </Button>
            <Button variant="ghost" onClick={() => setDuplicates(null)}>
              Edit subject
            </Button>
          </div>
        </div>
      )}

      {/* Two-column grouped form */}
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 columns: Classification & Issue Description */}
        <div className="lg:col-span-2 bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-6 space-y-5">
          <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)] border-b border-[var(--color-border)] pb-3">
            Package and grievance details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Road package"
              required
              value={packageId}
              error={fieldErrors.packageId}
              onChange={(e) => setPackageId(e.target.value)}
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </Select>

            <Select
              label="Category"
              required
              value={categoryId}
              error={fieldErrors.categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Subject"
            required
            placeholder="e.g., Delay in certification of IPC Bill No. 14"
            value={subject}
            error={fieldErrors.subject}
            helper="Used to detect duplicate grievances raised in the past 30 days."
            onChange={(e) => setSubject(e.target.value)}
          />

          <Textarea
            label="Detailed description"
            required
            rows={5}
            placeholder="Describe the site hindrance, unpaid bill, or pending inspection and its impact on schedule..."
            value={description}
            error={fieldErrors.description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Right column: Financial, Reference & Attachments */}
        <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-6 space-y-5">
          <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)] border-b border-[var(--color-border)] pb-3">
            Value and supporting files
          </h2>

          <div className="space-y-2">
            <Input
              label="Claim amount (INR, optional)"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g., 2500000"
              value={amountInr}
              error={fieldErrors.amountInr}
              helper={
                amountInr
                  ? `Formatted: ${formatINR(amountInr)} (above ₹25,00,000 routes directly to Level 2)`
                  : 'Claims over ₹25,00,000 skip Level 1 automatically.'
              }
              onChange={(e) => setAmountInr(e.target.value)}
            />

            {isFastTrack && (
              <div className="p-2.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] text-xs font-medium text-[#6E5000] flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                Fast-tracked directly to Level 2 (over ₹25 lakh)
              </div>
            )}
          </div>

          <Input
            label="Bill or RFI reference"
            placeholder="e.g., IPC-14 or RFI-102"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
          />

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--color-asphalt)]">Attachment (optional)</span>
            <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-5 border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)] bg-[var(--color-road)]/50 hover:bg-[var(--color-road)] text-xs text-[var(--color-muted)] cursor-pointer transition-colors">
              <Upload className="w-5 h-5 text-[var(--color-sign-green)]" />
              <span className="font-medium text-[var(--color-asphalt)]">Select PDF, image, or sheet</span>
              <span>Visible to assigned officers</span>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>

            {file && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-sign-green-soft)] border border-[#B7DBCF] text-xs text-[var(--color-sign-green)] font-medium max-w-full">
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label="Remove attachment"
                  onClick={() => setFile(null)}
                  className="hover:text-[var(--color-asphalt)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--color-border)] flex flex-col gap-2">
            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              Submit grievance
            </Button>
            <Button type="button" variant="secondary" onClick={() => navigate('/grievances')} className="w-full">
              Cancel
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
