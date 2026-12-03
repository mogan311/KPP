import { neon } from '@neondatabase/serverless';

export interface DbError {
  message: string;
  code?: string;
}

export interface DbResult<T = any[]> {
  data: T;
  error: DbError | null;
  count?: number | null;
}

type FilterOp =
  | { type: 'eq'; col: string; val: unknown }
  | { type: 'neq'; col: string; val: unknown }
  | { type: 'gt'; col: string; val: unknown }
  | { type: 'gte'; col: string; val: unknown }
  | { type: 'lt'; col: string; val: unknown }
  | { type: 'lte'; col: string; val: unknown }
  | { type: 'ilike'; col: string; val: string }
  | { type: 'in'; col: string; val: unknown[] }
  | { type: 'is'; col: string; val: unknown };

interface RelationSpec {
  alias: string;
  table: string;
  cols: string;
  inner: boolean;
}

const RELATION_MAP: Record<string, { fk: string; targetCol: string; many: boolean }> = {
  'kpp_invoices:kpp_invoice_lines': { fk: 'invoice_id', targetCol: 'id', many: true },
  'kpp_orders:kpp_order_items': { fk: 'order_id', targetCol: 'id', many: true },
  'kpp_journal_entries:kpp_journal_lines': { fk: 'journal_entry_id', targetCol: 'id', many: true },
  'kpp_work_orders:kpp_workers': { fk: 'worker_id', targetCol: 'id', many: false },
  'kpp_work_orders:kpp_products': { fk: 'product_id', targetCol: 'id', many: false },
  'kpp_production_receipts:kpp_workers': { fk: 'worker_id', targetCol: 'id', many: false },
  'kpp_production_receipts:kpp_products': { fk: 'product_id', targetCol: 'id', many: false },
  'kpp_production_receipts:kpp_work_orders': { fk: 'work_order_id', targetCol: 'id', many: false },
  'kpp_worker_ledger:kpp_workers': { fk: 'worker_id', targetCol: 'id', many: false },
  'kpp_material_issues:kpp_raw_material_batches': { fk: 'batch_id', targetCol: 'id', many: false },
  'kpp_material_issues:kpp_raw_material_types': { fk: 'material_type_id', targetCol: 'id', many: false },
  'kpp_raw_material_movements:kpp_raw_material_batches': { fk: 'batch_id', targetCol: 'id', many: false },
  'kpp_raw_material_movements:kpp_raw_material_types': { fk: 'material_type_id', targetCol: 'id', many: false },
  'kpp_raw_material_batches:kpp_raw_material_types': { fk: 'material_type_id', targetCol: 'id', many: false },
  'kpp_raw_material_batches:kpp_suppliers': { fk: 'supplier_id', targetCol: 'id', many: false },
  'kpp_cart_items:kpp_products': { fk: 'product_id', targetCol: 'id', many: false },
  'kpp_invoice_lines:kpp_invoices': { fk: 'invoice_id', targetCol: 'id', many: false }
};

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Missing DATABASE_URL environment variable for Neon PostgreSQL.');
  }
  return neon(url);
}

function safeIdent(name: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return `"${name}"`;
}

function parseSelectExpression(selectStr: string): { baseCols: string[]; relations: RelationSpec[] } {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of selectStr) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());

  const baseCols: string[] = [];
  const relations: RelationSpec[] = [];

  for (const part of parts) {
    const relMatch = part.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([a-zA-Z_][a-zA-Z0-9_]*)(!inner)?\s*\(([\s\S]+)\)$/);
    if (relMatch) {
      relations.push({
        alias: relMatch[1],
        table: relMatch[2],
        inner: Boolean(relMatch[3]),
        cols: relMatch[4].trim()
      });
    } else {
      baseCols.push(part);
    }
  }

  return { baseCols: baseCols.length ? baseCols : ['*'], relations };
}

