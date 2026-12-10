import {sql, type SQL} from 'drizzle-orm';
import {ticket,serviceGrid} from '../../database/schema';
export function gridAddressCondition(province: SQL, city: SQL, district: SQL, town: SQL): SQL {
 return sql`${serviceGrid.status}='active' AND ${serviceGrid.province}=${province} AND ${serviceGrid.city}=${city} AND ${serviceGrid.district}=${district} AND ( (${town}<>'' AND ${serviceGrid.town}=${town}) OR (${serviceGrid.town}='' AND NOT EXISTS (SELECT 1 FROM dly_service_grid finer WHERE finer.status='active' AND finer.province=${province} AND finer.city=${city} AND finer.district=${district} AND ${town}<>'' AND finer.town=${town})))`;
}
const province=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'province',''),${ticket.province})`,city=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'city',''),${ticket.city})`,district=sql`COALESCE(NULLIF(${ticket.deliveryFields}->>'district',''),${ticket.district})`,town=sql`COALESCE(${ticket.deliveryFields}->>'town','')`;
export const gridManagerId=sql`(SELECT CASE WHEN count(*)=1 THEN (array_agg(${serviceGrid.staffId}))[1] ELSE NULL END FROM ${serviceGrid} WHERE ${gridAddressCondition(province,city,district,town)})`;
