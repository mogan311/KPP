'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatDateIN, formatGrams, formatINR } from '@/lib/format';

interface MaterialType {
  id: string;
  code: string;
  name: string;
  category: string;
  reorder_level_grams: number;
}

interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
}

interface Batch {
  id: string;
  batch_number: string;
  received_qty_grams: number;
  available_qty_grams: number;
  purchase_cost_inr: number;
  unit_cost_per_gram_inr: number;
  received_date: string;
  supplier_invoice_no: string | null;
  material_type?: { name: string; code: string };
  supplier?: { name: string };
}

interface Movement {
  id: string;
  movement_type: string;
  quantity_delta_grams: number;
  value_delta_inr: number;
  notes: string | null;
  created_at: string;
  batch?: { batch_number: string };
  material_type?: { name: string };
}

export default function RawMaterialsPage() {
  const [types, setTypes] = useState<MaterialType[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [msg, setMsg] = useState('');

  // Material type form
  const [mtCode, setMtCode] = useState('');
  const [mtName, setMtName] = useState('');
  const [mtCat, setMtCat] = useState<'silk_yarn' | 'zari' | 'cotton_yarn' | 'dye' | 'consumable' | 'other'>('silk_yarn');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supGstin, setSupGstin] = useState('');

  // Inward batch form
  const [batchMatId, setBatchMatId] = useState('');
  const [batchSupId, setBatchSupId] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [batchQty, setBatchQty] = useState(5000);
  const [batchCost, setBatchCost] = useState(25000);
  const [batchInv, setBatchInv] = useState('');
  const [batchDate, setBatchDate] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/raw-materials', { cache: 'no-store' });
    if (!res.ok) return;
    const d = await res.json();
    setTypes(d.materialTypes ?? []);
    setSuppliers(d.suppliers ?? []);
    setBatches(d.batches ?? []);
    setMovements(d.movements ?? []);
    if (!batchMatId && d.materialTypes?.[0]?.id) setBatchMatId(d.materialTypes[0].id);
    if (!batchSupId && d.suppliers?.[0]?.id) setBatchSupId(d.suppliers[0].id);
  }, [batchMatId, batchSupId]);

  useEffect(() => {
    load();
  }, [load]);

  const postAction = async (payload: Record<string, unknown>, successText: string) => {
    setMsg('');
    const res = await fetch('/api/admin/raw-materials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return false;
    }
    setMsg(successText);
    await load();
    return true;
  };

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Raw Materials &amp; Inward Batches</h1>
        <p style={{ color: 'var(--muted)', margin: 0 }}>
          Record yarn, silk, and zari batches by supplier with immutable inward, issue, and return movement tracking.
        </p>
        {msg && <p style={{ color: 'var(--wine)', fontWeight: 600, marginTop: 10 }}>{msg}</p>}
      </div>

      {/* Record Inward Batch */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
          1. Record Purchase / Inward Batch
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postAction(
              {
                action: 'record_batch',
                material_type_id: batchMatId,
                supplier_id: batchSupId || null,
                batch_number: batchNo,
                received_qty_grams: batchQty,
                purchase_cost_inr: batchCost,
                supplier_invoice_no: batchInv || null,
                received_date: batchDate
              },
              `Recorded batch ${batchNo} (${formatGrams(batchQty)}).`
            );
            if (ok) {
              setBatchNo('');
              setBatchInv('');
            }
          }}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}
        >
          <label className="kpp-label">
            Material Type *
            <select className="kpp-select" required value={batchMatId} onChange={(e) => setBatchMatId(e.target.value)}>
              <option value="">-- Select Material --</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>{t.code} — {t.name}</option>
              ))}
            </select>
          </label>
          <label className="kpp-label">
            Supplier
            <select className="kpp-select" value={batchSupId} onChange={(e) => setBatchSupId(e.target.value)}>
              <option value="">-- Optional Supplier --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="kpp-label">
            Batch Number *
            <input className="kpp-input" required value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="e.g. SILK-2026-01" />
          </label>
          <label className="kpp-label">
            Received Weight (grams) *
            <input className="kpp-input" type="number" min={1} step={0.1} required value={batchQty} onChange={(e) => setBatchQty(Number(e.target.value))} />
          </label>
          <label className="kpp-label">
            Purchase Cost (INR) *
            <input className="kpp-input" type="number" min={0} step={0.01} required value={batchCost} onChange={(e) => setBatchCost(Number(e.target.value))} />
          </label>
          <label className="kpp-label">
            Supplier Invoice Ref
            <input className="kpp-input" value={batchInv} onChange={(e) => setBatchInv(e.target.value)} />
          </label>
          <label className="kpp-label">
            Received Date *
            <input className="kpp-input" type="date" required value={batchDate} onChange={(e) => setBatchDate(e.target.value)} />
          </label>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button type="submit" className="kpp-btn" style={{ width: '100%' }}>Record Inward Batch</button>
          </div>
        </form>
      </section>

      {/* Setup Material Types & Suppliers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <section className="kpp-card">
          <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Add Material Type</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postAction(
                { action: 'create_material_type', code: mtCode, name: mtName, category: mtCat },
                `Added material type "${mtName}".`
              );
              if (ok) {
                setMtCode('');
                setMtName('');
              }
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <input className="kpp-input" placeholder="Code (e.g. MULBERRY-22D)" required value={mtCode} onChange={(e) => setMtCode(e.target.value)} />
            <input className="kpp-input" placeholder="Material Name (e.g. Pure Mulberry Warp Silk)" required value={mtName} onChange={(e) => setMtName(e.target.value)} />
            <select className="kpp-select" value={mtCat} onChange={(e) => setMtCat(e.target.value as typeof mtCat)}>
              <option value="silk_yarn">Silk Yarn</option>
              <option value="zari">Zari Thread</option>
              <option value="cotton_yarn">Cotton Yarn</option>
              <option value="dye">Dye / Chemical</option>
              <option value="consumable">Consumable</option>
              <option value="other">Other</option>
            </select>
            <button type="submit" className="kpp-btn">Create Material Type</button>
          </form>
        </section>

        <section className="kpp-card">
          <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Add Supplier</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postAction(
                { action: 'create_supplier', name: supName, phone: supPhone || null, gstin: supGstin || null },
                `Added supplier "${supName}".`
              );
              if (ok) {
                setSupName('');
                setSupPhone('');
                setSupGstin('');
              }
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <input className="kpp-input" placeholder="Supplier Name" required value={supName} onChange={(e) => setSupName(e.target.value)} />
            <input className="kpp-input" placeholder="Phone" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} />
            <input className="kpp-input" placeholder="GSTIN (Optional)" value={supGstin} onChange={(e) => setSupGstin(e.target.value.toUpperCase())} />
            <button type="submit" className="kpp-btn">Add Supplier</button>
          </form>
        </section>
      </div>

      {/* Batches Table */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>Active Batches</h2>
        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Batch #</th>
                <th>Material</th>
                <th>Supplier</th>
                <th>Received</th>
                <th>Available</th>
                <th>Total Cost</th>
                <th>Cost / g</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.batch_number}</strong></td>
                  <td>{b.material_type?.name || '—'}</td>
                  <td>{b.supplier?.name || '—'}</td>
                  <td>{formatGrams(b.received_qty_grams)}</td>
                  <td><strong style={{ color: b.available_qty_grams <= 0 ? 'var(--danger)' : 'var(--success)' }}>{formatGrams(b.available_qty_grams)}</strong></td>
                  <td>{formatINR(b.purchase_cost_inr, 2)}</td>
                  <td>{formatINR(b.unit_cost_per_gram_inr, 2)}</td>
                  <td>{formatDateIN(b.received_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Movement Ledger */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>Raw Material Movement Ledger</h2>
        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Batch</th>
                <th>Material</th>
                <th>Type</th>
                <th>Delta (g)</th>
                <th>Value</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateIN(m.created_at)}</td>
                  <td>{m.batch?.batch_number || '—'}</td>
                  <td>{m.material_type?.name || '—'}</td>
                  <td><span className="kpp-badge">{m.movement_type}</span></td>
                  <td style={{ color: m.quantity_delta_grams < 0 ? 'var(--danger)' : 'var(--success)', fontWeight: 700 }}>
                    {m.quantity_delta_grams > 0 ? `+${m.quantity_delta_grams}` : m.quantity_delta_grams} g
                  </td>
                  <td>{formatINR(m.value_delta_inr, 2)}</td>
                  <td>{m.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
