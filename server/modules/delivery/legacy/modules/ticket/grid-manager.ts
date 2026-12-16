import {getTableName, sql, type SQL} from 'drizzle-orm';
import {ticket,serviceGrid} from '../../database/schema';
function gridColumns(qualifier: string) {
 const column = (name: string) => sql`COALESCE(${sql.identifier(qualifier)}.${sql.identifier(name)},'')`;
 return {status:column('status'),province:column('province'),city:column('city'),district:column('district'),town:column('town')};
}
export function gridAddressCondition(province: SQL, city: SQL, district: SQL, town: SQL): SQL {
 const current=gridColumns(getTableName(serviceGrid)),finer=gridColumns('finer');
 const covers=(columns:ReturnType<typeof gridColumns>)=>sql`${columns.status}='active' AND ${columns.province}<>'' AND ${columns.province}=${province}
   AND (${columns.city}='' OR ${columns.city}=${city})
   AND (${columns.district}='' OR ${columns.district}=${district})
   AND (${columns.town}='' OR ${columns.town}=${town})
   AND (${columns.city}<>'' OR (${columns.district}='' AND ${columns.town}=''))
   AND (${columns.district}<>'' OR ${columns.town}='')`;
 const specificity=(columns:ReturnType<typeof gridColumns>)=>sql`CASE WHEN ${columns.town}<>'' THEN 3 WHEN ${columns.district}<>'' THEN 2 WHEN ${columns.city}<>'' THEN 1 ELSE 0 END`;
 return sql`${covers(current)} AND NOT EXISTS (SELECT 1 FROM ${serviceGrid} finer WHERE ${covers(finer)} AND (${specificity(finer)})>(${specificity(current)}))`;
}
const province=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'province',''),${ticket.province})`,city=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'city',''),${ticket.city})`,district=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'district',''),${ticket.district})`,town=sql`COALESCE(${ticket.deliveryFields}->>'town','')`;
export const gridManagerId=sql`(SELECT CASE WHEN count(*)=1 THEN (array_agg(${serviceGrid.staffId}))[1] ELSE NULL END FROM ${serviceGrid} WHERE ${gridAddressCondition(province,city,district,town)})`;
