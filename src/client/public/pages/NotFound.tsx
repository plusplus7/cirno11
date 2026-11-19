import { EmptyState } from '../components/EmptyState';

export default function NotFound({ navigate }: { navigate: (path: string) => void }) {
  return (
    <section className="page">
      <EmptyState
        title="页面未找到"
        body="这个地址不属于当前公开档案。"
        actionLabel="回到主页"
        actionHref="/"
        navigate={navigate}
      />
    </section>
  );
}
