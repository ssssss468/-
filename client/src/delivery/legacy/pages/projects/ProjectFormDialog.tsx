import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';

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
import { Switch } from '@client/src/delivery/legacy/components/ui/switch';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  WARRANTY_START_RULES,
  WARRANTY_START_RULE_LABELS,
  type Project,
  type SaveProjectRequest,
  type WarrantyStartRule,
} from '@shared/delivery-source/api.interface';

import {
  useCreateProjectMutation,
  useProjectOptionsQuery,
  useUpdateProjectMutation,
} from './use-project-data';

const SELECT_NONE = '__none__';

const projectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '请输入项目名称')
    .max(200, '项目名称最多 200 字'),
  province: z.string().max(32, '省份最多 32 字'),
  city: z.string().max(32, '城市最多 32 字'),
  district: z.string().max(32, '区县最多 32 字'),
  address: z
    .string()
    .trim()
    .min(1, '请输入详细地址')
    .max(255, '详细地址最多 255 字'),
  customerId: z.string(),
  managerContactId: z.string(),
  siteContactId: z.string(),
  gridId: z.string(),
  warrantyStartRule: z.string(),
  needSiteVisit: z.boolean(),
  projectTags: z.string().max(255, '项目标签最多 255 字'),
  remark: z.string().max(255, '备注最多 255 字'),
});

type ProjectFormInput = z.input<typeof projectFormSchema>;
type ProjectFormOutput = z.output<typeof projectFormSchema>;

const toFormValues = (project?: Project | null): ProjectFormInput => ({
  name: project?.name ?? '',
  province: project?.province ?? '',
  city: project?.city ?? '',
  district: project?.district ?? '',
  address: project?.address ?? '',
  customerId: project?.customerId ?? '',
  managerContactId: project?.managerContactId ?? '',
  siteContactId: project?.siteContactId ?? '',
  gridId: project?.gridId ?? '',
  warrantyStartRule: project?.warrantyStartRule ?? '',
  needSiteVisit: project?.needSiteVisit ?? true,
  projectTags: project?.projectTags ?? '',
  remark: project?.remark ?? '',
});

const toWarrantyRule = (value: string): WarrantyStartRule | undefined =>
  (WARRANTY_START_RULES as readonly string[]).includes(value)
    ? (value as WarrantyStartRule)
    : undefined;

interface ProjectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
  onSaved?: () => void;
}

