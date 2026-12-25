import Link from "next/link";

export default function NotFound() {
  return <main className="store-missing">
    <section>
      <span>404</span>
      <h1>没有找到这个页面</h1>
      <p>链接可能已失效，回到卡密大王看看在售商品吧。</p>
      <Link href="/">返回商店</Link>
    </section>
  </main>;
}
