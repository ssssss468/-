import { useEffect, useState } from 'react';
import { Alert, Form, Input, Select, Button, DatePicker } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  type LicenseOptionData,
  LICENSE_MPGS_OPTIONS,
  LICENSE_CLOUD_OPTIONS,
  LICENSE_EXPIRY_OPTIONS,
  LICENSE_BRAND_OPTIONS,
  LICENSE_DAY_OPTIONS,
  licenseVisibility,
} from '@shared/delivery-source/license.interface';
export default function LicenseCreateForm() {
  const [form] = Form.useForm();
  const [dict, setDict] = useState<LicenseOptionData | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  const apply = Form.useWatch('apply_type', form) ?? 0,
    software = Form.useWatch('software_type', form),
    expiry = Form.useWatch('expire_time', form),
    brand = Form.useWatch('equipment_brand', form),
    environment = Form.useWatch('develop_environment', form);
  const show = licenseVisibility(apply, software, expiry, brand);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setDict(null);
    setError('');
    http
      .post<{ data: LicenseOptionData }>('/api/delivery-migrated/software-licenses/options', { apply_type: apply })
      .then((r) => {
        const data = r.data.data;
        if (
          !Array.isArray(data?.software_type) ||
          !Array.isArray(data?.apply_type) ||
          !Array.isArray(data?.resign_type)
        )
          throw Error();
        if (!cancelled) {
          setDict(data);
          if (apply === 1 && data.is_dealer)
            form.setFieldsValue({
              valid_days: 30,
              time_from: dayjs().format('YYYY-MM-DD'),
              time_to: dayjs().add(30, 'days').format('YYYY-MM-DD'),
              expire_time: 0,
            });
        }
      })
      .catch(() => {
        if (!cancelled) setError('授权系统下拉字典尚未接通，软件类型和注册类型暂不可选。');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apply, form]);
  const select = (
    name: string,
    label: string,
    options: Array<{ label: string; value: string | number }>,
    required = true,
    disabled = false,
  ) => (
    <Form.Item name={name} label={label} required={required}>
      <Select options={options} disabled={disabled} loading={loading} placeholder="请选择" />
    </Form.Item>
  );
  const input = (name: string, label: string, disabled = false, required = false) => (
    <Form.Item name={name} label={label} required={required}>
      <Input disabled={disabled} />
    </Form.Item>
  );
  return (
    <Form form={form} layout="vertical" initialValues={{ apply_type: 0 }} preserve={false}>
      {error && <Alert type="warning" message={error} className="mb-4" />}
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        <Form.Item name="apply_type" label="申请类型" required>
          <Select
            options={
              dict
                ? dict.apply_type.map((label, value) => ({ label, value }))
                : [{ label: '常规软件授权', value: 0 }]
            }
            onChange={() => {
              form.setFieldsValue({
                software_type: undefined,
                resign_type: undefined,
                mpgsType: undefined,
                cloudAccesstype: undefined,
                check_func: [],
                valid_days: undefined,
              });
            }}
          />
        </Form.Item>
        {apply === 3 &&
          select(
            'develop_environment',
            '开发环境',
            ['正式环境（包含测试环境）', '测试环境'].map((label) => ({ label, value: label })),
          )}
        {input('pro_name', '子系统名称', false, true)}
        {environment !== '测试环境' && input('related_project_name', '关联项目', true)}
        {select(
          'software_type',
          '软件类型',
          dict?.software_type.map((item) => ({ label: item.name, value: item.id })) ?? [],
          true,
          !dict,
        )}
        {show.mpgs && select('mpgsType', 'MPGS类型', LICENSE_MPGS_OPTIONS)}
        {show.cloud && select('cloudAccesstype', '云门禁类型', LICENSE_CLOUD_OPTIONS)}
        {input('seller_user', '销售负责人', true, environment !== '测试环境')}
        {apply !== 3 && (
          <Form.Item name="service_company" label="服务单位" required>
            <Select disabled placeholder="服务单位来源待接通" />
          </Form.Item>
        )}
        {input('park_code', '车场编码', true)}
        {apply === 3 &&
          select(
            'project_cooperation_mode',
            '项目合作模式',
            ['设备买卖', '时长置换', '承包运营', '服务分期'].map((label) => ({
              label,
              value: label,
            })),
          )}
        {show.registration &&
          select(
            'resign_type',
            '注册类型',
            dict?.resign_type.map((label, value) => ({ label, value })) ?? [],
            true,
            !dict,
          )}
        {show.specialRegistration && (
          <Form.Item label="注册类型" required>
            <Input value="特殊注册" disabled />
          </Form.Item>
        )}
        {environment !== '测试环境' && input('contract_code', '合同编号', true, true)}
        {apply !== 3 && input('contract_pro_name', 'ERP项目名', true)}
        {show.brand && select('equipment_brand', '设备品牌', LICENSE_BRAND_OPTIONS)}
        {show.otherBrand && input('equipment_brand_other', '设备其他品牌', false, true)}
        {show.expiry && (
          <Form.Item name="expire_time" label="授权时间" required>
            <Select
              options={LICENSE_EXPIRY_OPTIONS}
              onChange={(value) =>
                form.setFieldsValue({
                  time_from: dayjs().format('YYYY-MM-DD'),
                  time_to: value === -1 ? '2999-01-01' : undefined,
                  valid_days: value === -1 ? -1 : 0,
                })
              }
            />
          </Form.Item>
        )}
        {show.dateRange && (
          <Form.Item name="time_range" label="起始时间" required>
            <DatePicker.RangePicker
              className="w-full"
              onChange={(dates) =>
                form.setFieldsValue({
                  time_from: dates?.[0]?.format('YYYY-MM-DD'),
                  time_to: dates?.[1]?.format('YYYY-MM-DD'),
                })
              }
            />
          </Form.Item>
        )}
        {show.mac && input('mac_addr', 'MAC地址', false, true)}
        {show.projectNumber && input('pro_sno', '项目编号', false, true)}
        {show.projectSerial && input('pro_serial', '项目序列号')}
        {show.days && (
          <Form.Item name="valid_days" label="有效天数" required>
            <Select
              disabled={dict?.is_dealer}
              options={LICENSE_DAY_OPTIONS}
              onChange={(days) =>
                form.setFieldsValue({
                  time_from: dayjs().format('YYYY-MM-DD'),
                  time_to: dayjs().add(days, 'days').format('YYYY-MM-DD'),
                  expire_time: 0,
                })
              }
            />
          </Form.Item>
        )}
        {apply === 2 && (
          <>
            <Form.Item name="time_range" label="开通起始时间" required>
              <DatePicker.RangePicker />
            </Form.Item>
            <Form.Item name="check_func" label="申请功能" required>
              <Select
                mode="multiple"
                disabled={!dict}
                options={dict?.func_list.map((value) => ({ label: value, value })) ?? []}
              />
            </Form.Item>
          </>
        )}
        {apply === 3 && environment === '测试环境' && input('pro_user', '项目负责人', false, true)}
        {apply === 3 && input('operator_name', '车场运营商名称', false, true)}
        {show.channels && (
          <Form.Item label="申请通道" required>
            <Alert message="通道明细接口尚未接通" />
          </Form.Item>
        )}
        <Form.Item name="remark" label="备注">
          <Input.TextArea />
        </Form.Item>
        <Form.Item label="申请文件">
          <Button disabled>上传（文件服务待接入）</Button>
        </Form.Item>
      </div>
      <Button type="primary" disabled>
        提交申请（接口权限映射待接入）
      </Button>
    </Form>
  );
}
