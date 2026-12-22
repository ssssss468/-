import type { ReactNode } from 'react';
import type { DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { buildDeliveryReadonlyDetails } from '@shared/delivery-source/readonly-details';
import DeliveryReadonlyDetails from './DeliveryReadonlyDetails';

/** Presentation only; callers retain their authorized API and editable service-provider controls. */
export default function DeliveryReadonlyFields({ document, hideKeys, afterBasicInfo, allowProjectNavigation = false, projectAction, documentsAction }: {
  document: DeliveryFieldDocument; hideKeys?: string[]; afterBasicInfo?: ReactNode; allowProjectNavigation?: boolean; projectAction?: ReactNode; documentsAction?: ReactNode;
}) {
  return <DeliveryReadonlyDetails details={document.readonlyDetails ?? buildDeliveryReadonlyDetails(document)} hideKeys={hideKeys} afterBasicInfo={afterBasicInfo} allowProjectNavigation={allowProjectNavigation} projectAction={projectAction} documentsAction={documentsAction}/>;
}
