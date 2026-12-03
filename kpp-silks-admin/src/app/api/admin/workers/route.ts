import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const workerSchema = z.object({
  action: z.literal('create_worker'),
  worker_code: z.string().min(2).max(40),
  full_name: z.string().min(2).max(120),
  phone: z.string().max(30).optional().nullable(),
  village_or_address: z.string().max(240).optional().nullable(),
  loom_type: z.string().max(80).default('Pit Loom'),
  specialization: z.string().max(120).optional().nullable(),
  default_wage_per_unit_inr: z.number().min(0).default(0),
  status: z.enum(['active', 'inactive', 'on_leave']).default('active'),
  upi_or_bank_info: z.string().max(120).optional().nullable(),
  notes: z.string().max(300).optional().nullable()
});

const ledgerEntrySchema = z.object({
  action: z.literal('record_ledger'),
  worker_id: z.string().uuid(),
  entry_type: z.enum(['wage_payment', 'advance_given', 'advance_recovery', 'bonus', 'deduction']),
  amount_inr: z.number().positive(),
  payment_method: z.string().max(40).optional().default('bank_transfer'),
  payment_reference: z.string().max(120).optional().nullable(),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('production:read');
  if (!auth.ok) {
    const acctAuth = await requireAdminPermission('accounting:read');
    if (!acctAuth.ok) return auth.response;
  }

  const db = createServiceRoleClient();
  const [{ data: workers, error }, { data: ledger }] = await Promise.all([
    db.from('kpp_workers').select('*').order('full_name', { ascending: true }),
    db
      .from('kpp_worker_ledger')
      .select('*, worker:kpp_workers(id, worker_code, full_name)')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500)
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const statsMap = new Map<
    string,
    { accrued: number; paid: number; advances: number; recovered: number; netPayable: number }
  >();

  for (const entry of ledger ?? []) {
    const wid = entry.worker_id;
    if (!statsMap.has(wid)) {
      statsMap.set(wid, { accrued: 0, paid: 0, advances: 0, recovered: 0, netPayable: 0 });
    }
    const st = statsMap.get(wid)!;
    const amt = Number(entry.amount_inr || 0);
    if (entry.entry_type === 'wage_accrual' || entry.entry_type === 'bonus') {
      st.accrued += amt;
    } else if (entry.entry_type === 'wage_payment') {
      st.paid += amt;
    } else if (entry.entry_type === 'advance_given') {
      st.advances += amt;
    } else if (entry.entry_type === 'advance_recovery' || entry.entry_type === 'deduction') {
      st.recovered += amt;
    }
    st.netPayable = Math.max(0, st.accrued - st.paid - st.advances + st.recovered);
  }

  const enrichedWorkers = (workers ?? []).map((w) => ({
    ...w,
    ledgerSummary: statsMap.get(w.id) ?? {
      accrued: 0,
      paid: 0,
      advances: 0,
      recovered: 0,
      netPayable: 0
    }
  }));

  return NextResponse.json({ workers: enrichedWorkers, ledger: ledger ?? [] });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'create_worker') {
    const auth = await requireAdminPermission('production:write');
    if (!auth.ok) return auth.response;

    const parsed = workerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid worker payload' }, { status: 400 });
    }
    const { action: _a, ...rest } = parsed.data;
    const { data, error } = await db
      .from('kpp_workers')
      .insert({ ...rest, worker_code: rest.worker_code.toUpperCase(), created_by: auth.user.id })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'worker.created',
      entityType: 'worker',
      entityId: data.id,
      afterData: data
    });
    return NextResponse.json({ worker: data }, { status: 201 });
  }

  // Ledger payment / advance
  const auth = await requireAdminPermission('accounting:read');
  if (!auth.ok) {
    const prodAuth = await requireAdminPermission('production:write');
    if (!prodAuth.ok) return auth.response;
  }
  const activeAuth = auth.ok ? auth : await requireAdminPermission('production:write');
  if (!activeAuth.ok) return activeAuth.response;

  const parsed = ledgerEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid ledger entry' }, { status: 400 });
  }

  const d = parsed.data;
  const direction = d.entry_type === 'bonus' ? 'credit' : 'debit';
  const entryDate = d.entry_date || new Date().toISOString().slice(0, 10);

  const { data: ledgerRow, error } = await db
    .from('kpp_worker_ledger')
    .insert({
      worker_id: d.worker_id,
      entry_type: d.entry_type,
      direction,
      amount_inr: d.amount_inr,
      payment_method: d.payment_method,
      payment_reference: d.payment_reference ?? null,
      entry_date: entryDate,
      notes: d.notes ?? null,
      created_by: activeAuth.user.id
    })
    .select('*')
    .single();

  if (error || !ledgerRow) {
    return NextResponse.json({ error: error?.message || 'Failed to record ledger entry' }, { status: 400 });
  }

  // Record accounting journal entry for cash/bank outflow on wage payment or advance
  if (d.entry_type === 'wage_payment' || d.entry_type === 'advance_given') {
    const { data: journal } = await db
      .from('kpp_journal_entries')
      .insert({
        entry_number: `JE-WG-${Date.now().toString(36).toUpperCase()}`,
        entry_date: entryDate,
        period_month: entryDate.slice(0, 7),
        source_type: d.entry_type,
        source_id: ledgerRow.id,
        description: `Worker ${d.entry_type.replace('_', ' ')} (${d.payment_method})`,
        created_by: activeAuth.user.id
      })
      .select('id')
      .single();

    if (journal) {
      await db.from('kpp_journal_lines').insert([
        {
          journal_entry_id: journal.id,
          account_code: d.entry_type === 'wage_payment' ? '2200' : '1150',
          account_name: d.entry_type === 'wage_payment' ? 'Weaver Wages Payable' : 'Worker Advances Receivable',
          account_type: d.entry_type === 'wage_payment' ? 'liability' : 'asset',
          debit_inr: d.amount_inr,
          credit_inr: 0
        },
        {
          journal_entry_id: journal.id,
          account_code: '1010',
          account_name: 'Cash / Bank Clearing',
          account_type: 'asset',
          debit_inr: 0,
          credit_inr: d.amount_inr
        }
      ]);
    }
  }

  await recordAuditLog({
    actorUserId: activeAuth.user.id,
    actorEmail: activeAuth.user.email,
    actorRole: activeAuth.member.role,
    action: `worker.${d.entry_type}`,
    entityType: 'worker_ledger',
    entityId: ledgerRow.id,
    afterData: ledgerRow
  });

  return NextResponse.json({ ledgerEntry: ledgerRow }, { status: 201 });
}
