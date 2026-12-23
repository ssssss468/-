import DateRangeFilter from '@/components/filters/DateRangeFilter';
import { Input } from '@client/src/components/ui/input';
import { Button } from '@client/src/components/ui/button';
import { Label } from '@client/src/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@client/src/components/ui/select';
import {
  DELIVERY_NODE_LABELS,
  getTicketStatusLabel,
  type TicketType,
  type DeliveryNode,
} from '@shared/delivery-source/api.interface';
import {
  deliveryDisplayStatusLabel,
  deliveryNodeStatusFilterOptions,
  type DeliveryNodeKey,
} from '@shared/delivery-source/node-status';
import { TICKET_TYPE_STATUSES } from './format';
export interface TicketColumnFilters {
  ticketNo: string;
  projectName: string;
  projectManagerName: string;
  salesName: string;
  contractNo: string;
  currentNode: string;
  status: string;
  constructionStatus: string;
  debuggingStatus: string;
  acceptanceStatus: string;
  createdStart: string;
  createdEnd: string;
}
export const emptyTicketFilters: TicketColumnFilters = {
  ticketNo: '',
  projectName: '',
  projectManagerName: '',
  salesName: '',
  contractNo: '',
  currentNode: 'all',
  status: 'all',
  constructionStatus: 'all',
  debuggingStatus: 'all',
  acceptanceStatus: 'all',
  createdStart: '',
  createdEnd: '',
};
export default function TicketListFilters({
  value,
  onChange,
  onSearch,
  onReset,
  ticketType,
}: {
  value: TicketColumnFilters;
  onChange: (v: TicketColumnFilters) => void;
  onSearch: () => void;
  onReset: () => void;
  ticketType: TicketType;
}) {
  const allowed: Record<string, string[]> = {
    construction: [
      'pending_dispatch',
      'pending_construction',
      'in_progress',
      'pending_internal_acceptance',
      'pending_customer_acceptance',
      'completed',
    ],
    debugging: [
      'pending_subsystem',
      'pending_debug_approval',
      'pending_debugging',
      'pending_customer_acceptance',
      'pending_internal_acceptance',
      'completed',
    ],
    acceptance: ['pending_acceptance', 'completed'],
  };
  const statuses = TICKET_TYPE_STATUSES[ticketType].filter(
    (v) =>
      ticketType !== 'delivery' ||
      value.currentNode === 'all' ||
      allowed[value.currentNode]?.includes(v),
  );
  const nodeStatusFilters = [
    ['constructionStatus', 'construction', '施工状态'],
    ['debuggingStatus', 'debugging', '调试状态'],
    ['acceptanceStatus', 'acceptance', '验收状态'],
  ] as const;
  const update = (key: keyof TicketColumnFilters, v: string) => onChange({ ...value, [key]: v });
  return (
    <form
      className="mt-4 grid items-start gap-x-4 gap-y-5 rounded-xl border bg-background p-5 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch();
      }}
    >
      <div className="space-y-1.5 ">
        <Label>创建时间</Label>
        <DateRangeFilter
          start={value.createdStart}
          end={value.createdEnd}
          onChange={(createdStart, createdEnd) => onChange({ ...value, createdStart, createdEnd })}
        />
      </div>
      {(
        [
          ['ticketNo', '工单号'],
          ['projectName', '项目名称'],
          ['projectManagerName', '项目负责人'],
        ] as const
      ).map(([key, label]) => (
        <div className="space-y-1.5" key={key}>
          <Label htmlFor={'filter-' + key}>{label}</Label>
          <Input
            id={'filter-' + key}
            value={value[key]}
            placeholder={'请输入' + label}
            onChange={(e) => update(key, e.target.value)}
            maxLength={key === 'projectName' ? 200 : 100}
          />
        </div>
      ))}
      <div className="space-y-1.5">
        <Label htmlFor="filter-salesName">销售负责人</Label>
        <Input
          id="filter-salesName"
          value={value.salesName}
          onChange={(e) => update('salesName', e.target.value)}
          placeholder="请输入销售负责人"
          maxLength={100}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-contractNo">销售合同</Label>
        <Input
          id="filter-contractNo"
          placeholder="请输入销售合同"
          value={value.contractNo}
          onChange={(e) => update('contractNo', e.target.value)}
        />
      </div>
      {ticketType === 'delivery' && nodeStatusFilters.map(([key, node, label]) => (
        <div className="space-y-1.5" key={key}>
          <Label htmlFor={`filter-${key}`}>{label}</Label>
          <Select value={value[key]} onValueChange={(v) => update(key, v)}>
            <SelectTrigger className="w-full" id={`filter-${key}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              {deliveryNodeStatusFilterOptions(node).map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
      <div className="space-y-1.5">
        <Label htmlFor="filter-node">当前节点</Label>
        <Select
          disabled={ticketType !== 'delivery'}
          value={value.currentNode}
          onValueChange={(v) => onChange({ ...value, currentNode: v, status: 'all' })}
        >
          <SelectTrigger className="w-full" id="filter-node">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部节点</SelectItem>
            {Object.entries(DELIVERY_NODE_LABELS).map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-status">当前节点状态</Label>
        <Select value={value.status} onValueChange={(v) => update('status', v)}>
          <SelectTrigger className="w-full" id="filter-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            {statuses.map((status) => (
              <SelectItem key={status} value={status}>
                {ticketType === 'delivery'
                  ? deliveryDisplayStatusLabel(
                      status,
                      value.currentNode === 'all' ? null : (value.currentNode as DeliveryNodeKey),
                    )
                  : getTicketStatusLabel(status, ticketType, null)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit">查询</Button>
        <Button type="button" variant="ghost" onClick={onReset}>
          重置
        </Button>
      </div>
    </form>
  );
}
