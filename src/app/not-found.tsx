import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-5xl flex-col justify-center px-6">
      <p className="text-xs tracking-[0.28em] text-seal">404</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink">
        没有这个序列
      </h1>
      <p className="mt-4 text-muted">当前地址没有对应的号码序列。</p>
      <Link href="/" className="mt-8 text-sm text-seal hover:underline">
        返回首页
      </Link>
    </main>
  );
}
