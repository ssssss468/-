import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import type { Contact, ProjectConfirmRequest } from '@shared/delivery-source/api.interface';
import { listContacts } from '@client/src/delivery/legacy/api/archive';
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
import { useCreateProjectFromTicket } from './useTicketDetail';

const projectSchema = z.object({
  name: z.string().trim().min(1, '请填写项目名称'),
  province: z.string().trim().min(1, '请填写省份'),
  city: z.string().trim().min(1, '请填写城市'),
  district: z.string().trim().min(1, '请填写区县'),
  address: z.string().trim().min(1, '请填写详细地址'),
  managerContactId: z.string().min(1, '请选择管理方联系人'),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

interface ProjectConfirmDialogProps {
  ticketId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ProjectConfirmDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ProjectConfirmDialogProps) => {
  const createProject = useCreateProjectFromTicket(ticketId);
  const { data: contactData, isLoading: contactsLoading } = useQuery({
    queryKey: ['archive', 'contacts', 'options'],
    queryFn: () => listContacts({ page: 1, pageSize: 200 }),
    retry: false,
  });

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: '',
      province: '',
      city: '',
      district: '',
      address: '',
      managerContactId: '',
    },
  });

  const contacts: Contact[] = contactData?.items ?? [];

  const onSubmit: SubmitHandler<ProjectFormValues> = async (values) => {
    const body: ProjectConfirmRequest = {
      name: values.name,
      address: values.address,
      province: values.province,
      city: values.city,
      district: values.district,
      managerContactId: values.managerContactId,
    };
    const submitted = await createProject
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>确认生成项目档案</DialogTitle>
          <DialogDescription>
            交付验收通过后，以本次交付信息生成项目档案。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    项目名称
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入项目名称" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="province"
                render={({ field }) => (
                  <FormItem className="min-w-[120px] flex-1">
                    <FormLabel>
                      省份
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="如 广东省" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem className="min-w-[120px] flex-1">
                    <FormLabel>
                      城市
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="如 佛山市" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="district"
                render={({ field }) => (
                  <FormItem className="min-w-[120px] flex-1">
                    <FormLabel>
                      区县
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="如 顺德区" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    详细地址
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入详细地址" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="managerContactId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    管理方联系人
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <Select
                    value={field.value === '' ? undefined : field.value}
                    onValueChange={field.onChange}
                    disabled={contactsLoading}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={contactsLoading ? '联系人加载中…' : '请选择管理方联系人'}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {contacts.map((contact: Contact) => (
                        <SelectItem key={contact.id} value={contact.id}>
                          {contact.name} · {contact.phone}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={createProject.isPending}>
                {createProject.isPending ? '生成中…' : '确认生成'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default ProjectConfirmDialog;
