import { ExternalLink, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const main = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const external = 'https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy';

const sections = [
  {
    title: '售后',
    entries: [
      {
        title: '客户售后提单入口',
        url: 'https://m9odojouw5.feishuapp.com/app/app_17kgdx9mgbn/',
        login: '客户使用登记的手机号和短信验证码登录。',
        usage: '仅可为联系人关系有效且已开通提单权限的项目报修。可查看本人历史工单。',
      },
      {
        title: '服务人员售后工单入口',
        url: main + '/my-work-orders',
        login: '从飞书打开，已有飞书会话时可免输验证码。飞书账号须绑定在岗服务人员。',
        usage: '项目指定接单人优先。我方负责的项目缺少指定接单人时跟随网格负责人，经销商项目跟随负责经销商的默认接单人。',
      },
      {
        title: '外派人员售后工单入口',
        url: external + '/my-work-orders',
        login: '手机浏览器使用档案登记手机号和短信验证码登录。从飞书打开可走飞书授权，需有应用访问权限。',
        usage: '仅查看和办理与本人相关的售后工单。',
      },
    ],
  },
  {
    title: '交付',
    entries: [
      {
        title: '业务交付工单提单入口',
        url: main + '/delivery/m/create',
        login: '通过飞书登录即可提单，入口对已登录用户开放。',
        usage: '输入完整销售合同编号，填写现场联系人和服务地址。施工及调试要求按合同带出。',
      },
      {
        title: '服务人员交付工单入口',
        url: main + '/delivery/m',
        login: '从飞书打开，使用已绑定的飞书账号登录。',
        usage: '按任务分派和节点权限查看、办理施工、调试及验收任务。',
      },
      {
        title: '交付工单入口',
        url: main + '/delivery/m',
        login: '分享给服务人员或外部服务商，从飞书或手机浏览器打开；外部人员使用档案登记手机号和短信验证码登录。',
        usage: '按任务分派和节点权限查看、办理施工、调试及验收任务；外部账号不显示创建工单入口。',
      },
    ],
  },
  {
    title: '软件授权',
    entries: [
      {
        title: '软件授权申请手机端入口',
        url: main + '/delivery/m/license',
        login: '从飞书打开，使用已绑定的账号登录；需具备软件授权申请权限。',
        usage: '在手机上发起软件授权申请，查看申请列表、申请详情和审批进度。',
      },
    ],
  },
];

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success('入口链接已复制');
  } catch {
    toast.error('复制失败，请长按或右键「打开入口」复制链接');
  }
}

export default function CommonEntriesPage() {
  return <div className="mx-auto max-w-7xl space-y-7">
    <header className="page-heading"><h1>常用入口</h1></header>
    {sections.map((section) => (
      <section key={section.title} className="space-y-3" aria-label={section.title}>
        <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {section.entries.map((entry) => (
            <article key={entry.title} className="flex min-w-0 flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-semibold text-slate-900">{entry.title}</h3>
              <dl className="flex-1 space-y-3 text-sm leading-relaxed text-slate-600">
                <div><dt className="font-medium text-slate-800">登录方式</dt><dd>{entry.login}</dd></div>
                <div><dt className="font-medium text-slate-800">使用说明</dt><dd>{entry.usage}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button asChild size="sm">
                  <UniversalLink to={entry.url} target="_blank" rel="noopener noreferrer" aria-label={'打开' + entry.title}>
                    <ExternalLink size={15} aria-hidden="true" />打开入口
                  </UniversalLink>
                </Button>
                <Button type="button" size="sm" variant="outline" aria-label={'复制' + entry.title + '链接'}
                  onClick={() => void copyLink(entry.url)}>
                  <Link2 size={15} aria-hidden="true" />复制链接
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>
    ))}
  </div>;
}
