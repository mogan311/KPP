'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, RotateCcw } from 'lucide-react';
import { NumericInput } from '@/components/NumericInput';
import { ESSENTIAL_COLORS } from '@/lib/constants';
import { formatDateIN, formatINR, formatMeasure } from '@/lib/format';

interface MaterialType {
  id: string;
  code: string;
  name: string;
  category: string;
  unit_type?: 'kg' | 'units';
  color?: string;
  default_rate_inr?: number;
}

interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
}

interface InventorySummaryRow {
  key: string;
  material_type_id: string;
  material_name: string;
  category: string;
  color: string;
  unit_type: 'kg' | 'units';
  in_stock_qty: number;
  total_received_qty: number;
  out_with_workers_qty: number;
  avg_rate_inr: number;
  stock_value_inr: number;
}

interface InventoryTotals {
  in_stock_kg: number;
  in_stock_units: number;
  in_stock_value_inr: number;
  out_with_workers_kg: number;
  out_with_workers_units: number;
  sarees_received_inside: number;
}

interface Batch {
  id: string;
  batch_number: string;
  color?: string;
  unit_type?: 'kg' | 'units';
  rate_per_unit_inr?: number;
  received_qty?: number;
  available_qty?: number;
  received_qty_grams: number;
  available_qty_grams: number;
  purchase_cost_inr: number;
  received_date: string;
  supplier_invoice_no: string | null;
  material_type?: { name: string; code: string; unit_type?: string };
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

const COLOR_PRESETS = ['No Color / Standard', ...ESSENTIAL_COLORS.map((c) => c.name), 'Custom Color...'];

export default function RawMaterialsPage() {
  const [types, setTypes] = useState<MaterialType[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventorySummary, setInventorySummary] = useState<InventorySummaryRow[]>([]);
  const [totals, setTotals] = useState<InventoryTotals>({
    in_stock_kg: 0,
    in_stock_units: 0,
    in_stock_value_inr: 0,
    out_with_workers_kg: 0,
    out_with_workers_units: 0,
    sarees_received_inside: 0
  });
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Mode & Add Stock Form
  const [entryMode, setEntryMode] = useState<'new' | 'existing'>('new');
  const [selectedExistingTypeId, setSelectedExistingTypeId] = useState('');
  const [matName, setMatName] = useState('');
  const [matCategory, setMatCategory] = useState<'silk_yarn' | 'zari' | 'cotton_yarn' | 'dye' | 'consumable' | 'other'>('silk_yarn');
  const [unitType, setUnitType] = useState<'kg' | 'units'>('kg');
  const [colorChoice, setColorChoice] = useState<string>('No Color / Standard');
  const [customColor, setCustomColor] = useState<string>('');
  const [qty, setQty] = useState<number>(0);
  const [ratePerUnit, setRatePerUnit] = useState<number>(0);
  const [supplierId, setSupplierId] = useState<string>('');
  const [invoiceRef, setInvoiceRef] = useState<string>('');
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // Quick Supplier Form
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supGstin, setSupGstin] = useState('');

