'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatDateIN, formatGrams, formatINR } from '@/lib/format';
import type { Product } from '@/lib/types';

interface Worker {
  id: string;
  worker_code: string;
  full_name: string;
  phone: string | null;
  village_or_address: string | null;
  loom_type: string;
  default_wage_per_unit_inr: number;
  status: string;
  ledgerSummary: {
    accrued: number;
    paid: number;
    advances: number;
    recovered: number;
    netPayable: number;
  };
}

interface WorkOrder {
  id: string;
  work_order_number: string;
  worker_id: string;
  product_id: string | null;
  design_name: string;
  expected_units: number;
  agreed_rate_per_unit_inr: number;
  total_issued_grams: number;
  total_received_units: number;
  total_finished_grams: number;
  total_wastage_grams: number;
  total_returned_leftover_grams: number;
  total_discrepancy_grams: number;
  status: string;
  worker?: { worker_code: string; full_name: string };
  product?: { sku: string; name: string };
}

interface BatchOption {
  id: string;
  batch_number: string;
  available_qty_grams: number;
  material_type?: { name: string };
}

interface ReceiptRow {
  id: string;
  receipt_number: string;
  finished_units: number;
  accepted_units: number;
  finished_weight_grams: number;
  wastage_grams: number;
  usable_leftover_grams: number;
  unexplained_discrepancy_grams: number;
  discrepancy_pct: number;
  exceeded_tolerance: boolean;
  total_labor_earned_inr: number;
  received_date: string;
  worker?: { full_name: string };
  product?: { sku: string; name: string };
  work_order?: { work_order_number: string };
}

