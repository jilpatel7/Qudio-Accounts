import "server-only";
import { and, isNull, sql, type SQL } from "drizzle-orm";
import { getDatabase } from "./db";
import { clientScope } from "./clients/access";
import { workScope } from "./operations/access";
import { requireFirm } from "./firms";
import { client } from "./db/client-schema";
import {
  scalar,
  searchPattern,
  pageWindow,
  type OperationSearch,
} from "./operations/reads";
export type SearchRecord = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
};
export async function searchRecords(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    q = scalar(search.q).trim().slice(0, 100),
    kind = scalar(search.kind),
    manager = ["owner", "admin"].includes(context.workspace.role);
  if (q.length < 2)
    return {
      records: [] as SearchRecord[],
      total: 0,
      page: 1,
      pages: 1,
      q,
      kind,
      canManage: manager,
    };
  const pattern = searchPattern(q),
    scope = and(
      clientScope(context),
      search.archived === "true" ? undefined : isNull(client.archivedAt),
    ),
    work = and(
      workScope(context),
      search.archived === "true" ? undefined : isNull(client.archivedAt),
    );
  const source: SQL = sql`select client.id,'client' kind,client.name title,client.kind detail,'/firm/'||${firmId}||'/clients/'||client.id href from client where ${scope} and (client.name ilike ${pattern} or client.pan ilike ${pattern} or client.gstin ilike ${pattern})
 union all select engagement.id,'engagement',engagement.name,client.name,'/firm/'||${firmId}||'/engagements/'||engagement.id from engagement join client on client.id=engagement.client_id where ${scope} and engagement.firm_id=${firmId} and (engagement.name ilike ${pattern} or client.name ilike ${pattern})
 union all select work_item.id,'work',work_item.title,client.name||' / '||work_item.period,'/firm/'||${firmId}||'/work/'||work_item.id from work_item join client on client.id=work_item.client_id where ${work} and (work_item.title ilike ${pattern} or work_item.period ilike ${pattern} or client.name ilike ${pattern})
 union all select document.id,'document',document.title,client.name,'/firm/'||${firmId}||'/documents/files/'||document.id from document join work_item on work_item.id=document.work_id join client on client.id=work_item.client_id where ${work} and document.latest_version>0 and (document.title ilike ${pattern} or client.name ilike ${pattern})
 union all select document_request.id,'request',document_request.title,client.name,'/firm/'||${firmId}||'/documents/requests/'||document_request.id from document_request join work_item on work_item.id=document_request.work_id join client on client.id=work_item.client_id where ${work} and (document_request.title ilike ${pattern} or client.name ilike ${pattern})
 union all select compliance_deadline.id,'deadline',compliance_deadline.title,client.name,'/firm/'||${firmId}||'/compliance/'||compliance_deadline.id from compliance_deadline join client on client.id=compliance_deadline.client_id left join work_item on work_item.id=compliance_deadline.work_id where ${scope} and (compliance_deadline.work_id is null or ${workScope(context)}) and (compliance_deadline.title ilike ${pattern} or client.name ilike ${pattern})
 union all select invoice.id,'invoice',coalesce(invoice.number,'Draft invoice'),client.name,'/firm/'||${firmId}||'/billing/'||invoice.id from invoice join client on client.id=invoice.client_id where ${manager} and ${scope} and invoice.firm_id=${firmId} and (invoice.number ilike ${pattern} or client.name ilike ${pattern})`;
  const filtered = sql`select * from (${source}) found ${kind && kind !== "all" ? sql`where kind=${kind}` : sql``}`,
    db = getDatabase(),
    totals = await db.execute<{ count: number }>(
      sql`select count(*)::int count from (${filtered}) found`,
    ),
    total = totals.rows[0].count,
    paging = pageWindow(total, search.page),
    records = await db.execute<SearchRecord>(
      sql`${filtered} order by title,kind,id limit 20 offset ${paging.offset}`,
    );
  return {
    records: records.rows,
    total,
    ...paging,
    q,
    kind,
    canManage: manager,
  };
}
