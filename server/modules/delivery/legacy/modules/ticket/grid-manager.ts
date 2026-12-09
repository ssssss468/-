import {sql} from 'drizzle-orm';
import {ticket,serviceGrid} from '../../database/schema';
/** Project management references the service-address grid, independently of execution account status. */
export const gridManagerId=sql`(SELECT CASE WHEN count(*)=1 THEN (array_agg(${serviceGrid.staffId}))[1] ELSE NULL END FROM ${serviceGrid} WHERE ${serviceGrid.status}='active' AND ${serviceGrid.province}=COALESCE(NULLIF(${ticket.deliveryFields}->>'province',''),${ticket.province}) AND ${serviceGrid.city}=COALESCE(NULLIF(${ticket.deliveryFields}->>'city',''),${ticket.city}) AND ${serviceGrid.district}=COALESCE(NULLIF(${ticket.deliveryFields}->>'district',''),${ticket.district}))`;
