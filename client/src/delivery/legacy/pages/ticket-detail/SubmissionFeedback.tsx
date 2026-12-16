import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@client/src/delivery/legacy/components/ui/dialog';

export type SubmissionIssue = { label: string; go: () => void };
export function SubmissionFeedback({ title, issues, close }: { title: string; issues: SubmissionIssue[]; close: () => void }) {
  return <Dialog open={issues.length > 0} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>{title}暂不能提交</DialogTitle>
        <DialogDescription>尚未填写完整，请补齐以下内容后再提交。已填写内容会保留在当前页面，可暂存后继续。</DialogDescription>
      </DialogHeader>
      <ul className="space-y-2" aria-label="提交待补内容">
        {issues.map((issue, index) => <li key={index}><Button variant="outline" className="h-auto min-h-11 w-full justify-between gap-3 whitespace-normal text-left"
          onClick={() => { close(); issue.go(); }}><span>{issue.label}</span><span className="shrink-0 text-primary">去补充</span></Button></li>)}
      </ul>
      <Button onClick={close}>继续填写</Button>
    </DialogContent>
  </Dialog>;
}