const ProjectFormDialog = ({
  open,
  onOpenChange,
  project,
  onSaved,
}: ProjectFormDialogProps) => {
  const isEdit = Boolean(project);
  const optionsQuery = useProjectOptionsQuery();
  const createMutation = useCreateProjectMutation();
  const updateMutation = useUpdateProjectMutation(project?.id ?? '');

  const form = useForm<ProjectFormInput, unknown, ProjectFormOutput>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: toFormValues(project),
  });

  useEffect(() => {
    if (open) {
      form.reset(toFormValues(project));
    }
  }, [open, project, form]);

  const customerId = form.watch('customerId');
  const contacts = optionsQuery.data?.contacts ?? [];

  const contactOptions = useMemo(() => {
    if (!customerId) return contacts;
    return contacts.filter((contact) => contact.customerId === customerId);
  }, [contacts, customerId]);

  const customers = optionsQuery.data?.customers ?? [];
  const grids = optionsQuery.data?.grids ?? [];
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const onSubmit: SubmitHandler<ProjectFormOutput> = async (data) => {
    const request: SaveProjectRequest = {
      name: data.name,
      address: data.address,
      province: data.province || undefined,
      city: data.city || undefined,
      district: data.district || undefined,
      customerId: data.customerId || undefined,
      managerContactId: data.managerContactId || undefined,
      siteContactId: data.siteContactId || undefined,
      gridId: data.gridId || undefined,
      warrantyStartRule: toWarrantyRule(data.warrantyStartRule),
      needSiteVisit: data.needSiteVisit,
      projectTags: data.projectTags.trim() || undefined,
      remark: data.remark || undefined,
    };

    try {
      if (project) {
        await updateMutation.mutateAsync(request);
        toast.success('项目已更新');
      } else {
        await createMutation.mutateAsync(request);
        toast.success('项目已创建');
      }
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error(getErrorMessage(error, '项目保存失败，请稍后重试'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑项目' : '新建项目'}</DialogTitle>
          <DialogDescription>
            项目编号由系统按 PRJ-年月-序号 自动生成，联系人可按所选客户过滤。
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    项目名称
                    <span aria-hidden="true" className="text-destructive">
                      {' '}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="province"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>省份</FormLabel>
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
                  <FormItem>
                    <FormLabel>城市</FormLabel>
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
                  <FormItem>
                    <FormLabel>区县</FormLabel>
                    <FormControl>
                      <Input placeholder="如 南海区" {...field} />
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
                      {' '}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>管理方客户</FormLabel>
                    <Select
                      value={field.value || SELECT_NONE}
                      onValueChange={(value) => {
                        const next = value === SELECT_NONE ? '' : value;
                        field.onChange(next);
                        if (next !== customerId) {
                          form.setValue('managerContactId', '');
                          form.setValue('siteContactId', '');
                        }
                      }}
                    >
                      <FormControl>
                        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
                          <SelectValue placeholder="请选择客户" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_NONE}>暂不关联</SelectItem>
                        {customers.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}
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
                name="gridId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>所属服务网格</FormLabel>
                    <Select
                      value={field.value || SELECT_NONE}
                      onValueChange={(value) =>
                        field.onChange(value === SELECT_NONE ? '' : value)
                      }
                    >
                      <FormControl>
                        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
                          <SelectValue placeholder="请选择服务网格" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_NONE}>暂不分配</SelectItem>
                        {grids.map((grid) => (
                          <SelectItem key={grid.id} value={grid.id}>
                            {`${grid.name}（${grid.province}${grid.city}${grid.district}）`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="managerContactId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>管理方联系人</FormLabel>
                    <Select
                      value={field.value || SELECT_NONE}
                      onValueChange={(value) =>
                        field.onChange(value === SELECT_NONE ? '' : value)
                      }
                    >
                      <FormControl>
                        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
                          <SelectValue placeholder="请选择联系人" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_NONE}>暂不关联</SelectItem>
                        {contactOptions.map((contact) => (
                          <SelectItem key={contact.id} value={contact.id}>
                            {`${contact.name}（${contact.phone}）`}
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
                name="siteContactId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>现场联系人</FormLabel>
                    <Select
                      value={field.value || SELECT_NONE}
                      onValueChange={(value) =>
                        field.onChange(value === SELECT_NONE ? '' : value)
                      }
                    >
                      <FormControl>
                        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
                          <SelectValue placeholder="请选择联系人" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_NONE}>暂不关联</SelectItem>
                        {contactOptions.map((contact) => (
                          <SelectItem key={contact.id} value={contact.id}>
                            {`${contact.name}（${contact.phone}）`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="needSiteVisit"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-md border p-3">
                    <div className="space-y-0.5">
                      <FormLabel>需要勘察</FormLabel>
                      <p className="text-xs text-muted-foreground">
                        开启后项目可能需要安排勘察工单
                      </p>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="warrantyStartRule"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>质保起算规则</FormLabel>
                    <Select
                      value={field.value || SELECT_NONE}
                      onValueChange={(value) =>
                        field.onChange(value === SELECT_NONE ? '' : value)
                      }
                    >
                      <FormControl>
                        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
                          <SelectValue placeholder="请选择起算规则" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SELECT_NONE}>暂不设置</SelectItem>
                        {WARRANTY_START_RULES.map((rule) => (
                          <SelectItem key={rule} value={rule}>
                            {WARRANTY_START_RULE_LABELS[rule]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="projectTags"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>项目标签</FormLabel>
                  <FormControl>
                    <Input placeholder="多个标签用逗号分隔，如 重点客户,机场" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="remark"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>备注</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="补充项目背景或交付注意事项"
                      rows={3}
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
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default ProjectFormDialog;
