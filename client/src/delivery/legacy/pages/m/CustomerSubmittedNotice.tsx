export default function CustomerSubmittedNotice() {
  return (
    <p
      role="status"
      className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
    >
      该工单已提交评价，不能重复提交。
    </p>
  );
}
