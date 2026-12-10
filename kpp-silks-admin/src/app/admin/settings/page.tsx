'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { INDIAN_STATES } from '@/lib/constants';
import { formatDateIN } from '@/lib/format';
import type { AdminMember, BusinessSettings } from '@/lib/types';

interface AuditRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  after_data: unknown;
  created_at: string;
}

export default function SettingsAndAuditPage() {
  const [biz, setBiz] = useState<BusinessSettings | null>(null);
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [msg, setMsg] = useState('');

  // Invite / Role form
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('read_only');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/settings', { cache: 'no-store' });
    if (!res.ok) return;
    const d = await res.json();
    setBiz(d.business ?? null);
    setMembers(d.members ?? []);
    setAuditLogs(d.auditLogs ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!biz) return;
    setMsg('');
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_business',
        legal_name: biz.legal_name,
        trade_name: biz.trade_name,
        address_line1: biz.address_line1,
        address_line2: biz.address_line2,
        city: biz.city,
        state: biz.state,
        state_code: biz.state_code,
        pincode: biz.pincode,
        gstin: biz.gstin,
        pan: biz.pan,
        phone: biz.phone,
        email: biz.email,
        website: biz.website,
        wastage_tolerance_pct: Number(biz.wastage_tolerance_pct),
        is_verified_for_production: biz.is_verified_for_production
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg('Business & Tax identity settings updated.');
    await load();
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert_member',
        email: staffEmail,
        full_name: staffName || null,
        role: staffRole,
        is_active: true
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Role assignment failed: ${data.error}`);
      return;
    }
    setMsg(`Assigned role "${staffRole}" to ${staffEmail}.`);
    setStaffEmail('');
    setStaffName('');
    await load();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Business Settings, Staff Roles &amp; Audit Log</h1>
        {msg && <p style={{ color: 'var(--wine)', fontWeight: 700, marginBottom: 0 }}>{msg}</p>}
      </div>

      {/* Business & Seller Tax Identity */}
      {biz && (
        <section className="kpp-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Seller &amp; Tax Verification Profile</h2>
              <small style={{ color: 'var(--muted)' }}>
                Centralized seller identity used on all online &amp; POS invoices. Legacy Kilpattu values start as provisional until verified.
              </small>
            </div>
            <span className={`kpp-badge ${biz.is_verified_for_production ? 'kpp-badge-success' : 'kpp-badge-warning'}`}>
              {biz.is_verified_for_production ? 'Verified for Production' : 'Provisional — Verify Before Production'}
            </span>
          </div>

          <form onSubmit={handleSaveBusiness} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
            <label className="kpp-label">Legal Name *<input className="kpp-input" required value={biz.legal_name} onChange={(e) => setBiz({ ...biz, legal_name: e.target.value })} /></label>
            <label className="kpp-label">Trade Name *<input className="kpp-input" required value={biz.trade_name} onChange={(e) => setBiz({ ...biz, trade_name: e.target.value })} /></label>
            <label className="kpp-label">GSTIN (15-char) *<input className="kpp-input" minLength={15} maxLength={15} required value={biz.gstin} onChange={(e) => setBiz({ ...biz, gstin: e.target.value.toUpperCase() })} /></label>
            <label className="kpp-label">Address Line 1 *<input className="kpp-input" required value={biz.address_line1} onChange={(e) => setBiz({ ...biz, address_line1: e.target.value })} /></label>
            <label className="kpp-label">Address Line 2<input className="kpp-input" value={biz.address_line2 || ''} onChange={(e) => setBiz({ ...biz, address_line2: e.target.value })} /></label>
            <label className="kpp-label">City *<input className="kpp-input" required value={biz.city} onChange={(e) => setBiz({ ...biz, city: e.target.value })} /></label>
            <label className="kpp-label">
              State *
              <select
                className="kpp-select"
                value={biz.state}
                onChange={(e) => {
                  const found = INDIAN_STATES.find((s) => s.name === e.target.value);
                  setBiz({ ...biz, state: e.target.value, state_code: found?.code || biz.state_code });
                }}
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.name}>{s.name} ({s.code})</option>
                ))}
              </select>
            </label>
            <label className="kpp-label">Pincode *<input className="kpp-input" required value={biz.pincode} onChange={(e) => setBiz({ ...biz, pincode: e.target.value })} /></label>
            <label className="kpp-label">Phone<input className="kpp-input" value={biz.phone || ''} onChange={(e) => setBiz({ ...biz, phone: e.target.value })} /></label>
            <label className="kpp-label">Wastage Tolerance (%)<input className="kpp-input" type="number" step={0.1} min={0} max={50} value={biz.wastage_tolerance_pct} onChange={(e) => setBiz({ ...biz, wastage_tolerance_pct: Number(e.target.value) })} /></label>
            <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--wine)' }}>
              <input
                type="checkbox"
                checked={biz.is_verified_for_production}
                onChange={(e) => setBiz({ ...biz, is_verified_for_production: e.target.checked })}
              />
              Confirm legal name, address, and GSTIN are verified for production billing
            </label>
            <div>
              <button type="submit" className="kpp-btn">Save Business Settings</button>
            </div>
          </form>
        </section>
      )}

      {/* Owner-Only Staff RBAC Management */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Admin Staff &amp; Role Permissions</h2>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Only Owners can grant or modify ERP staff roles. Customer sign-ups are isolated and never receive entries in <code>kpp_admin_members</code>.
        </p>

        <form onSubmit={handleAssignRole} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="kpp-input" style={{ flex: '1 1 200px', minWidth: 0 }} type="email" required placeholder="Existing Auth User Email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} />
          <input className="kpp-input" style={{ flex: '1 1 160px', minWidth: 0 }} placeholder="Full Name" value={staffName} onChange={(e) => setStaffName(e.target.value)} />
          <select className="kpp-select" style={{ flex: '1 1 180px', minWidth: 0 }} value={staffRole} onChange={(e) => setStaffRole(e.target.value)}>
            <option value="owner">Owner</option>
            <option value="administrator">Administrator</option>
            <option value="inventory_manager">Inventory Manager</option>
            <option value="production_manager">Production Manager</option>
            <option value="billing_staff">Billing Staff</option>
            <option value="accountant">Accountant</option>
            <option value="read_only">Read-Only Staff</option>
          </select>
          <button type="submit" className="kpp-btn">Grant / Update Role</button>
        </form>

        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Role</th>
                <th>Active</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.email}</strong></td>
                  <td>{m.full_name || '—'}</td>
                  <td><span className="kpp-badge">{m.role}</span></td>
                  <td>{m.is_active ? 'Yes' : 'No'}</td>
                  <td>{formatDateIN(m.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Audit Log */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Audit Trail</h2>
        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.created_at).toLocaleString('en-IN')}</td>
                  <td>{log.actor_email || 'System'} <small style={{ color: 'var(--muted)' }}>({log.actor_role || 'rpc'})</small></td>
                  <td><span className="kpp-badge">{log.action}</span></td>
                  <td>{log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)})` : ''}</td>
                  <td style={{ maxWidth: 360, fontSize: 11, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {JSON.stringify(log.after_data || {})}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
