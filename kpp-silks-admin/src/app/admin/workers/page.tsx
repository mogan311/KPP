'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, PackagePlus, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { NumericInput } from '@/components/NumericInput';
import { ESSENTIAL_COLORS } from '@/lib/constants';
import { formatDateIN, formatINR, formatMeasure } from '@/lib/format';

interface OutMaterialItem {
  material_type_id: string;
  material_name: string;
  color: string;
  unit_type: 'kg' | 'units';
  qty_outstanding: number;
}

interface Worker {
  id: string;
  worker_code: string;
  full_name: string;
  phone: string | null;
  loom_type: string | null;
  default_wage_per_unit_inr: number;
  status: string;
  ledgerSummary?: {
    accrued: number;
    paid: number;
    advances: number;
    recovered: number;
    netPayable: number;
  };
  outSummary?: {
    kg: number;
    units: number;
    items: OutMaterialItem[];
  };
  orderSummary?: {
    activeOrders: number;
    totalOrders: number;
    sareesReceivedInside: number;
  };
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

interface WorkOrder {
  id: string;
  work_order_number: string;
  worker_id: string;
  product_id: string | null;
  design_name: string;
  expected_units: number;
  agreed_rate_per_unit_inr: number;
  total_issued_cost_inr: number;
  total_received_units: number;
  issued_date: string;
  status: string;
  notes: string | null;
  worker?: { id: string; worker_code: string; full_name: string; phone?: string | null };
  product?: { id: string; sku: string; name: string };
}

interface WorkerAllocation {
  id: string;
  work_order_id: string;
  worker_id: string;
  material_type_id: string;
  material_name: string;
  color: string;
  unit_type: 'kg' | 'units';
  qty_issued: number;
  qty_consumed: number;
  qty_returned: number;
  qty_outstanding: number;
  rate_per_unit_inr: number;
  total_cost_inr: number;
  created_at: string;
}

interface ProductionReceipt {
  id: string;
  receipt_number: string;
  work_order_id: string;
  worker_id: string;
  accepted_units: number;
  total_labor_earned_inr: number;
  received_date: string;
  notes: string | null;
  work_order?: { work_order_number: string; design_name?: string };
}

interface LedgerRow {
  id: string;
  worker_id: string;
  entry_type: string;
  amount_inr: number;
  payment_method: string | null;
  entry_date: string;
  notes: string | null;
}

interface MaterialIssueDraft {
  rowKey: string;
  material_type_id: string;
  color: string;
  qty: number;
}

interface ReceiveAllocDraft {
  used: number;
  returned: number;
}

const COLOR_PRESETS = ['No Color / Standard', ...ESSENTIAL_COLORS.map((c) => c.name), 'Custom Color...'];

function roundQty(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export default function WorkersProductionPage() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [inventorySummary, setInventorySummary] = useState<InventorySummaryRow[]>([]);
  const [totals, setTotals] = useState<InventoryTotals>({
    in_stock_kg: 0,
    in_stock_units: 0,
    in_stock_value_inr: 0,
    out_with_workers_kg: 0,
    out_with_workers_units: 0,
    sarees_received_inside: 0
  });
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [allocations, setAllocations] = useState<WorkerAllocation[]>([]);
  const [receipts, setReceipts] = useState<ProductionReceipt[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  // Navigation inside Worker vs Main Clean View
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');
  const [workerSearch, setWorkerSearch] = useState('');

  // Add Worker Form (Clean Centered View: Mobile Number & Name first)
  const [wPhone, setWPhone] = useState('');
  const [wName, setWName] = useState('');
  const [showExtraWorkerFields, setShowExtraWorkerFields] = useState(false);
  const [wLoom, setWLoom] = useState('Pit Loom');
  const [wWage, setWWage] = useState(0);
  const [wAddress, setWAddress] = useState('');
  const [addingWorker, setAddingWorker] = useState(false);

  // Quick Upload Raw Material Inventory drawer directly from Main View
  const [showQuickStockForm, setShowQuickStockForm] = useState(false);
  const [qsName, setQsName] = useState('');
  const [qsCategory, setQsCategory] = useState<'silk_yarn' | 'zari' | 'cotton_yarn' | 'dye' | 'consumable' | 'other'>('silk_yarn');
  const [qsUnitType, setQsUnitType] = useState<'kg' | 'units'>('kg');
  const [qsColorChoice, setQsColorChoice] = useState('No Color / Standard');
  const [qsCustomColor, setQsCustomColor] = useState('');
  const [qsQty, setQsQty] = useState(0);
  const [qsRate, setQsRate] = useState(0);
  const [qsSaving, setQsSaving] = useState(false);

  // Inside Worker View Tabs & Forms
  const [workerTab, setWorkerTab] = useState<'assign' | 'receive' | 'history' | 'wages'>('assign');

  // Assign Saree Form
  const [sareeName, setSareeName] = useState('');
  const [expectedUnits, setExpectedUnits] = useState(1);
  const [agreedWageRate, setAgreedWageRate] = useState(0);
  const [assignNotes, setAssignNotes] = useState('');
  const [issueRows, setIssueRows] = useState<MaterialIssueDraft[]>([
    { rowKey: 'row-1', material_type_id: '', color: '', qty: 0 }
  ]);
  const [assignSaving, setAssignSaving] = useState(false);

  // Receive Saree Inside Form state keyed by work_order_id
  const [receiveCounts, setReceiveCounts] = useState<Record<string, number>>({});
  const [receiveWages, setReceiveWages] = useState<Record<string, number>>({});
  const [receiveMarkDone, setReceiveMarkDone] = useState<Record<string, boolean>>({});
  const [receiveNotes, setReceiveNotes] = useState<Record<string, string>>({});
  const [receiveAllocInputs, setReceiveAllocInputs] = useState<Record<string, ReceiveAllocDraft>>({});
  const [receivingWoId, setReceivingWoId] = useState<string>('');

  // Worker Wage Payment Form
  const [payType, setPayType] = useState<'wage_payment' | 'advance_given' | 'bonus' | 'deduction'>('wage_payment');
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const loadAll = useCallback(async () => {
    const [wRes, rmRes, pRes] = await Promise.all([
      fetch('/api/admin/workers', { cache: 'no-store' }),
      fetch('/api/admin/raw-materials', { cache: 'no-store' }),
      fetch('/api/admin/production', { cache: 'no-store' })
    ]);

    if (wRes.ok) {
      const wd = await wRes.json();
      setWorkers(wd.workers ?? []);
      setLedger(wd.ledger ?? []);
    }
    if (rmRes.ok) {
      const rmd = await rmRes.json();
      setInventorySummary(rmd.inventorySummary ?? []);
      if (rmd.totals) setTotals(rmd.totals);
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      setWorkOrders(pd.workOrders ?? []);
      setAllocations(pd.allocations ?? []);
      setReceipts(pd.productionReceipts ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedWorker = useMemo(
    () => workers.find((w) => w.id === selectedWorkerId) ?? null,
    [workers, selectedWorkerId]
  );

  // Group in-stock store materials for Assign Saree dropdowns
  const availableMaterialOptions = useMemo(() => {
    const byMatId = new Map<
      string,
      {
        material_type_id: string;
        material_name: string;
        unit_type: 'kg' | 'units';
        total_available: number;
        colors: Array<{ color: string; available_qty: number; label: string }>;
      }
    >();

    for (const row of inventorySummary) {
      if (row.in_stock_qty <= 0) continue;
      let group = byMatId.get(row.material_type_id);
      if (!group) {
        group = {
          material_type_id: row.material_type_id,
          material_name: row.material_name,
          unit_type: row.unit_type,
          total_available: 0,
          colors: []
        };
        byMatId.set(row.material_type_id, group);
      }
      group.total_available = roundQty(group.total_available + row.in_stock_qty);
      group.colors.push({
        color: row.color,
        available_qty: row.in_stock_qty,
        label: row.color ? `${row.color} (${formatMeasure(row.in_stock_qty, row.unit_type)} available)` : `Standard / Uncolored (${formatMeasure(row.in_stock_qty, row.unit_type)} available)`
      });
    }

    return Array.from(byMatId.values()).sort((a, b) => a.material_name.localeCompare(b.material_name));
  }, [inventorySummary]);

  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    const digitsQ = workerSearch.replace(/\D/g, '');
    if (!q) return workers;
    return workers.filter((w) => {
      const hay = `${w.full_name} ${w.phone || ''} ${w.worker_code}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (digitsQ && w.phone && w.phone.replace(/\D/g, '').includes(digitsQ)) return true;
      return false;
    });
  }, [workers, workerSearch]);

  const openWorkerProfile = (worker: Worker) => {
    setSelectedWorkerId(worker.id);
    setAgreedWageRate(Number(worker.default_wage_per_unit_inr || 0));
    setWorkerTab('assign');
    setMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Worker Create Handler
  const handleAddWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wPhone.trim() || !wName.trim()) {
      setMsg('Error: Enter both Mobile Number and Worker Name.');
      return;
    }
    setAddingWorker(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/workers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_worker',
          phone: wPhone.trim(),
          full_name: wName.trim(),
          loom_type: wLoom.trim() || 'Pit Loom',
          default_wage_per_unit_inr: wWage,
          village_or_address: wAddress.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.existingWorker) {
          setWorkerSearch(wPhone.trim());
          setMsg(`Error: ${data.error} Filtered matching worker below.`);
        } else {
          setMsg(`Error: ${data.error || 'Failed to add worker'}`);
        }
        return;
      }

      const added = data.worker as Worker;
      setMsg(`Worker "${added.full_name}" (${added.phone}) added. Search or click Open below to assign sarees & raw materials.`);
      setWorkerSearch(added.phone || added.full_name);
      setWPhone('');
      setWName('');
      setWWage(0);
      setWAddress('');
      await loadAll();
    } finally {
      setAddingWorker(false);
    }
  };

  // Quick Upload Raw Material Inventory Handler right on this page
  const handleQuickStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedColor =
      qsColorChoice === 'No Color / Standard'
        ? ''
        : qsColorChoice === 'Custom Color...'
          ? qsCustomColor.trim()
          : qsColorChoice.trim();

    if (!qsName.trim() || qsQty <= 0) {
      setMsg('Error: Enter raw material name and quantity greater than 0.');
      return;
    }
    setQsSaving(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/raw-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_inventory_stock',
          name: qsName.trim(),
          category: qsCategory,
          color: resolvedColor,
          unit_type: qsUnitType,
          quantity: qsQty,
          rate_per_unit_inr: qsRate
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${data.error || 'Failed to add inventory'}`);
        return;
      }
      setMsg(
        `Added ${formatMeasure(qsQty, qsUnitType)} of "${qsName.trim()}"${resolvedColor ? ` (${resolvedColor})` : ''} — Total ${formatINR(qsQty * qsRate, 2)}. Ready in worker dropdown!`
      );
      setQsName('');
      setQsQty(0);
      setQsRate(0);
      setQsColorChoice('No Color / Standard');
      setQsCustomColor('');
      setShowQuickStockForm(false);
      await loadAll();
    } finally {
      setQsSaving(false);
    }
  };

  // Assign Saree Issue Row Helpers
  const updateIssueRow = (rowKey: string, patch: Partial<MaterialIssueDraft>) => {
    setIssueRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const next = { ...row, ...patch };
        if (patch.material_type_id !== undefined && patch.material_type_id !== row.material_type_id) {
          const matGroup = availableMaterialOptions.find((m) => m.material_type_id === patch.material_type_id);
          next.color = matGroup && matGroup.colors.length === 1 ? matGroup.colors[0].color : matGroup?.colors[0]?.color ?? '';
          next.qty = 0;
        }
        return next;
      })
    );
  };

  const addIssueRow = () => {
    setIssueRows((prev) => [
      ...prev,
      { rowKey: `row-${Date.now()}-${prev.length}`, material_type_id: '', color: '', qty: 0 }
    ]);
  };

  const removeIssueRow = (rowKey: string) => {
    setIssueRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev));
  };

  const handleAssignSareeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorker) return;
    if (!sareeName.trim()) {
      setMsg('Error: Enter the Saree Name before assigning.');
      return;
    }

    const validItems = issueRows.filter((r) => r.material_type_id && r.qty > 0);
    if (validItems.length === 0) {
      setMsg('Error: Select at least one raw material from inventory and enter KG / Units to give.');
      return;
    }

    // Check aggregate requested per (material_type_id, color) against in-store stock
    const requestedMap = new Map<string, number>();
    for (const item of validItems) {
      const k = `${item.material_type_id}::${item.color.toLowerCase()}`;
      requestedMap.set(k, roundQty((requestedMap.get(k) || 0) + item.qty));
    }
    for (const [k, reqQty] of requestedMap.entries()) {
      const invRow = inventorySummary.find(
        (r) => `${r.material_type_id}::${r.color.toLowerCase()}` === k
      );
      if (!invRow || reqQty > invRow.in_stock_qty + 0.0005) {
        setMsg(
          `Error: Not enough stock in Store for ${invRow?.material_name || 'material'}${invRow?.color ? ` (${invRow.color})` : ''}. Available: ${invRow ? formatMeasure(invRow.in_stock_qty, invRow.unit_type) : '0'}.`
        );
        return;
      }
    }

    setAssignSaving(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_saree',
          worker_id: selectedWorker.id,
          saree_name: sareeName.trim(),
          expected_units: expectedUnits,
          agreed_rate_per_unit_inr: agreedWageRate,
          items: validItems.map((i) => ({
            material_type_id: i.material_type_id,
            color: i.color,
            qty: i.qty
          })),
          notes: assignNotes.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${data.error || 'Failed to assign saree'}`);
        return;
      }

      setMsg(
        `Done! Assigned "${sareeName.trim()}" (${data.assignment?.work_order_number || ''}) to ${selectedWorker.full_name}. Store stock decreased and Worker Out account updated.`
      );
      setSareeName('');
      setExpectedUnits(1);
      setAssignNotes('');
      setIssueRows([{ rowKey: `row-${Date.now()}`, material_type_id: '', color: '', qty: 0 }]);
      await loadAll();
    } finally {
      setAssignSaving(false);
    }
  };

  // Worker's Work Orders, Allocations, Receipts & Ledger
  const workerOrders = useMemo(
    () => workOrders.filter((wo) => wo.worker_id === selectedWorkerId),
    [workOrders, selectedWorkerId]
  );

  const activeWorkerOrders = useMemo(
    () => workerOrders.filter((wo) => wo.status !== 'completed' && wo.status !== 'cancelled'),
    [workerOrders]
  );

  const workerReceipts = useMemo(
    () => receipts.filter((r) => r.worker_id === selectedWorkerId),
    [receipts, selectedWorkerId]
  );

  const workerLedger = useMemo(
    () => ledger.filter((l) => l.worker_id === selectedWorkerId),
    [ledger, selectedWorkerId]
  );

  const getAllocDraft = (alloc: WorkerAllocation): ReceiveAllocDraft =>
    receiveAllocInputs[alloc.id] ?? { used: 0, returned: 0 };

  const setAllocDraft = (allocId: string, patch: Partial<ReceiveAllocDraft>) => {
    setReceiveAllocInputs((prev) => ({
      ...prev,
      [allocId]: {
        used: prev[allocId]?.used ?? 0,
        returned: prev[allocId]?.returned ?? 0,
        ...patch
      }
    }));
  };

  const handleUseFullOrder = (wo: WorkOrder) => {
    const woAllocs = allocations.filter((a) => a.work_order_id === wo.id && Number(a.qty_outstanding) > 0);
    setReceiveAllocInputs((prev) => {
      const next = { ...prev };
      for (const a of woAllocs) {
        next[a.id] = { used: Number(a.qty_outstanding), returned: 0 };
      }
      return next;
    });
    if ((receiveCounts[wo.id] ?? 0) === 0) {
      const remainingExpected = Math.max(1, Number(wo.expected_units || 1) - Number(wo.total_received_units || 0));
      setReceiveCounts((prev) => ({ ...prev, [wo.id]: remainingExpected }));
    }
  };

  const handleReceiveSaree = async (wo: WorkOrder) => {
    const woAllocs = allocations.filter((a) => a.work_order_id === wo.id && Number(a.qty_outstanding) > 0);
    const recvCount = receiveCounts[wo.id] ?? 0;
    const markDone = Boolean(receiveMarkDone[wo.id]);
    const customWage = receiveWages[wo.id];
    const noteText = receiveNotes[wo.id] || '';

    const allocPayload = woAllocs.map((a) => {
      const d = getAllocDraft(a);
      return {
        allocation_id: a.id,
        used_qty: Number(d.used || 0),
        returned_qty: Number(d.returned || 0)
      };
    });

    for (const a of woAllocs) {
      const d = getAllocDraft(a);
      if (d.used + d.returned > Number(a.qty_outstanding) + 0.001) {
        setMsg(
          `Error: Used (${d.used}) + Returned (${d.returned}) exceeds remaining Out (${a.qty_outstanding}) for ${a.material_name}.`
        );
        return;
      }
    }

    setReceivingWoId(wo.id);
    setMsg('');
    try {
      const res = await fetch('/api/admin/production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'receive_saree',
          work_order_id: wo.id,
          received_units: recvCount,
          allocations: allocPayload,
          wage_inr: customWage !== undefined && customWage > 0 ? customWage : undefined,
          mark_completed: markDone,
          notes: noteText.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${data.error || 'Failed to record saree inside'}`);
        return;
      }

      setMsg(
        `Saree Received Inside (${data.receipt?.receipt_number || ''}): +${recvCount} saree(s) recorded. Worker Out decreased and any unused material returned to Store Inventory.`
      );
      setReceiveCounts((prev) => ({ ...prev, [wo.id]: 0 }));
      setReceiveWages((prev) => {
        const copy = { ...prev };
        delete copy[wo.id];
        return copy;
      });
      setReceiveMarkDone((prev) => ({ ...prev, [wo.id]: false }));
      setReceiveNotes((prev) => ({ ...prev, [wo.id]: '' }));
      setReceiveAllocInputs((prev) => {
        const copy = { ...prev };
        for (const a of woAllocs) delete copy[a.id];
        return copy;
      });
      await loadAll();
    } finally {
      setReceivingWoId('');
    }
  };

  const handleWageEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorker || payAmount <= 0) {
      setMsg('Error: Enter an amount greater than 0.');
      return;
    }
    setMsg('');
    const res = await fetch('/api/admin/workers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'record_ledger',
        worker_id: selectedWorker.id,
        entry_type: payType,
        amount_inr: payAmount,
        payment_method: payMethod,
        payment_reference: payRef.trim() || null,
        notes: payNotes.trim() || null
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error || 'Failed to record payment'}`);
      return;
    }
    setMsg(`Recorded ${payType.replace('_', ' ')} of ${formatINR(payAmount)} for ${selectedWorker.full_name}.`);
    setPayAmount(0);
    setPayRef('');
    setPayNotes('');
    await loadAll();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
      {/* TOP SUMMARY BAR: Store Stock Now, Out With Workers, Sarees Came Inside */}
      <div className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <div>
            <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>
              Workers, Work Orders &amp; Production Reconciliation
            </h1>
            <small style={{ color: 'var(--muted)' }}>
              Live reconciliation between Store Raw Materials, Worker Out Balances, and Finished Sarees Received Inside.
            </small>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowQuickStockForm((v) => !v)}
              className="kpp-btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px', borderRadius: 4, cursor: 'pointer' }}
            >
              <PackagePlus size={15} />
              <span>{showQuickStockForm ? 'Hide Stock Upload' : '+ Upload Raw Material Stock'}</span>
            </button>
            <Link
              href="/admin/raw-materials"
              className="kpp-btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px', borderRadius: 4, textDecoration: 'none' }}
            >
              <span>Full Store Inventory</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
          <div style={{ padding: '12px 14px', borderRadius: 6, background: '#f2fbf5', border: '1px solid #ccebd7' }}>
            <small style={{ color: '#166534', display: 'block', fontWeight: 600 }}>Raw Material In Stock Now (Store)</small>
            <strong style={{ fontSize: 19, color: '#14532d' }}>
              {formatMeasure(totals.in_stock_kg, 'kg')} · {formatMeasure(totals.in_stock_units, 'units')}
            </strong>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 6, background: '#fff7ed', border: '1px solid #fed7aa' }}>
            <small style={{ color: '#9a3412', display: 'block', fontWeight: 600 }}>Raw Material Out With Workers</small>
            <strong style={{ fontSize: 19, color: '#7c2d12' }}>
              {formatMeasure(totals.out_with_workers_kg, 'kg')} · {formatMeasure(totals.out_with_workers_units, 'units')}
            </strong>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 6, background: '#f9eef0', border: '1px solid #e7ccd0' }}>
            <small style={{ color: 'var(--wine)', display: 'block', fontWeight: 600 }}>Sarees Came Inside (As of Now)</small>
            <strong style={{ fontSize: 21, color: 'var(--wine)' }}>
              {totals.sarees_received_inside} Sarees
            </strong>
          </div>
        </div>

        {/* Store Inventory Names with KG / Units shown cleanly right at the top */}
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #efe7de' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <small style={{ fontWeight: 700, color: 'var(--wine)' }}>
              Store Inventory Stock ({inventorySummary.length} items — shown in KG &amp; Units):
            </small>
            {inventorySummary.length === 0 && (
              <button
                type="button"
                onClick={() => setShowQuickStockForm(true)}
                className="kpp-btn"
                style={{ padding: '4px 10px', fontSize: 12 }}
              >
                + Add Raw Material First
              </button>
            )}
          </div>
          {inventorySummary.length === 0 ? (
            <small style={{ color: 'var(--muted)' }}>
              No raw material stock added yet. Upload stock above or on the Raw Materials page so it shows in worker dropdowns.
            </small>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {inventorySummary.map((item) => (
                <div
                  key={item.key}
                  style={{
                    padding: '6px 11px',
                    borderRadius: 6,
                    background: item.in_stock_qty > 0 ? '#faf6f0' : '#fdf2f2',
                    border: item.in_stock_qty > 0 ? '1px solid #dfd3c5' : '1px solid #f5c2c2',
                    fontSize: 12.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <strong>{item.material_name}</strong>
                  {item.color && <span className="kpp-badge" style={{ fontSize: 11 }}>{item.color}</span>}
                  <span style={{ color: item.in_stock_qty > 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                    {formatMeasure(item.in_stock_qty, item.unit_type)}
                  </span>
                  {item.out_with_workers_qty > 0 && (
                    <span style={{ color: '#9a3412', fontSize: 11 }}>
                      (Out: {formatMeasure(item.out_with_workers_qty, item.unit_type)})
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Inline Quick Store Stock Upload Panel */}
        {showQuickStockForm && (
          <form
            onSubmit={handleQuickStockSubmit}
            style={{
              marginTop: 16,
              padding: 14,
              borderRadius: 6,
              border: '1px dashed var(--wine)',
              background: '#fdfaf6',
              display: 'grid',
              gap: 12
            }}
          >
            <strong style={{ color: 'var(--wine)' }}>Quick Upload Raw Material to Store Inventory (Adds to Existing Name or Creates New)</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
              <label className="kpp-label">
                Material Name *
                <input
                  className="kpp-input"
                  list="kpp-existing-materials"
                  required
                  value={qsName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQsName(val);
                    const matched = inventorySummary.find(
                      (i) => i.material_name.toLowerCase() === val.trim().toLowerCase()
                    );
                    if (matched) setQsUnitType(matched.unit_type);
                  }}
                  placeholder="e.g. Pure Mulberry Silk"
                />
                <datalist id="kpp-existing-materials">
                  {Array.from(new Set(inventorySummary.map((i) => i.material_name))).map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </label>
              <label className="kpp-label">
                KG or Units *
                <select className="kpp-select" value={qsUnitType} onChange={(e) => setQsUnitType(e.target.value as 'kg' | 'units')}>
                  <option value="kg">KG</option>
                  <option value="units">Units</option>
                </select>
              </label>
              <label className="kpp-label">
                Color (Optional)
                <select className="kpp-select" value={qsColorChoice} onChange={(e) => setQsColorChoice(e.target.value)}>
                  {COLOR_PRESETS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              {qsColorChoice === 'Custom Color...' && (
                <label className="kpp-label">
                  Custom Color *
                  <input className="kpp-input" required value={qsCustomColor} onChange={(e) => setQsCustomColor(e.target.value)} placeholder="Color name" />
                </label>
              )}
              <label className="kpp-label">
                Category
                <select className="kpp-select" value={qsCategory} onChange={(e) => setQsCategory(e.target.value as typeof qsCategory)}>
                  <option value="silk_yarn">Silk Yarn</option>
                  <option value="zari">Zari</option>
                  <option value="cotton_yarn">Cotton Yarn</option>
                  <option value="dye">Dye</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="kpp-label">
                Quantity ({qsUnitType === 'kg' ? 'KG' : 'Units'}) *
                <NumericInput allowDecimal={qsUnitType === 'kg'} min={0} required value={qsQty} onChange={setQsQty} placeholder="0" />
              </label>
              <label className="kpp-label">
                Amount per {qsUnitType === 'kg' ? 'KG' : 'Unit'} (INR) *
                <NumericInput allowDecimal min={0} required value={qsRate} onChange={setQsRate} placeholder="0" />
              </label>
              <label className="kpp-label">
                Calculated Total
                <input className="kpp-input" readOnly value={formatINR(qsQty * qsRate, 2)} style={{ background: '#f7f2eb', fontWeight: 700, color: 'var(--wine)' }} />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" onClick={() => setShowQuickStockForm(false)} className="kpp-btn-secondary" style={{ padding: '8px 14px', borderRadius: 4 }}>
                Cancel
              </button>
              <button type="submit" disabled={qsSaving} className="kpp-btn" style={{ padding: '8px 18px' }}>
                {qsSaving ? 'Saving...' : 'Save Stock to Store Inventory'}
              </button>
            </div>
          </form>
        )}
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

      {/* =================================================================== */}
      {/* VIEW 1: CLEAN CENTERED ADD WORKER + MOBILE SEARCH + WORKERS LIST    */}
      {/* =================================================================== */}
      {!selectedWorker && (
        <>
          {/* Clean Centered Add Worker Card */}
          <section
            className="kpp-card"
            style={{
              maxWidth: 540,
              width: '100%',
              margin: '0 auto',
              padding: '26px 28px',
              borderTop: '4px solid var(--wine)'
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: 18 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: '#f9eef0',
                  color: 'var(--wine)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 8
                }}
              >
                <UserPlus size={22} />
              </div>
              <h2 className="font-serif" style={{ margin: '0 0 4px', color: 'var(--wine)', fontSize: 23 }}>
                Add Worker
              </h2>
              <small style={{ color: 'var(--muted)' }}>
                Create a worker by entering mobile number and name, then search by mobile number below to open their account.
              </small>
            </div>

            <form onSubmit={handleAddWorker} style={{ display: 'grid', gap: 14 }}>
              <label className="kpp-label">
                Mobile Number *
                <input
                  className="kpp-input"
                  type="tel"
                  required
                  value={wPhone}
                  onChange={(e) => setWPhone(e.target.value)}
                  placeholder="Enter 10-digit mobile number"
                />
              </label>

              <label className="kpp-label">
                Worker Name *
                <input
                  className="kpp-input"
                  type="text"
                  required
                  value={wName}
                  onChange={(e) => setWName(e.target.value)}
                  placeholder="Enter weaver / worker name"
                />
              </label>

              <div>
                <button
                  type="button"
                  onClick={() => setShowExtraWorkerFields((v) => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--wine)',
                    padding: 0,
                    fontSize: 13,
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  {showExtraWorkerFields ? '− Hide optional loom / wage settings' : '+ Optional: Loom type, default wage rate, village'}
                </button>
              </div>

              {showExtraWorkerFields && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                  <label className="kpp-label">
                    Loom Type
                    <input className="kpp-input" value={wLoom} onChange={(e) => setWLoom(e.target.value)} placeholder="Pit Loom" />
                  </label>
                  <label className="kpp-label">
                    Default Wage / Saree (INR)
                    <NumericInput allowDecimal min={0} value={wWage} onChange={setWWage} placeholder="0" />
                  </label>
                  <label className="kpp-label" style={{ gridColumn: '1 / -1' }}>
                    Village / Address
                    <input className="kpp-input" value={wAddress} onChange={(e) => setWAddress(e.target.value)} placeholder="Optional village or address" />
                  </label>
                </div>
              )}

              <button type="submit" disabled={addingWorker} className="kpp-btn" style={{ padding: '12px 18px', fontSize: 15 }}>
                {addingWorker ? 'Adding Worker...' : 'Add Worker'}
              </button>
            </form>
          </section>

          {/* Search by Mobile Number + Workers List (List Only) */}
          <section className="kpp-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 20 }}>
                  Workers List ({filteredWorkers.length})
                </h2>
                <small style={{ color: 'var(--muted)' }}>
                  Search by mobile number or name, then click <strong>Open Worker</strong> to assign sarees &amp; give raw materials.
                </small>
              </div>
              <div style={{ position: 'relative', minWidth: 0, width: '100%', flex: '1 1 240px', maxWidth: 340 }}>
                <Search size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                <input
                  className="kpp-input"
                  style={{ paddingLeft: 34 }}
                  placeholder="Search mobile number or worker name..."
                  value={workerSearch}
                  onChange={(e) => setWorkerSearch(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <p style={{ color: 'var(--muted)' }}>Loading workers &amp; store inventory...</p>
            ) : (
              <div className="kpp-table-wrap">
                <table className="kpp-table">
                  <thead>
                    <tr>
                      <th>Mobile Number</th>
                      <th>Worker Name</th>
                      <th>Out With Worker</th>
                      <th>Active Sarees</th>
                      <th>Sarees Came Inside</th>
                      <th>Net Wage Payable</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWorkers.map((w) => {
                      const outKg = w.outSummary?.kg || 0;
                      const outUnits = w.outSummary?.units || 0;
                      const netPay = w.ledgerSummary?.netPayable || 0;
                      return (
                        <tr key={w.id} onClick={() => openWorkerProfile(w)} style={{ cursor: 'pointer' }}>
                          <td><strong>{w.phone || '—'}</strong></td>
                          <td>
                            <strong>{w.full_name}</strong>
                            <div><small style={{ color: 'var(--muted)' }}>{w.worker_code}</small></div>
                          </td>
                          <td>
                            {outKg > 0 || outUnits > 0 ? (
                              <strong style={{ color: 'var(--wine)' }}>
                                {outKg > 0 ? formatMeasure(outKg, 'kg') : ''}
                                {outKg > 0 && outUnits > 0 ? ' · ' : ''}
                                {outUnits > 0 ? formatMeasure(outUnits, 'units') : ''}
                              </strong>
                            ) : (
                              <span style={{ color: 'var(--muted)' }}>0</span>
                            )}
                          </td>
                          <td>{w.orderSummary?.activeOrders || 0}</td>
                          <td><strong>{w.orderSummary?.sareesReceivedInside || 0}</strong></td>
                          <td><strong>{formatINR(netPay)}</strong></td>
                          <td>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openWorkerProfile(w);
                              }}
                              className="kpp-btn"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                            >
                              Open Worker →
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredWorkers.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>
                          {workerSearch.trim()
                            ? `No worker matched "${workerSearch}".`
                            : 'No workers registered yet. Add your first worker above.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: INSIDE SELECTED WORKER ACCOUNT                              */}
      {/* =================================================================== */}
      {selectedWorker && (
        <>
          {/* Worker Header + Current Worker Out Summary */}
          <section className="kpp-card" style={{ borderLeft: '4px solid var(--wine)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWorkerId('');
                    setMsg('');
                  }}
                  className="kpp-btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px', borderRadius: 4, cursor: 'pointer' }}
                >
                  <ArrowLeft size={15} />
                  <span>Back to Workers List</span>
                </button>
                <div>
                  <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 22 }}>
                    {selectedWorker.full_name}
                  </h2>
                  <small style={{ color: 'var(--muted)' }}>
                    Mobile: <strong>{selectedWorker.phone || '—'}</strong> · Code: {selectedWorker.worker_code} · {selectedWorker.loom_type || 'Pit Loom'}
                  </small>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <small style={{ color: 'var(--muted)', display: 'block' }}>Net Wage Payable</small>
                <strong style={{ fontSize: 20, color: 'var(--wine)' }}>
                  {formatINR(selectedWorker.ledgerSummary?.netPayable || 0)}
                </strong>
              </div>
            </div>

            {/* Materials Currently Out With This Worker */}
            <div style={{ padding: 14, borderRadius: 6, background: '#fdfaf6', border: '1px solid #e6ddd3' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <strong style={{ color: 'var(--wine)' }}>
                  Materials Currently Out With {selectedWorker.full_name}:
                </strong>
                <span>
                  Total Out: <strong>{formatMeasure(selectedWorker.outSummary?.kg || 0, 'kg')}</strong> ·{' '}
                  <strong>{formatMeasure(selectedWorker.outSummary?.units || 0, 'units')}</strong> · Sarees Received Inside:{' '}
                  <strong>{selectedWorker.orderSummary?.sareesReceivedInside || 0}</strong>
                </span>
              </div>

              {(selectedWorker.outSummary?.items.length || 0) === 0 ? (
                <small style={{ color: 'var(--muted)' }}>No raw material is currently pending out with this worker.</small>
              ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {selectedWorker.outSummary!.items.map((item, idx) => (
                    <span
                      key={`${item.material_type_id}-${item.color}-${idx}`}
                      className="kpp-badge"
                      style={{ fontSize: 13, padding: '5px 10px' }}
                    >
                      {item.material_name}
                      {item.color ? ` (${item.color})` : ''}:{' '}
                      <strong>{formatMeasure(item.qty_outstanding, item.unit_type)}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Worker Sub-Navigation Tabs */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              <button
                type="button"
                onClick={() => setWorkerTab('assign')}
                className={workerTab === 'assign' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ padding: '8px 15px', borderRadius: 4, cursor: 'pointer' }}
              >
                Assign Saree &amp; Give Materials
              </button>
              <button
                type="button"
                onClick={() => setWorkerTab('receive')}
                className={workerTab === 'receive' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ padding: '8px 15px', borderRadius: 4, cursor: 'pointer' }}
              >
                Saree Came Inside ({activeWorkerOrders.length} Active)
              </button>
              <button
                type="button"
                onClick={() => setWorkerTab('history')}
                className={workerTab === 'history' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ padding: '8px 15px', borderRadius: 4, cursor: 'pointer' }}
              >
                Assigned &amp; Received History ({workerOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setWorkerTab('wages')}
                className={workerTab === 'wages' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ padding: '8px 15px', borderRadius: 4, cursor: 'pointer' }}
              >
                Wages &amp; Payouts
              </button>
            </div>
          </section>

          {/* TAB 1: ASSIGN SAREE & ISSUE RAW MATERIALS FROM INVENTORY */}
          {workerTab === 'assign' && (
            <section className="kpp-card">
              <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
                Assign Saree &amp; Give Raw Materials (Auto-Deducts from Store)
              </h3>
              <p style={{ color: 'var(--muted)', marginTop: 0 }}>
                Enter the Saree Name, pick raw materials and color from Store Inventory, and enter KG or Units. Clicking Done minuses from Store Stock and adds to {selectedWorker.full_name}&rsquo;s account.
              </p>

              {availableMaterialOptions.length === 0 ? (
                <div style={{ padding: 16, borderRadius: 6, background: '#fdf2f2', border: '1px solid #fecaca', color: 'var(--danger)' }}>
                  No raw material currently has positive stock in Store Inventory. Add stock on the{' '}
                  <Link href="/admin/raw-materials" style={{ color: 'var(--wine)', fontWeight: 700 }}>
                    Raw Materials Store Inventory
                  </Link>{' '}
                  page first.
                </div>
              ) : (
                <form onSubmit={handleAssignSareeSubmit} style={{ display: 'grid', gap: 16 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 14 }}>
                    <label className="kpp-label erp-span-2">
                      Saree Name *
                      <input
                        className="kpp-input"
                        required
                        value={sareeName}
                        onChange={(e) => setSareeName(e.target.value)}
                        placeholder="e.g. Kanchipuram Crimson Bridal Korvai Saree"
                      />
                    </label>
                    <label className="kpp-label">
                      No. of Sarees Expected
                      <NumericInput min={1} required value={expectedUnits} onChange={setExpectedUnits} placeholder="1" />
                    </label>
                    <label className="kpp-label">
                      Wage Rate / Saree (INR)
                      <NumericInput allowDecimal min={0} value={agreedWageRate} onChange={setAgreedWageRate} placeholder="0" />
                    </label>
                  </div>

                  {/* Dynamic Raw Materials & Color Picker Rows */}
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--wine)' }}>Raw Materials Giving to Worker (from Store Inventory)</strong>
                      <button
                        type="button"
                        onClick={addIssueRow}
                        className="kpp-btn-secondary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 13 }}
                      >
                        <Plus size={14} />
                        <span>Add Another Material</span>
                      </button>
                    </div>

                    {issueRows.map((row, idx) => {
                      const matGroup = availableMaterialOptions.find((m) => m.material_type_id === row.material_type_id);
                      const colorEntry = matGroup?.colors.find(
                        (c) => c.color.toLowerCase() === row.color.toLowerCase()
                      );
                      const unitType = matGroup?.unit_type || 'kg';
                      const maxAvail = colorEntry?.available_qty ?? 0;

                      return (
                        <div
                          key={row.rowKey}
                          style={{
                            padding: 12,
                            borderRadius: 6,
                            border: '1px solid #e2d8ce',
                            background: '#fdfaf6',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                            gap: 10,
                            alignItems: 'end'
                          }}
                        >
                          <label className="kpp-label">
                            Material #{idx + 1} *
                            <select
                              className="kpp-select"
                              required
                              value={row.material_type_id}
                              onChange={(e) => updateIssueRow(row.rowKey, { material_type_id: e.target.value })}
                            >
                              <option value="">-- Select Raw Material --</option>
                              {availableMaterialOptions.map((m) => (
                                <option key={m.material_type_id} value={m.material_type_id}>
                                  {m.material_name} ({m.unit_type.toUpperCase()} · {formatMeasure(m.total_available, m.unit_type)} in store)
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="kpp-label">
                            Color Classification {matGroup ? `(${matGroup.colors.length} in stock)` : ''}
                            <select
                              className="kpp-select"
                              disabled={!matGroup}
                              value={row.color}
                              onChange={(e) => updateIssueRow(row.rowKey, { color: e.target.value })}
                            >
                              {!matGroup && <option value="">-- Pick material first --</option>}
                              {matGroup?.colors.map((c) => (
                                <option key={c.color || '__std'} value={c.color}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="kpp-label">
                            Give Quantity ({unitType.toUpperCase()}) {colorEntry ? `— Max: ${formatMeasure(maxAvail, unitType)}` : ''}
                            <NumericInput
                              allowDecimal={unitType === 'kg'}
                              min={0}
                              disabled={!matGroup}
                              value={row.qty}
                              onChange={(val) => updateIssueRow(row.rowKey, { qty: val })}
                              placeholder={unitType === 'kg' ? 'e.g. 1.25' : 'e.g. 2'}
                            />
                          </label>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <small style={{ color: row.qty > maxAvail && maxAvail > 0 ? 'var(--danger)' : 'var(--muted)' }}>
                              {colorEntry
                                ? row.qty > maxAvail
                                  ? `Exceeds stock (${formatMeasure(maxAvail, unitType)})`
                                  : `After Done: ${formatMeasure(Math.max(0, maxAvail - row.qty), unitType)} left in store`
                                : ''}
                            </small>
                            {issueRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeIssueRow(row.rowKey)}
                                className="kpp-btn-secondary"
                                title="Remove Row"
                                style={{ padding: '7px 10px', borderRadius: 4, color: 'var(--danger)', cursor: 'pointer' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <label className="kpp-label">
                    Notes (Optional)
                    <input
                      className="kpp-input"
                      value={assignNotes}
                      onChange={(e) => setAssignNotes(e.target.value)}
                      placeholder="Design instructions, zari border specification, due date..."
                    />
                  </label>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" disabled={assignSaving} className="kpp-btn" style={{ padding: '12px 24px', fontSize: 15 }}>
                      {assignSaving ? 'Saving...' : 'Done — Assign Saree & Give Materials'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* TAB 2: RECEIVE FINISHED SAREE INSIDE (MINUSES WORKER OUT, RETURNS UNUSED) */}
          {workerTab === 'receive' && (
            <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
              {activeWorkerOrders.length === 0 ? (
                <div className="kpp-card">
                  <p style={{ margin: 0, color: 'var(--muted)' }}>
                    No active assigned sarees pending from {selectedWorker.full_name}. Switch to &ldquo;Assign Saree &amp; Give Materials&rdquo; to start a new one.
                  </p>
                </div>
              ) : (
                activeWorkerOrders.map((wo) => {
                  const woAllocs = allocations.filter(
                    (a) => a.work_order_id === wo.id && Number(a.qty_outstanding) > 0
                  );
                  const recvUnits = receiveCounts[wo.id] ?? 0;
                  const defaultWage = recvUnits * Number(wo.agreed_rate_per_unit_inr || 0);
                  const currentWage = receiveWages[wo.id] !== undefined ? receiveWages[wo.id] : defaultWage;

                  return (
                    <div key={wo.id} className="kpp-card" style={{ borderLeft: '4px solid var(--gold)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                        <div>
                          <h3 className="font-serif" style={{ margin: '0 0 2px', color: 'var(--wine)', fontSize: 19 }}>
                            {wo.design_name}
                          </h3>
                          <small style={{ color: 'var(--muted)' }}>
                            {wo.work_order_number} · Issued: {formatDateIN(wo.issued_date)} · Sarees Received So Far:{' '}
                            <strong>{wo.total_received_units} / {wo.expected_units}</strong>
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUseFullOrder(wo)}
                          className="kpp-btn-secondary"
                          style={{ padding: '6px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}
                        >
                          Fill All Out Quantities as Used
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 12, marginBottom: 14 }}>
                        <label className="kpp-label">
                          Sarees Came Inside Now *
                          <NumericInput
                            min={0}
                            value={recvUnits}
                            onChange={(val) => setReceiveCounts((prev) => ({ ...prev, [wo.id]: val }))}
                            placeholder="e.g. 1"
                          />
                        </label>
                        <label className="kpp-label">
                          Wage Accrued (INR)
                          <NumericInput
                            allowDecimal
                            min={0}
                            value={currentWage}
                            onChange={(val) => setReceiveWages((prev) => ({ ...prev, [wo.id]: val }))}
                            placeholder="0"
                          />
                        </label>
                        <label className="kpp-label">
                          Notes
                          <input
                            className="kpp-input"
                            value={receiveNotes[wo.id] || ''}
                            onChange={(e) => setReceiveNotes((prev) => ({ ...prev, [wo.id]: e.target.value }))}
                            placeholder="Optional quality/return remark"
                          />
                        </label>
                      </div>

                      {/* Per Material Reconciliation */}
                      {woAllocs.length > 0 && (
                        <div className="kpp-table-wrap" style={{ marginBottom: 12 }}>
                          <table className="kpp-table">
                            <thead>
                              <tr>
                                <th>Material Issued</th>
                                <th>Color</th>
                                <th>Still Out With Worker</th>
                                <th>Used in Saree ({woAllocs[0]?.unit_type.toUpperCase()})</th>
                                <th>Unused Returned to Store</th>
                                <th>Remaining Out After</th>
                              </tr>
                            </thead>
                            <tbody>
                              {woAllocs.map((a) => {
                                const d = getAllocDraft(a);
                                const remAfter = Math.max(0, roundQty(Number(a.qty_outstanding) - d.used - d.returned));
                                const over = d.used + d.returned > Number(a.qty_outstanding) + 0.001;
                                return (
                                  <tr key={a.id}>
                                    <td><strong>{a.material_name}</strong></td>
                                    <td>{a.color ? <span className="kpp-badge">{a.color}</span> : 'Standard'}</td>
                                    <td><strong>{formatMeasure(a.qty_outstanding, a.unit_type)}</strong></td>
                                    <td>
                                      <NumericInput
                                        allowDecimal={a.unit_type === 'kg'}
                                        min={0}
                                        style={{ width: 110, padding: '6px 8px' }}
                                        value={d.used}
                                        onChange={(val) => setAllocDraft(a.id, { used: val })}
                                      />
                                    </td>
                                    <td>
                                      <NumericInput
                                        allowDecimal={a.unit_type === 'kg'}
                                        min={0}
                                        style={{ width: 110, padding: '6px 8px' }}
                                        value={d.returned}
                                        onChange={(val) => setAllocDraft(a.id, { returned: val })}
                                      />
                                    </td>
                                    <td>
                                      <strong style={{ color: over ? 'var(--danger)' : remAfter === 0 ? 'var(--success)' : 'var(--wine)' }}>
                                        {over ? 'Exceeds Out!' : formatMeasure(remAfter, a.unit_type)}
                                      </strong>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(receiveMarkDone[wo.id])}
                            onChange={(e) => setReceiveMarkDone((prev) => ({ ...prev, [wo.id]: e.target.checked }))}
                          />
                          Mark saree order completed (clears remaining tiny balance from Worker Out)
                        </label>
                        <button
                          type="button"
                          disabled={receivingWoId === wo.id}
                          onClick={() => handleReceiveSaree(wo)}
                          className="kpp-btn"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px' }}
                        >
                          <CheckCircle2 size={16} />
                          <span>{receivingWoId === wo.id ? 'Updating...' : 'Confirm Saree Came Inside'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* TAB 3: ASSIGNED & RECEIVED HISTORY */}
          {workerTab === 'history' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18 }}>
              <section className="kpp-card">
                <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Assigned Sarees ({workerOrders.length})</h3>
                <div className="kpp-table-wrap">
                  <table className="kpp-table">
                    <thead>
                      <tr>
                        <th>WO #</th>
                        <th>Saree Name</th>
                        <th>Expected</th>
                        <th>Came Inside</th>
                        <th>Material Cost</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workerOrders.map((wo) => (
                        <tr key={wo.id}>
                          <td><strong>{wo.work_order_number}</strong></td>
                          <td>{wo.design_name}</td>
                          <td>{wo.expected_units}</td>
                          <td><strong>{wo.total_received_units}</strong></td>
                          <td>{formatINR(wo.total_issued_cost_inr, 2)}</td>
                          <td>{formatDateIN(wo.issued_date)}</td>
                          <td><span className="kpp-badge">{wo.status}</span></td>
                        </tr>
                      ))}
                      {workerOrders.length === 0 && (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 18 }}>
                            No sarees assigned to this worker yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="kpp-card">
                <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Saree Receipt Log ({workerReceipts.length})</h3>
                <div className="kpp-table-wrap">
                  <table className="kpp-table">
                    <thead>
                      <tr>
                        <th>Receipt #</th>
                        <th>Saree / WO</th>
                        <th>Sarees Received</th>
                        <th>Wage Earned</th>
                        <th>Date</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workerReceipts.map((r) => (
                        <tr key={r.id}>
                          <td><strong>{r.receipt_number}</strong></td>
                          <td>{r.work_order?.design_name || r.work_order?.work_order_number || '—'}</td>
                          <td><strong>{r.accepted_units}</strong></td>
                          <td>{formatINR(r.total_labor_earned_inr, 2)}</td>
                          <td>{formatDateIN(r.received_date)}</td>
                          <td>{r.notes || '—'}</td>
                        </tr>
                      ))}
                      {workerReceipts.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 18 }}>
                            No sarees received inside yet for this worker.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: WAGES & PAYOUTS */}
          {workerTab === 'wages' && (
            <section className="kpp-card">
              <h3 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>
                Record Wage Payment / Advance for {selectedWorker.full_name}
              </h3>
              <form
                onSubmit={handleWageEntrySubmit}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, marginBottom: 18, alignItems: 'end' }}
              >
                <label className="kpp-label">
                  Entry Type *
                  <select className="kpp-select" value={payType} onChange={(e) => setPayType(e.target.value as typeof payType)}>
                    <option value="wage_payment">Wage Payment</option>
                    <option value="advance_given">Advance Given</option>
                    <option value="bonus">Bonus</option>
                    <option value="deduction">Deduction</option>
                  </select>
                </label>
                <label className="kpp-label">
                  Amount (INR) *
                  <NumericInput allowDecimal min={0} required value={payAmount} onChange={setPayAmount} placeholder="0" />
                </label>
                <label className="kpp-label">
                  Method
                  <select className="kpp-select" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                  </select>
                </label>
                <label className="kpp-label">
                  Reference
                  <input className="kpp-input" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UPI / UTR ref" />
                </label>
                <label className="kpp-label">
                  Notes
                  <input className="kpp-input" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Optional note" />
                </label>
                <button type="submit" className="kpp-btn" style={{ padding: '10px 14px' }}>Record Entry</button>
              </form>

              <div className="kpp-table-wrap">
                <table className="kpp-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workerLedger.map((l) => (
                      <tr key={l.id}>
                        <td>{formatDateIN(l.entry_date)}</td>
                        <td><span className="kpp-badge">{l.entry_type.replace('_', ' ')}</span></td>
                        <td><strong>{formatINR(l.amount_inr, 2)}</strong></td>
                        <td>{l.payment_method || '—'}</td>
                        <td>{l.notes || '—'}</td>
                      </tr>
                    ))}
                    {workerLedger.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: 18 }}>
                          No wage entries yet for this worker.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