export default function WorkersProductionPage() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [msg, setMsg] = useState('');
  const [workerSearch, setWorkerSearch] = useState('');

  // Worker form
  const [wCode, setWCode] = useState('');
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wVillage, setWVillage] = useState('Kilpattu');
  const [wLoom, setWLoom] = useState('Korvai Pit Loom');
  const [wRate, setWRate] = useState(3500);

  // Work Order form
  const [woWorkerId, setWoWorkerId] = useState('');
  const [woProductId, setWoProductId] = useState('');
  const [woDesign, setWoDesign] = useState('');
  const [woUnits, setWoUnits] = useState(2);
  const [woRate, setWoRate] = useState(3500);

  // Issue Material form
  const [issWoId, setIssWoId] = useState('');
  const [issBatchId, setIssBatchId] = useState('');
  const [issQty, setIssQty] = useState(1400);

  // Production Receipt form
  const [recWoId, setRecWoId] = useState('');
  const [recProdId, setRecProdId] = useState('');
  const [recUnits, setRecUnits] = useState(2);
  const [recAccepted, setRecAccepted] = useState(2);
  const [recWeight, setRecWeight] = useState(1300);
  const [recWastage, setRecWastage] = useState(40);
  const [recLeftover, setRecLeftover] = useState(45);
  const [recRate, setRecRate] = useState(3500);
  const [recReason, setRecReason] = useState('');
  const [recApprove, setRecApprove] = useState(false);
  const [recComplete, setRecComplete] = useState(true);

  // Wage Payment / Advance form
  const [payWorkerId, setPayWorkerId] = useState('');
  const [payType, setPayType] = useState<'wage_payment' | 'advance_given' | 'advance_recovery'>('wage_payment');
  const [payAmt, setPayAmt] = useState(3500);
  const [payMethod, setPayMethod] = useState('bank_transfer');
  const [payRef, setPayRef] = useState('');

  const load = useCallback(async () => {
    const [wRes, pRes, bRes, prodRes] = await Promise.all([
      fetch('/api/admin/workers', { cache: 'no-store' }),
      fetch('/api/admin/production', { cache: 'no-store' }),
      fetch('/api/admin/raw-materials', { cache: 'no-store' }),
      fetch('/api/admin/products', { cache: 'no-store' })
    ]);
    if (wRes.ok) {
      const wd = await wRes.json();
      setWorkers(wd.workers ?? []);
      if (!woWorkerId && wd.workers?.[0]?.id) setWoWorkerId(wd.workers[0].id);
      if (!payWorkerId && wd.workers?.[0]?.id) setPayWorkerId(wd.workers[0].id);
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      setWorkOrders(pd.workOrders ?? []);
      setReceipts(pd.productionReceipts ?? []);
    }
    if (bRes.ok) {
      const bd = await bRes.json();
      setBatches((bd.batches ?? []).filter((b: BatchOption) => b.available_qty_grams > 0));
    }
    if (prodRes.ok) {
      const pr = await prodRes.json();
      setProducts((pr.products ?? []).filter((p: Product) => !p.is_archived));
    }
  }, [woWorkerId, payWorkerId]);

  useEffect(() => {
    load();
  }, [load]);

  const callApi = async (url: string, payload: Record<string, unknown>, okMsg: string) => {
    setMsg('');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return false;
    }
    setMsg(okMsg);
    await load();
    return true;
  };

  const filteredWorkers = workers.filter((w) => {
    if (!workerSearch.trim()) return true;
    return `${w.worker_code} ${w.full_name} ${w.village_or_address || ''}`.toLowerCase().includes(workerSearch.toLowerCase());
  });

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Workers, Work Orders &amp; Production Reconciliation</h1>
        <p style={{ color: 'var(--muted)', margin: 0 }}>
          Manage 100–200+ weavers, issue raw material atomically, reconcile finished/wastage/leftover weights against issued weight, increase SKU inventory, and keep wage accruals separate from payouts.
        </p>
        {msg && <p style={{ color: 'var(--wine)', fontWeight: 700, marginTop: 10 }}>{msg}</p>}
      </div>

      {/* Production Pipeline Forms */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 18 }}>
        {/* Step 1: Work Order */}
        <section className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 19 }}>1. Create Work Order</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callApi(
                '/api/admin/production',
                {
                  action: 'create_work_order',
                  worker_id: woWorkerId,
                  product_id: woProductId || null,
                  design_name: woDesign,
                  expected_units: woUnits,
                  agreed_rate_per_unit_inr: woRate
                },
                'Work order created.'
              );
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <select className="kpp-select" required value={woWorkerId} onChange={(e) => setWoWorkerId(e.target.value)}>
              <option value="">-- Select Weaver --</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.worker_code} · {w.full_name}</option>
              ))}
            </select>
            <select
              className="kpp-select"
              value={woProductId}
              onChange={(e) => {
                setWoProductId(e.target.value);
                const pr = products.find((p) => p.id === e.target.value);
                if (pr && !woDesign) setWoDesign(pr.name);
              }}
            >
              <option value="">-- Target SKU (Optional at creation) --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>SKU #{p.sku} · {p.name}</option>
              ))}
            </select>
            <input className="kpp-input" required placeholder="Design / Loom Description" value={woDesign} onChange={(e) => setWoDesign(e.target.value)} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label className="kpp-label">
                Expected Sarees
                <input className="kpp-input" type="number" min={1} required value={woUnits} onChange={(e) => setWoUnits(Number(e.target.value))} />
              </label>
              <label className="kpp-label">
                Wage Rate / Saree
                <input className="kpp-input" type="number" min={0} required value={woRate} onChange={(e) => setWoRate(Number(e.target.value))} />
              </label>
            </div>
            <button type="submit" className="kpp-btn">Create Work Order</button>
          </form>
        </section>

        {/* Step 2: Issue Raw Material */}
        <section className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 19 }}>2. Issue Raw Material to Work Order</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callApi(
                '/api/admin/production',
                {
                  action: 'issue_material',
                  work_order_id: issWoId,
                  batch_id: issBatchId,
                  issued_qty_grams: issQty
                },
                `Issued ${formatGrams(issQty)} atomically to work order.`
              );
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <select className="kpp-select" required value={issWoId} onChange={(e) => setIssWoId(e.target.value)}>
              <option value="">-- Select Open Work Order --</option>
              {workOrders.filter((w) => !['completed', 'cancelled'].includes(w.status)).map((w) => (
                <option key={w.id} value={w.id}>{w.work_order_number} · {w.worker?.full_name} ({w.design_name})</option>
              ))}
            </select>
            <select className="kpp-select" required value={issBatchId} onChange={(e) => setIssBatchId(e.target.value)}>
              <option value="">-- Select Raw Material Batch --</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.batch_number} ({b.material_type?.name}) — Avail: {b.available_qty_grams}g</option>
              ))}
            </select>
            <label className="kpp-label">
              Weight to Issue (grams)
              <input className="kpp-input" type="number" min={1} step={0.1} required value={issQty} onChange={(e) => setIssQty(Number(e.target.value))} />
            </label>
            <button type="submit" className="kpp-btn">Issue Raw Material</button>
          </form>
        </section>

        {/* Step 3: Record Production Receipt & Reconciliation */}
        <section className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 19 }}>3. Record Finished Sarees &amp; Reconcile</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callApi(
                '/api/admin/production',
                {
                  action: 'record_receipt',
                  work_order_id: recWoId,
                  product_id: recProdId,
                  finished_units: recUnits,
                  accepted_units: recAccepted,
                  finished_weight_grams: recWeight,
                  wastage_grams: recWastage,
                  usable_leftover_grams: recLeftover,
                  agreed_labor_rate_inr: recRate,
                  discrepancy_reason: recReason || null,
                  approve_discrepancy: recApprove,
                  mark_completed: recComplete
                },
                'Production receipt recorded: SKU stock increased and weaver wage accrued!'
              );
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <select
              className="kpp-select"
              required
              value={recWoId}
              onChange={(e) => {
                setRecWoId(e.target.value);
                const wo = workOrders.find((w) => w.id === e.target.value);
                if (wo?.product_id) setRecProdId(wo.product_id);
                if (wo?.agreed_rate_per_unit_inr) setRecRate(wo.agreed_rate_per_unit_inr);
              }}
            >
              <option value="">-- Select Work Order --</option>
              {workOrders.filter((w) => !['completed', 'cancelled'].includes(w.status)).map((w) => (
                <option key={w.id} value={w.id}>{w.work_order_number} (Issued: {w.total_issued_grams}g)</option>
              ))}
            </select>
            <select className="kpp-select" required value={recProdId} onChange={(e) => setRecProdId(e.target.value)}>
              <option value="">-- Credit Accepted Units to SKU --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>SKU #{p.sku} · {p.name}</option>
              ))}
            </select>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label className="kpp-label">Finished Units<input className="kpp-input" type="number" min={0} required value={recUnits} onChange={(e) => setRecUnits(Number(e.target.value))} /></label>
              <label className="kpp-label">Accepted Units<input className="kpp-input" type="number" min={0} required value={recAccepted} onChange={(e) => setRecAccepted(Number(e.target.value))} /></label>
              <label className="kpp-label">Finished Weight (g)<input className="kpp-input" type="number" min={0} step={0.1} required value={recWeight} onChange={(e) => setRecWeight(Number(e.target.value))} /></label>
              <label className="kpp-label">Wastage (g)<input className="kpp-input" type="number" min={0} step={0.1} required value={recWastage} onChange={(e) => setRecWastage(Number(e.target.value))} /></label>
              <label className="kpp-label">Usable Leftover (g)<input className="kpp-input" type="number" min={0} step={0.1} required value={recLeftover} onChange={(e) => setRecLeftover(Number(e.target.value))} /></label>
              <label className="kpp-label">Labor Rate / Unit<input className="kpp-input" type="number" min={0} required value={recRate} onChange={(e) => setRecRate(Number(e.target.value))} /></label>
            </div>
            <input className="kpp-input" placeholder="Discrepancy reason (if beyond tolerance)" value={recReason} onChange={(e) => setRecReason(e.target.value)} />
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={recApprove} onChange={(e) => setRecApprove(e.target.checked)} /> Manager Approve Discrepancy</label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={recComplete} onChange={(e) => setRecComplete(e.target.checked)} /> Mark Work Order Completed</label>
            </div>
            <button type="submit" className="kpp-btn">Record Receipt &amp; Credit Weaver</button>
          </form>
        </section>
      </div>

      {/* Add Worker & Record Wage Payment */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
        <section className="kpp-card">
          <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Add Weaver / Worker Profile</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await callApi(
                '/api/admin/workers',
                {
                  action: 'create_worker',
                  worker_code: wCode,
                  full_name: wName,
                  phone: wPhone || null,
                  village_or_address: wVillage,
                  loom_type: wLoom,
                  default_wage_per_unit_inr: wRate
                },
                `Worker ${wName} added.`
              );
              if (ok) {
                setWCode('');
                setWName('');
                setWPhone('');
              }
            }}
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
          >
            <input className="kpp-input" placeholder="Code (e.g. WVR-101)" required value={wCode} onChange={(e) => setWCode(e.target.value)} />
            <input className="kpp-input" placeholder="Full Name" required value={wName} onChange={(e) => setWName(e.target.value)} />
            <input className="kpp-input" placeholder="Phone" value={wPhone} onChange={(e) => setWPhone(e.target.value)} />
            <input className="kpp-input" placeholder="Village / Loom Address" value={wVillage} onChange={(e) => setWVillage(e.target.value)} />
            <input className="kpp-input" placeholder="Loom Type" value={wLoom} onChange={(e) => setWLoom(e.target.value)} />
            <input className="kpp-input" type="number" placeholder="Default Rate INR" value={wRate} onChange={(e) => setWRate(Number(e.target.value))} />
            <button type="submit" className="kpp-btn" style={{ gridColumn: '1 / -1' }}>Save Worker Profile</button>
          </form>
        </section>

        <section className="kpp-card">
          <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Record Wage Payout / Advance</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await callApi(
                '/api/admin/workers',
                {
                  action: 'record_ledger',
                  worker_id: payWorkerId,
                  entry_type: payType,
                  amount_inr: payAmt,
                  payment_method: payMethod,
                  payment_reference: payRef || null
                },
                'Worker ledger payment recorded.'
              );
              setPayRef('');
            }}
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
          >
            <select className="kpp-select" required value={payWorkerId} onChange={(e) => setPayWorkerId(e.target.value)} style={{ gridColumn: '1 / -1' }}>
              <option value="">-- Select Weaver --</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.worker_code} · {w.full_name} (Payable: {formatINR(w.ledgerSummary.netPayable)})</option>
              ))}
            </select>
            <select className="kpp-select" value={payType} onChange={(e) => setPayType(e.target.value as typeof payType)}>
              <option value="wage_payment">Wage Payment</option>
              <option value="advance_given">Advance Given</option>
              <option value="advance_recovery">Advance Recovery</option>
            </select>
            <input className="kpp-input" type="number" min={1} required value={payAmt} onChange={(e) => setPayAmt(Number(e.target.value))} />
            <select className="kpp-select" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
            </select>
            <input className="kpp-input" placeholder="Reference / UTR" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            <button type="submit" className="kpp-btn" style={{ gridColumn: '1 / -1' }}>Post Worker Payment</button>
          </form>
        </section>
      </div>

      {/* Workers Table */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Weavers Directory &amp; Ledger Balances ({workers.length})</h2>
          <input className="kpp-input" placeholder="Search weaver..." value={workerSearch} onChange={(e) => setWorkerSearch(e.target.value)} style={{ width: 220 }} />
        </div>
        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Weaver</th>
                <th>Loom / Village</th>
                <th>Default Rate</th>
                <th>Wages Accrued</th>
                <th>Advances</th>
                <th>Wages Paid</th>
                <th>Net Payable</th>
              </tr>
            </thead>
            <tbody>
              {filteredWorkers.map((w) => (
                <tr key={w.id}>
                  <td><strong>{w.worker_code}</strong></td>
                  <td>{w.full_name}<br /><small style={{ color: 'var(--muted)' }}>{w.phone || '—'}</small></td>
                  <td>{w.loom_type}<br /><small style={{ color: 'var(--muted)' }}>{w.village_or_address || ''}</small></td>
                  <td>{formatINR(w.default_wage_per_unit_inr)}</td>
                  <td>{formatINR(w.ledgerSummary.accrued)}</td>
                  <td>{formatINR(w.ledgerSummary.advances)}</td>
                  <td>{formatINR(w.ledgerSummary.paid)}</td>
                  <td><strong style={{ color: 'var(--wine)' }}>{formatINR(w.ledgerSummary.netPayable)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Work Orders & Production Receipts */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Work Orders &amp; Reconciliation History</h2>
        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>WO #</th>
                <th>Weaver</th>
                <th>Design / SKU</th>
                <th>Issued (g)</th>
                <th>Finished (g)</th>
                <th>Wastage + Leftover</th>
                <th>Discrepancy (g)</th>
                <th>Units</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {workOrders.map((wo) => (
                <tr key={wo.id}>
                  <td><strong>{wo.work_order_number}</strong></td>
                  <td>{wo.worker?.full_name || '—'}</td>
                  <td>{wo.design_name} {wo.product ? `(SKU #${wo.product.sku})` : ''}</td>
                  <td>{formatGrams(wo.total_issued_grams)}</td>
                  <td>{formatGrams(wo.total_finished_grams)}</td>
                  <td>{wo.total_wastage_grams}g / {wo.total_returned_leftover_grams}g</td>
                  <td style={{ color: Math.abs(wo.total_discrepancy_grams) > 5 ? 'var(--danger)' : 'inherit', fontWeight: 700 }}>
                    {wo.total_discrepancy_grams} g
                  </td>
                  <td>{wo.total_received_units} / {wo.expected_units}</td>
                  <td><span className="kpp-badge">{wo.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {receipts.length > 0 && (
          <div style={{ marginTop: 22 }}>
            <h3 className="font-serif" style={{ color: 'var(--wine)' }}>Recent Production Receipts</h3>
            <div className="kpp-table-wrap">
              <table className="kpp-table">
                <thead>
                  <tr>
                    <th>Receipt #</th>
                    <th>Date</th>
                    <th>Work Order</th>
                    <th>SKU</th>
                    <th>Accepted Units</th>
                    <th>Discrepancy</th>
                    <th>Wage Accrued</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.receipt_number}</strong></td>
                      <td>{formatDateIN(r.received_date)}</td>
                      <td>{r.work_order?.work_order_number}</td>
                      <td>{r.product ? `#${r.product.sku} ${r.product.name}` : '—'}</td>
                      <td>{r.accepted_units} / {r.finished_units}</td>
                      <td>
                        {r.unexplained_discrepancy_grams}g ({r.discrepancy_pct}%)
                        {r.exceeded_tolerance && <span className="kpp-badge kpp-badge-warning" style={{ marginLeft: 6 }}>Approved Override</span>}
                      </td>
                      <td><strong>{formatINR(r.total_labor_earned_inr, 2)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