  // History Tabs
  const [historyTab, setHistoryTab] = useState<'batches' | 'movements'>('batches');
  const [searchFilter, setSearchFilter] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/raw-materials', { cache: 'no-store' });
    if (!res.ok) return;
    const d = await res.json();
    setTypes(d.materialTypes ?? []);
    setSuppliers(d.suppliers ?? []);
    setInventorySummary(d.inventorySummary ?? []);
    if (d.totals) setTotals(d.totals);
    setBatches(d.batches ?? []);
    setMovements(d.movements ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const effectiveColor = useMemo(() => {
    if (colorChoice === 'No Color / Standard') return '';
    if (colorChoice === 'Custom Color...') return customColor.trim();
    return colorChoice.trim();
  }, [colorChoice, customColor]);

  const calculatedTotal = useMemo(() => {
    const total = (Number(qty) || 0) * (Number(ratePerUnit) || 0);
    return Math.round(total * 100) / 100;
  }, [qty, ratePerUnit]);

  const applyColorValue = (rawColor: string) => {
    const clean = (rawColor || '').trim();
    if (!clean) {
      setColorChoice('No Color / Standard');
      setCustomColor('');
      return;
    }
    const preset = ESSENTIAL_COLORS.find((c) => c.name.toLowerCase() === clean.toLowerCase());
    if (preset) {
      setColorChoice(preset.name);
      setCustomColor('');
    } else {
      setColorChoice('Custom Color...');
      setCustomColor(clean);
    }
  };

  const handleSelectExistingType = (typeId: string) => {
    setSelectedExistingTypeId(typeId);
    const found = types.find((t) => t.id === typeId);
    if (!found) return;
    setMatName(found.name);
    setMatCategory((found.category as typeof matCategory) || 'silk_yarn');
    setUnitType(found.unit_type === 'units' ? 'units' : 'kg');
    if (Number(found.default_rate_inr || 0) > 0) {
      setRatePerUnit(Number(found.default_rate_inr));
    }
  };

  const handleAddMoreFromRow = (row: InventorySummaryRow) => {
    setEntryMode('existing');
    setSelectedExistingTypeId(row.material_type_id);
    setMatName(row.material_name);
    setMatCategory((row.category as typeof matCategory) || 'silk_yarn');
    setUnitType(row.unit_type);
    applyColorValue(row.color);
    setRatePerUnit(row.avg_rate_inr || 0);
    setQty(0);
    setMsg(`Adding more stock for "${row.material_name}"${row.color ? ` (${row.color})` : ''}. Enter ${row.unit_type.toUpperCase()} below.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetEntryForm = () => {
    setMatName('');
    setSelectedExistingTypeId('');
    setColorChoice('No Color / Standard');
    setCustomColor('');
    setQty(0);
    setRatePerUnit(0);
    setInvoiceRef('');
    setNotes('');
  };

  const handleAddStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matName.trim()) {
      setMsg('Error: Please enter a raw material name.');
      return;
    }
    if (qty <= 0) {
      setMsg(`Error: Enter ${unitType === 'kg' ? 'KG' : 'Units'} greater than 0.`);
      return;
    }
    if (colorChoice === 'Custom Color...' && !customColor.trim()) {
      setMsg('Error: Enter the custom color name or pick Standard.');
      return;
    }

    setSaving(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/raw-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_inventory_stock',
          material_type_id: entryMode === 'existing' && selectedExistingTypeId ? selectedExistingTypeId : null,
          name: matName.trim(),
          category: matCategory,
          color: effectiveColor,
          unit_type: unitType,
          quantity: qty,
          rate_per_unit_inr: ratePerUnit,
          supplier_id: supplierId || null,
          supplier_invoice_no: invoiceRef.trim() || null,
          received_date: receivedDate,
          notes: notes.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${data.error || 'Failed to save inventory'}`);
        return;
      }

      setMsg(
        `Added ${formatMeasure(qty, unitType)} of "${matName.trim()}"${effectiveColor ? ` (${effectiveColor})` : ''} — Total ${formatINR(calculatedTotal, 2)}. Now available for Workers!`
      );
      setQty(0);
      setInvoiceRef('');
      setNotes('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/raw-materials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_supplier',
        name: supName.trim(),
        phone: supPhone.trim() || null,
        gstin: supGstin.trim().toUpperCase() || null
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setSupplierId(data.supplier.id);
    setSupName('');
    setSupPhone('');
    setSupGstin('');
    setShowSupplierForm(false);
    setMsg(`Added supplier "${data.supplier.name}".`);
    await load();
  };

  const filteredSummary = inventorySummary.filter((r) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return `${r.material_name} ${r.color} ${r.category} ${r.unit_type}`.toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
      {/* Header + Workflow Stepper Banner */}
      <div className="kpp-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <span className="kpp-badge" style={{ marginBottom: 6 }}>Step 1 of Production Flow · Store Inventory</span>
          <h1 className="font-serif" style={{ margin: '4px 0 4px', color: 'var(--wine)' }}>
            Raw Materials &amp; Store Inventory
          </h1>
          <p style={{ color: 'var(--muted)', margin: 0, maxWidth: 680 }}>
            Add raw materials in <strong>KG</strong> or <strong>Units</strong> along with color &amp; rate per KG/Unit. Stock added here immediately appears in the <strong>Workers &amp; Production</strong> dropdown.
          </p>
        </div>
        <Link
          href="/admin/workers"
          className="kpp-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', padding: '11px 18px' }}
        >
          <span>Next: Workers &amp; Assign Sarees</span>
          <ArrowRight size={16} />
        </Link>
      </div>

      {/* Live Totals Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 14 }}>
        <div className="kpp-card">
          <small style={{ color: 'var(--muted)', display: 'block' }}>Store In Stock (KG Materials)</small>
          <strong style={{ fontSize: 22, color: 'var(--success)' }}>{formatMeasure(totals.in_stock_kg, 'kg')}</strong>
        </div>
        <div className="kpp-card">
          <small style={{ color: 'var(--muted)', display: 'block' }}>Store In Stock (Unit Materials)</small>
          <strong style={{ fontSize: 22, color: 'var(--success)' }}>{formatMeasure(totals.in_stock_units, 'units')}</strong>
        </div>
        <div className="kpp-card">
          <small style={{ color: 'var(--muted)', display: 'block' }}>Out With Workers</small>
          <strong style={{ fontSize: 18, color: 'var(--wine)' }}>
            {formatMeasure(totals.out_with_workers_kg, 'kg')} · {formatMeasure(totals.out_with_workers_units, 'units')}
          </strong>
        </div>
        <div className="kpp-card">
          <small style={{ color: 'var(--muted)', display: 'block' }}>Store Stock Value</small>
          <strong style={{ fontSize: 22, color: 'var(--wine)' }}>{formatINR(totals.in_stock_value_inr, 2)}</strong>
        </div>
      </div>

      {msg && (
        <div
          className="kpp-card"
          style={{
            borderColor: msg.startsWith('Error:') ? 'var(--danger)' : 'var(--success)',
            background: msg.startsWith('Error:') ? '#fdf2f2' : '#f2fbf5',
            color: msg.startsWith('Error:') ? 'var(--danger)' : '#14532d',
            fontWeight: 600,
            padding: '12px 16px'
          }}
        >
          {msg}
        </div>
      )}

      {/* Main Inventory Create / Top-Up Card */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <div>
            <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 21 }}>
              {entryMode === 'existing' ? 'Add More KG / Units to Existing Material' : 'Create & Upload Raw Material Stock'}
            </h2>
            <small style={{ color: 'var(--muted)' }}>
              Choose KG or Units and enter Amount per KG / Unit — Total Amount is calculated automatically.
            </small>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setEntryMode('new');
                resetEntryForm();
              }}
              className={entryMode === 'new' ? 'kpp-btn' : 'kpp-btn-secondary'}
              style={{ padding: '7px 14px', borderRadius: 4, cursor: 'pointer' }}
            >
              + New Material
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryMode('existing');
                if (!selectedExistingTypeId && types[0]) {
                  handleSelectExistingType(types[0].id);
                }
              }}
              className={entryMode === 'existing' ? 'kpp-btn' : 'kpp-btn-secondary'}
              style={{ padding: '7px 14px', borderRadius: 4, cursor: 'pointer' }}
              disabled={types.length === 0}
            >
              + Add Stock to Existing Name
            </button>
          </div>
        </div>

        <form onSubmit={handleAddStockSubmit} style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 14 }}>
            {entryMode === 'existing' ? (
              <label className="kpp-label">
                Existing Raw Material Name *
                <select
                  className="kpp-select"
                  required
                  value={selectedExistingTypeId}
                  onChange={(e) => handleSelectExistingType(e.target.value)}
                >
                  <option value="">-- Choose Raw Material --</option>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({(t.unit_type || 'kg').toUpperCase()})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="kpp-label">
                Raw Material Name *
                <input
                  className="kpp-input"
                  required
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="e.g. Pure Mulberry Silk / Gold Zari"
                />
              </label>
            )}

            <label className="kpp-label">
              Measure in (KG or Units) *
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  disabled={entryMode === 'existing' && Boolean(selectedExistingTypeId)}
                  onClick={() => setUnitType('kg')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 4,
                    border: unitType === 'kg' ? '2px solid var(--wine)' : '1px solid #d5c8bb',
                    background: unitType === 'kg' ? '#f9eef0' : '#fff',
                    color: unitType === 'kg' ? 'var(--wine)' : '#3a2d2d',
                    fontWeight: unitType === 'kg' ? 700 : 500,
                    cursor: entryMode === 'existing' && selectedExistingTypeId ? 'not-allowed' : 'pointer'
                  }}
                >
                  KG
                </button>
                <button
                  type="button"
                  disabled={entryMode === 'existing' && Boolean(selectedExistingTypeId)}
                  onClick={() => setUnitType('units')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 4,
                    border: unitType === 'units' ? '2px solid var(--wine)' : '1px solid #d5c8bb',
                    background: unitType === 'units' ? '#f9eef0' : '#fff',
                    color: unitType === 'units' ? 'var(--wine)' : '#3a2d2d',
                    fontWeight: unitType === 'units' ? 700 : 500,
                    cursor: entryMode === 'existing' && selectedExistingTypeId ? 'not-allowed' : 'pointer'
                  }}
                >
                  Units
                </button>
              </div>
            </label>

            <label className="kpp-label">
              Color Classification (If Applicable)
              <select
                className="kpp-select"
                value={colorChoice}
                onChange={(e) => setColorChoice(e.target.value)}
              >
                {COLOR_PRESETS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            {colorChoice === 'Custom Color...' && (
              <label className="kpp-label">
                Enter Custom Color Name *
                <input
                  className="kpp-input"
                  required
                  value={customColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  placeholder="e.g. Temple Rani Pink"
                />
              </label>
            )}

            <label className="kpp-label">
              Category
              <select
                className="kpp-select"
                value={matCategory}
                onChange={(e) => setMatCategory(e.target.value as typeof matCategory)}
                disabled={entryMode === 'existing' && Boolean(selectedExistingTypeId)}
              >
                <option value="silk_yarn">Silk Yarn</option>
                <option value="zari">Zari Thread</option>
                <option value="cotton_yarn">Cotton Yarn</option>
                <option value="dye">Dye / Color</option>
                <option value="consumable">Consumable</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 14 }}>
            <label className="kpp-label">
              Quantity ({unitType === 'kg' ? 'KG' : 'Units'}) *
              <NumericInput
                allowDecimal={unitType === 'kg'}
                min={0}
                required
                value={qty}
                onChange={setQty}
                placeholder={unitType === 'kg' ? 'e.g. 12.5' : 'e.g. 50'}
              />
            </label>

            <label className="kpp-label">
              Amount per {unitType === 'kg' ? 'KG' : 'Unit'} (INR) *
              <NumericInput
                allowDecimal
                min={0}
                required
                value={ratePerUnit}
                onChange={setRatePerUnit}
                placeholder="e.g. 5200"
              />
            </label>

            <label className="kpp-label">
              Total Amount (Auto Calculated)
              <input
                className="kpp-input"
                readOnly
                value={formatINR(calculatedTotal, 2)}
                style={{ background: '#f7f2eb', fontWeight: 700, fontSize: 16, color: 'var(--wine)' }}
              />
            </label>

            <label className="kpp-label">
              Date *
              <input
                className="kpp-input"
                type="date"
                required
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 14, alignItems: 'end' }}>
            <label className="kpp-label">
              Supplier (Optional)
              <div style={{ display: 'flex', gap: 6 }}>
                <select className="kpp-select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} style={{ flex: 1 }}>
                  <option value="">-- Optional Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowSupplierForm((v) => !v)}
                  className="kpp-btn-secondary"
                  style={{ padding: '0 10px', borderRadius: 4, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  + New
                </button>
              </div>
            </label>

            <label className="kpp-label">
              Bill / Invoice No. (Optional)
              <input
                className="kpp-input"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                placeholder="Optional supplier bill no."
              />
            </label>

            <label className="kpp-label">
              Notes (Optional)
              <input
                className="kpp-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remark"
              />
            </label>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={saving} className="kpp-btn" style={{ flex: 1, padding: '11px 16px' }}>
                {saving
                  ? 'Saving Stock...'
                  : entryMode === 'existing'
                    ? `Add ${unitType === 'kg' ? 'KG' : 'Units'} to Store`
                    : 'Save Raw Material to Store'}
              </button>
              <button
                type="button"
                onClick={resetEntryForm}
                title="Clear Form"
                className="kpp-btn-secondary"
                style={{ padding: '0 12px', borderRadius: 4, cursor: 'pointer' }}
              >
                <RotateCcw size={15} />
              </button>
            </div>
          </div>
        </form>

        {showSupplierForm && (
          <form
            onSubmit={handleCreateSupplier}
            style={{
              marginTop: 16,
              padding: 14,
              borderRadius: 6,
              border: '1px dashed var(--wine)',
              background: '#fdfaf6',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
              gap: 10,
              alignItems: 'end'
            }}
          >
            <label className="kpp-label">
              Supplier Name *
              <input className="kpp-input" required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Supplier Name" />
            </label>
            <label className="kpp-label">
              Mobile / Phone
              <input className="kpp-input" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Mobile number" />
            </label>
            <label className="kpp-label">
              GSTIN (Optional)
              <input className="kpp-input" value={supGstin} onChange={(e) => setSupGstin(e.target.value.toUpperCase())} placeholder="GSTIN" />
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="kpp-btn" style={{ flex: 1 }}>Save Supplier</button>
              <button type="button" onClick={() => setShowSupplierForm(false)} className="kpp-btn-secondary" style={{ padding: '8px 12px', borderRadius: 4 }}>Cancel</button>
            </div>
          </form>
        )}
      </section>

      {/* Current Store Inventory List */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 20 }}>
              Store Inventory Stock List ({inventorySummary.length} items)
            </h2>
            <small style={{ color: 'var(--muted)' }}>
              Use &ldquo;+ Add Stock&rdquo; on any item to add more KG or Units to the same material &amp; color.
            </small>
          </div>
          <input
            className="kpp-input"
            style={{ maxWidth: 260 }}
            placeholder="Filter material or color..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
          />
        </div>

        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Raw Material Name</th>
                <th>Color</th>
                <th>Unit</th>
                <th>In Store Now</th>
                <th>Out With Workers</th>
                <th>Rate / Unit</th>
                <th>In-Store Value</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredSummary.map((row) => (
                <tr key={row.key}>
                  <td>
                    <strong>{row.material_name}</strong>
                    <div>
                      <small style={{ color: 'var(--muted)' }}>{row.category.replace('_', ' ')}</small>
                    </div>
                  </td>
                  <td>
                    {row.color ? (
                      <span className="kpp-badge">{row.color}</span>
                    ) : (
                      <span style={{ color: 'var(--muted)' }}>Standard / Uncolored</span>
                    )}
                  </td>
                  <td style={{ textTransform: 'uppercase', fontWeight: 600 }}>{row.unit_type}</td>
                  <td>
                    <strong style={{ color: row.in_stock_qty > 0 ? 'var(--success)' : 'var(--danger)' }}>
                      {formatMeasure(row.in_stock_qty, row.unit_type)}
                    </strong>
                  </td>
                  <td>
                    <span style={{ color: row.out_with_workers_qty > 0 ? 'var(--wine)' : 'var(--muted)', fontWeight: row.out_with_workers_qty > 0 ? 700 : 400 }}>
                      {formatMeasure(row.out_with_workers_qty, row.unit_type)}
                    </span>
                  </td>
                  <td>{formatINR(row.avg_rate_inr, 2)} / {row.unit_type}</td>
                  <td><strong>{formatINR(row.stock_value_inr, 2)}</strong></td>
                  <td>
                    <button
                      type="button"
                      onClick={() => handleAddMoreFromRow(row)}
                      className="kpp-btn-secondary"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}
                    >
                      <Plus size={13} />
                      <span>Add {row.unit_type === 'kg' ? 'KG' : 'Units'}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredSummary.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
                    No raw material stock added yet. Add your first material above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Purchase History & Movement Log */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 19 }}>
            Purchase Entries &amp; Movement Log
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => setHistoryTab('batches')}
              className={historyTab === 'batches' ? 'kpp-btn' : 'kpp-btn-secondary'}
              style={{ padding: '6px 12px', borderRadius: 4, cursor: 'pointer' }}
            >
              Stock Additions ({batches.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('movements')}
              className={historyTab === 'movements' ? 'kpp-btn' : 'kpp-btn-secondary'}
              style={{ padding: '6px 12px', borderRadius: 4, cursor: 'pointer' }}
            >
              Movements ({movements.length})
            </button>
          </div>
        </div>

        {historyTab === 'batches' ? (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Material</th>
                  <th>Color</th>
                  <th>Supplier</th>
                  <th>Added Qty</th>
                  <th>Available Now</th>
                  <th>Rate</th>
                  <th>Total Cost</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const uType: 'kg' | 'units' =
                    b.unit_type === 'units' || b.material_type?.unit_type === 'units' ? 'units' : 'kg';
                  const recQty =
                    b.received_qty !== undefined && b.received_qty !== null && Number(b.received_qty) > 0
                      ? Number(b.received_qty)
                      : uType === 'units'
                        ? Number(b.received_qty_grams || 0)
                        : Number(b.received_qty_grams || 0) / 1000;
                  const availQty =
                    b.available_qty !== undefined && b.available_qty !== null
                      ? Number(b.available_qty)
                      : uType === 'units'
                        ? Number(b.available_qty_grams || 0)
                        : Number(b.available_qty_grams || 0) / 1000;
                  const rateVal =
                    Number(b.rate_per_unit_inr || 0) > 0
                      ? Number(b.rate_per_unit_inr)
                      : recQty > 0
                        ? Number(b.purchase_cost_inr || 0) / recQty
                        : 0;
                  return (
                    <tr key={b.id}>
                      <td>{formatDateIN(b.received_date)}</td>
                      <td><strong>{b.material_type?.name || '—'}</strong></td>
                      <td>{b.color ? <span className="kpp-badge">{b.color}</span> : '—'}</td>
                      <td>{b.supplier?.name || '—'}</td>
                      <td>{formatMeasure(recQty, uType)}</td>
                      <td>
                        <strong style={{ color: availQty <= 0 ? 'var(--danger)' : 'var(--success)' }}>
                          {formatMeasure(availQty, uType)}
                        </strong>
                      </td>
                      <td>{formatINR(rateVal, 2)} / {uType}</td>
                      <td><strong>{formatINR(b.purchase_cost_inr, 2)}</strong></td>
                    </tr>
                  );
                })}
                {batches.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: 18 }}>
                      No stock additions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Batch #</th>
                  <th>Material</th>
                  <th>Type</th>
                  <th>Delta</th>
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
                      {m.quantity_delta_grams > 0 ? `+${m.quantity_delta_grams}` : m.quantity_delta_grams}
                    </td>
                    <td>{formatINR(m.value_delta_inr, 2)}</td>
                    <td>{m.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