class NeonQueryBuilder<T = any[]> implements PromiseLike<DbResult<T>> {
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private selectClause = '*';
  private selectOpts: { count?: 'exact'; head?: boolean } = {};
  private filters: FilterOp[] = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitVal: number | null = null;
  private singleMode: 'single' | 'maybeSingle' | null = null;
  private payload: unknown = null;
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};

  constructor(private readonly table: string) {}

  select(columns = '*', opts: { count?: 'exact'; head?: boolean } = {}) {
    if (this.op === 'select') {
      this.selectClause = columns;
      this.selectOpts = opts;
    } else {
      this.selectClause = columns;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Array<Record<string, unknown>>) {
    this.op = 'insert';
    this.payload = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.op = 'update';
    this.payload = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Array<Record<string, unknown>>,
    opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}
  ) {
    this.op = 'upsert';
    this.payload = values;
    this.upsertOpts = opts;
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: unknown) { this.filters.push({ type: 'eq', col, val }); return this; }
  neq(col: string, val: unknown) { this.filters.push({ type: 'neq', col, val }); return this; }
  gt(col: string, val: unknown) { this.filters.push({ type: 'gt', col, val }); return this; }
  gte(col: string, val: unknown) { this.filters.push({ type: 'gte', col, val }); return this; }
  lt(col: string, val: unknown) { this.filters.push({ type: 'lt', col, val }); return this; }
  lte(col: string, val: unknown) { this.filters.push({ type: 'lte', col, val }); return this; }
  ilike(col: string, val: string) { this.filters.push({ type: 'ilike', col, val }); return this; }
  in(col: string, val: unknown[]) { this.filters.push({ type: 'in', col, val }); return this; }
  is(col: string, val: unknown) { this.filters.push({ type: 'is', col, val }); return this; }

  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orders.push({ col, ascending: opts.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this as unknown as NeonQueryBuilder<any>;
  }

  maybeSingle() {
    this.singleMode = 'maybeSingle';
    return this as unknown as NeonQueryBuilder<any>;
  }

  then<TResult1 = DbResult<T>, TResult2 = never>(
    onfulfilled?: ((value: DbResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private buildWhere(params: unknown[], relationMap: Map<string, RelationSpec>): string {
    const clauses: string[] = [];
    for (const f of this.filters) {
      let colSql: string;
      if (f.col.includes('.')) {
        const [alias, relCol] = f.col.split('.', 2);
        const rel = relationMap.get(alias);
        if (rel) {
          colSql = `rel_${safeIdent(alias).replace(/"/g, '')}.${safeIdent(relCol)}`;
        } else {
          colSql = safeIdent(relCol);
        }
      } else {
        colSql = `t.${safeIdent(f.col)}`;
      }

      if (f.type === 'is') {
        clauses.push(f.val === null ? `${colSql} IS NULL` : `${colSql} IS NOT NULL`);
        continue;
      }
      if (f.type === 'in') {
        params.push(f.val);
        clauses.push(`${colSql} = ANY($${params.length})`);
        continue;
      }

      params.push(f.val);
      const idx = `$${params.length}`;
      switch (f.type) {
        case 'eq': clauses.push(`${colSql} = ${idx}`); break;
        case 'neq': clauses.push(`${colSql} <> ${idx}`); break;
        case 'gt': clauses.push(`${colSql} > ${idx}`); break;
        case 'gte': clauses.push(`${colSql} >= ${idx}`); break;
        case 'lt': clauses.push(`${colSql} < ${idx}`); break;
        case 'lte': clauses.push(`${colSql} <= ${idx}`); break;
        case 'ilike': clauses.push(`${colSql} ILIKE ${idx}`); break;
      }
    }
    return clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  }

  private async execute(): Promise<DbResult<T>> {
    try {
      const sql = getSql();
      const tbl = `public.${safeIdent(this.table)}`;

      if (this.op === 'insert' || this.op === 'upsert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload as Record<string, unknown>];
        if (!rows.length) return { data: [] as unknown as T, error: null };

        const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
        const params: unknown[] = [];
        const valueTuples = rows.map((row) => {
          const placeholders = cols.map((c) => {
            const val = row[c];
            params.push(val === undefined ? null : val);
            return `$${params.length}`;
          });
          return `(${placeholders.join(', ')})`;
        });

        let conflictClause = '';
        if (this.op === 'upsert') {
          const conflictCols = String(this.upsertOpts.onConflict || 'id')
            .split(',')
            .map((c) => safeIdent(c.trim()))
            .join(', ');
          if (this.upsertOpts.ignoreDuplicates) {
            conflictClause = `ON CONFLICT (${conflictCols}) DO NOTHING`;
          } else {
            const conflictSet = new Set(String(this.upsertOpts.onConflict || 'id').split(',').map((c) => c.trim()));
            const updateCols = cols.filter((c) => !conflictSet.has(c));
            conflictClause = updateCols.length
              ? `ON CONFLICT (${conflictCols}) DO UPDATE SET ${updateCols.map((c) => `${safeIdent(c)} = EXCLUDED.${safeIdent(c)}`).join(', ')}`
              : `ON CONFLICT (${conflictCols}) DO NOTHING`;
          }
        }

        const q = `INSERT INTO ${tbl} (${cols.map(safeIdent).join(', ')}) VALUES ${valueTuples.join(', ')} ${conflictClause} RETURNING *`;
        const resRows = await sql.query(q, params);
        return this.formatResult(resRows);
      }

      if (this.op === 'update') {
        const row = this.payload as Record<string, unknown>;
        const cols = Object.keys(row);
        const params: unknown[] = [];
        const sets = cols.map((c) => {
          params.push(row[c] === undefined ? null : row[c]);
          return `${safeIdent(c)} = $${params.length}`;
        });
        const whereSql = this.buildWhere(params, new Map()).replace(/\bt\./g, '');
        const q = `UPDATE ${tbl} SET ${sets.join(', ')} ${whereSql} RETURNING *`;
        const resRows = await sql.query(q, params);
        return this.formatResult(resRows);
      }

      if (this.op === 'delete') {
        const params: unknown[] = [];
        const whereSql = this.buildWhere(params, new Map()).replace(/\bt\./g, '');
        const q = `DELETE FROM ${tbl} ${whereSql} RETURNING *`;
        const resRows = await sql.query(q, params);
        return this.formatResult(resRows);
      }

      // SELECT
      const { baseCols, relations } = parseSelectExpression(this.selectClause);
      const relationMap = new Map<string, RelationSpec>();
      relations.forEach((r) => relationMap.set(r.alias, r));

      const params: unknown[] = [];

      if (this.selectOpts.head && this.selectOpts.count === 'exact') {
        const whereSql = this.buildWhere(params, relationMap);
        const cntRows = await sql.query(`SELECT count(*)::int AS cnt FROM ${tbl} t ${whereSql}`, params);
        return { data: null as unknown as T, error: null, count: Number(cntRows[0]?.cnt ?? 0) };
      }

      // Join !inner many-to-one relations in SQL for filtering
      const joinClauses: string[] = [];
      for (const rel of relations) {
        const meta = RELATION_MAP[`${this.table}:${rel.table}`];
        if (meta && !meta.many) {
          const jAlias = `rel_${rel.alias}`;
          joinClauses.push(
            `${rel.inner ? 'INNER' : 'LEFT'} JOIN public.${safeIdent(rel.table)} ${jAlias} ON ${jAlias}.${safeIdent(meta.targetCol)} = t.${safeIdent(meta.fk)}`
          );
        }
      }

      const selectColsSql = baseCols
        .map((c) => (c.trim() === '*' ? 't.*' : `t.${safeIdent(c.trim())}`))
        .join(', ');
      const whereSql = this.buildWhere(params, relationMap);
      const orderSql = this.orders.length
        ? `ORDER BY ${this.orders.map((o) => `t.${safeIdent(o.col)} ${o.ascending ? 'ASC' : 'DESC'}`).join(', ')}`
        : '';
      const limitSql = this.limitVal != null ? `LIMIT ${Number(this.limitVal)}` : '';

      const baseQuery = `SELECT ${selectColsSql} FROM ${tbl} t ${joinClauses.join(' ')} ${whereSql} ${orderSql} ${limitSql}`;
      const rows = (await sql.query(baseQuery, params)) as Array<Record<string, unknown>>;

      // Hydrate requested relations cleanly
      if (relations.length && rows.length) {
        for (const rel of relations) {
          const meta = RELATION_MAP[`${this.table}:${rel.table}`];
          if (!meta) continue;
          const relSelect = rel.cols === '*' ? '*' : rel.cols.split(',').map((c) => safeIdent(c.trim())).join(', ');

          if (meta.many) {
            const parentIds = Array.from(new Set(rows.map((r) => r[meta.targetCol]).filter(Boolean)));
            if (!parentIds.length) {
              rows.forEach((r) => { r[rel.alias] = []; });
              continue;
            }
            const childRows = (await sql.query(
              `SELECT ${relSelect === '*' ? '*' : `${safeIdent(meta.fk)}, ${relSelect}`} FROM public.${safeIdent(rel.table)} WHERE ${safeIdent(meta.fk)} = ANY($1)`,
              [parentIds]
            )) as Array<Record<string, unknown>>;
            const grouped = new Map<unknown, Array<Record<string, unknown>>>();
            for (const c of childRows) {
              const key = c[meta.fk];
              const list = grouped.get(key) || [];
              list.push(c);
              grouped.set(key, list);
            }
            rows.forEach((r) => {
              r[rel.alias] = grouped.get(r[meta.targetCol]) || [];
            });
          } else {
            const fkIds = Array.from(new Set(rows.map((r) => r[meta.fk]).filter(Boolean)));
            if (!fkIds.length) {
              rows.forEach((r) => { r[rel.alias] = null; });
              continue;
            }
            const targetRows = (await sql.query(
              `SELECT ${relSelect === '*' ? '*' : `${safeIdent(meta.targetCol)}, ${relSelect}`} FROM public.${safeIdent(rel.table)} WHERE ${safeIdent(meta.targetCol)} = ANY($1)`,
              [fkIds]
            )) as Array<Record<string, unknown>>;
            const byId = new Map(targetRows.map((tr) => [tr[meta.targetCol], tr]));
            rows.forEach((r) => {
              r[rel.alias] = byId.get(r[meta.fk]) || null;
            });
          }
        }
      }

      return this.formatResult(rows);
    } catch (err) {
      return {
        data: (this.singleMode ? null : []) as unknown as T,
        error: { message: err instanceof Error ? err.message : String(err) }
      };
    }
  }

  private formatResult(rows: Array<Record<string, unknown>>): DbResult<T> {
    if (this.singleMode === 'single') {
      if (!rows.length) {
        return { data: null as unknown as T, error: { message: 'Row not found' } };
      }
      return { data: rows[0] as unknown as T, error: null };
    }
    if (this.singleMode === 'maybeSingle') {
      return { data: (rows[0] ?? null) as unknown as T, error: null };
    }
    return { data: rows as unknown as T, error: null };
  }
}

export function createNeonDbClient() {
  const sql = getSql();

  return {
    from<T = any[]>(table: string) {
      return new NeonQueryBuilder<T>(table);
    },

    async rpc<T = any>(fnName: string, args: Record<string, unknown> = {}): Promise<DbResult<T>> {
      try {
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(fnName)) {
          throw new Error(`Invalid RPC function name: ${fnName}`);
        }
        const keys = Object.keys(args);
        const params: unknown[] = [];
        const argList = keys
          .map((k) => {
            if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k)) {
              throw new Error(`Invalid RPC argument: ${k}`);
            }
            const raw = args[k];
            const isJson = raw !== null && typeof raw === 'object';
            params.push(isJson ? JSON.stringify(raw) : raw === undefined ? null : raw);
            return `${k} := $${params.length}${isJson ? '::jsonb' : ''}`;
          })
          .join(', ');

        const rows = (await sql.query(`SELECT public.${fnName}(${argList}) AS result`, params)) as Array<{ result: T }>;
        return { data: (rows[0]?.result ?? null) as T, error: null };
      } catch (err) {
        return {
          data: null as unknown as T,
          error: { message: err instanceof Error ? err.message : String(err) }
        };
      }
    },

    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: Buffer | Uint8Array, opts: { contentType?: string; upsert?: boolean } = {}) {
            try {
              const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
              const hex = '\\x' + buf.toString('hex');
              await sql.query(
                `INSERT INTO public.kpp_media_files (bucket, path, content_type, size_bytes, data)
                 VALUES ($1, $2, $3, $4, $5::bytea)
                 ON CONFLICT (bucket, path) DO UPDATE SET
                   content_type = EXCLUDED.content_type,
                   size_bytes = EXCLUDED.size_bytes,
                   data = EXCLUDED.data`,
                [bucket, path, opts.contentType || 'application/octet-stream', buf.length, hex]
              );
              return { data: { path }, error: null };
            } catch (err) {
              return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
            }
          },

          getPublicUrl(path: string) {
            const clean = String(path || '').replace(/^\/+/, '');
            const rel = `/api/media/${encodeURIComponent(bucket)}/${clean}`;
            const rawBase = (process.env.RENDER_EXTERNAL_URL || process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '');
            const base = rawBase && !rawBase.includes('localhost') ? rawBase : '';
            return { data: { publicUrl: base ? `${base}${rel}` : rel } };
          }
        };
      }
    }
  };
}

export const createServiceRoleClient = createNeonDbClient;
