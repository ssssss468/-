import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import {
  TICKET_SOURCES,
  TICKET_SOURCE_LABELS,
  type Contact,
  type Project,
  type TicketSource,
} from '@shared/delivery-source/api.interface';
import { listContacts } from '@client/src/delivery/legacy/api/archive';
import type { CreateAftersalesTicketPayload } from '@client/src/delivery/legacy/api/ticket';
import { listProjects } from '@client/src/delivery/legacy/api/project';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { useCreateAftersalesTicket } from './useTickets';

const aftersalesSchema = z.object({
  projectId: z.string().min(1, '请选择项目'),
  contactId: z.string(),
  contactName: z.string().trim().min(1, '请填写联系人姓名'),
  contactPhone: z
    .string()
    .trim()
    .min(1, '请填写联系电话')
    .regex(/^[0-9+\-() ]{6,20}$/, '请填写有效的联系电话'),
  source: z.string().min(1, '请选择工单来源'),
  description: z.string().trim().min(1, '请填写故障描述'),
  faultPhotos: z.string(),
});

type AftersalesFormValues = z.infer<typeof aftersalesSchema>;

interface AftersalesCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const parsePhotoUrls = (value: string): string[] =>
  value
    .split(/[\n,，]/)
    .map((item: string) => item.trim())
    .filter((item: string) => item !== '');

const AftersalesCreateDialog = ({
  open,
  onOpenChange,
}: AftersalesCreateDialogProps) => {
  const createAftersales = useCreateAftersalesTicket();
  const { data: projectData, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects', 'options'],
    queryFn: () => listProjects({ page: 1, pageSize: 200 }),
    retry: false,
  });
  const { data: contactData, isLoading: contactsLoading } = useQuery({
    queryKey: ['archive', 'contacts', 'options'],
    queryFn: () => listContacts({ page: 1, pageSize: 200 }),
    retry: false,
  });

  const form = useForm<AftersalesFormValues>({
    resolver: zodResolver(aftersalesSchema),
    defaultValues: {
      projectId: '',
      contactId: '',
      contactName: '',
      contactPhone: '',
      source: 'phone',
      description: '',
      faultPhotos: '',
    },
  });

  const projects: Project[] = projectData?.items ?? [];
  const contacts: Contact[] = (contactData?.items ?? []).filter(
    (item: Contact) => item.status === 'active',
  );

  const selectContact = (contactId: string): void => {
    form.setValue('contactId', contactId);
    const contact = contacts.find((item: Contact) => item.id === contactId);
    if (contact) {
      form.setValue('contactName', contact.name);
      form.setValue('contactPhone', contact.phone);
    }
  };

  const onSubmit: SubmitHandler<AftersalesFormValues> = async (values) => {
    const photos = parsePhotoUrls(values.faultPhotos);
    const source =
      TICKET_SOURCES.find((item: TicketSource) => item === values.source) ?? 'phone';
    const body: CreateAftersalesTicketPayload = {
      projectId: values.projectId,
      contactId: values.contactId === '' ? undefined : values.contactId,
      contactName: values.contactName,
      contactPhone: values.contactPhone,
      source,
      description: values.description,
      faultPhotos: photos.length > 0 ? photos : undefined,
    };
    const created = await createAftersales
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (created) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建售后工单</DialogTitle>
          <DialogDescription>
            登记项目现场故障，派单后由服务人员上门处理。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="projectId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    选择项目
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <Select
                    value={field.value === '' ? undefined : field.value}
                    onValueChange={field.onChange}
                    disabled={projectsLoading}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={projectsLoading ? '项目加载中…' : '请选择项目'}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {projects.map((project: Project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.projectNo} · {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contactId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>选择联系人</FormLabel>
                  <Select
                    value={field.value === '' ? undefined : field.value}
                    onValueChange={selectContact}
                    disabled={contactsLoading}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={
                            contactsLoading ? '联系人加载中…' : '可选，选择后自动带出姓名电话'
                          }
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {contacts.map((contact: Contact) => (
                        <SelectItem key={contact.id} value={contact.id}>
                          {contact.name}（{contact.phone}）
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="contactName"
                render={({ field }) => (
                  <FormItem className="min-w-[160px] flex-1">
                    <FormLabel>
                      联系人姓名
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入联系人姓名" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contactPhone"
                render={({ field }) => (
                  <FormItem className="min-w-[160px] flex-1">
                    <FormLabel>
                      联系电话
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入联系电话" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="source"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    工单来源
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="请选择工单来源" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TICKET_SOURCES.map((item: TicketSource) => (
                        <SelectItem key={item} value={item}>
                          {TICKET_SOURCE_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    故障描述
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="故障现象、影响范围等" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="faultPhotos"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>故障照片链接</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="每行一个图片地址，可为空"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={createAftersales.isPending}>
                {createAftersales.isPending ? '创建中…' : '创建工单'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default AftersalesCreateDialog;
