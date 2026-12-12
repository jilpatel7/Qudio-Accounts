import "server-only";
import { and, isNull, sql } from "drizzle-orm";
import { portalPublication as p } from "../db/portal-schema";

// Supporting versions additionally depend on their request staying shared.
export function visiblePublication() {
  return and(
    isNull(p.withdrawnAt),
    sql`(
    (${p.workId} is not null and exists(select 1 from work_item w where w.id=${p.workId} and w.firm_id=${p.firmId} and w.client_id=${p.clientId})) or
    (${p.requestId} is not null and exists(select 1 from document_request r where r.id=${p.requestId} and r.firm_id=${p.firmId} and r.client_id=${p.clientId})) or
    (${p.invoiceId} is not null and exists(select 1 from invoice i where i.id=${p.invoiceId} and i.firm_id=${p.firmId} and i.client_id=${p.clientId} and i.number is not null and i.state in ('issued','void'))) or
    (${p.versionId} is not null and exists(select 1 from document_version v join document d on d.id=v.document_id join document_upload u on u.id=v.upload_id where v.id=${p.versionId} and v.firm_id=${p.firmId} and v.client_id=${p.clientId} and u.state='published' and (d.request_id is null or exists(select 1 from portal_publication rp where rp.request_id=d.request_id and rp.withdrawn_at is null))))
  )`,
  );
}
