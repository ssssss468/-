import type { ReactNode } from 'react';
import type { DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { buildDeliveryReadonlyDetails } from '@shared/delivery-source/readonly-details';
import DeliveryReadonlyDetails from './DeliveryReadonlyDetails';

/** Presentation only; callers retain their authorized API and editable service-provider controls. */
export default function DeliveryReadonlyFields({ document, hideKeys, afterBasicInfo }: {
  document: DeliveryFieldDocument; hideKeys?: string[]; afterBasicInfo?: ReactNode;
}) {
  return <DeliveryReadonlyDetails details={document.readonlyDetails ?? buildDeliveryReadonlyDetails(document)} hideKeys={hideKeys} afterBasicInfo={afterBasicInfo} allowProjectNavigation/>;
}
